// feature 3: subtraction and division with guard, round and sticky digits
//
// Register = 16 coefficient digits + G + R + S
//   G = first digit after the 16, R = second digit, S = 1 if any digit after R is not 0
// Exact results use the preferred exponent: min(qA, qB) for subtraction, qA - qB for division.
import { digitCount, padDigits, pow10 } from './bigint';
import { convertDecimal } from './convert';
import { decodeDecimal64 } from './decode';
import { encodeDecimal64, type Encoding } from './encode';
import { clampHighExponent, isOverflow, overflowResult } from './finalize';
import { formatCoefficientPower, toScientificString } from './format';
import { parseHex64, type ParseResult } from './parse';
import { decideRounding, guardStickyComparison } from './rounding';
import { decodingSteps, encodingSummaryStep } from './steps';
import {
  E_MIN,
  PRECISION,
  Q_MAX,
  Q_MIN,
  finite,
  infinity,
  isNaN64,
  noFlags,
  quietNaN,
  roundingLabel,
  type Decimal64Value,
  type Flags,
  type RegisterRow,
  type RoundingMode,
  type Sign,
  type Step,
} from './types';

export type Operation = 'subtract' | 'divide';

// everything the arithmetic tab displays
export interface ArithmeticResult {
  operation: Operation;
  a: Decimal64Value;
  b: Decimal64Value;
  value: Decimal64Value;
  encoding: Encoding;
  flags: Flags;
  steps: Step[];
  // true when a special-case rule (NaN, inf, /0, ...) produced the result
  special: boolean;
}

// the working register: 16-digit coefficient, G, R, S and the exponent of its last digit
interface Register {
  coef: bigint;
  g: number;
  r: number;
  s: number;
  exp: number;
}

const TEN16 = pow10(PRECISION);
const TEN15 = pow10(PRECISION - 1);

// a register as a table row for display
function row(label: string, reg: Pick<Register, 'coef' | 'g' | 'r' | 's'>, note?: string): RegisterRow {
  return {
    label,
    coefficient: padDigits(reg.coef, PRECISION),
    g: String(reg.g),
    r: String(reg.r),
    s: String(reg.s),
    note,
  };
}

// "G = 5, R = 0, S = 1": the exact phrase used throughout the steps
function grsText(reg: Pick<Register, 'g' | 'r' | 's'>): string {
  return `G = ${reg.g}, R = ${reg.r}, S = ${reg.s}`;
}

// one line describing an operand: its value and its sign/coefficient/exponent
function describeOperand(name: string, v: Decimal64Value): string {
  if (v.kind === 'inf') return `${name} = ${v.sign ? '−' : '+'}Infinity`;
  if (v.kind === 'qnan') return `${name} = quiet NaN${v.coefficient ? ` (payload ${v.coefficient})` : ''}`;
  if (v.kind === 'snan') return `${name} = signaling NaN${v.coefficient ? ` (payload ${v.coefficient})` : ''}`;
  return `${name} = ${toScientificString(v)} → sign ${v.sign}, coefficient ${v.coefficient}, exponent ${v.exponent}  (${formatCoefficientPower(v)})`;
}

// step 1 of both operations: show the operands
function operandsStep(a: Decimal64Value, b: Decimal64Value): Step {
  return { title: 'Operands', lines: [describeOperand('A', a), describeOperand('B', b)] };
}

// any NaN operand gives NaN, sNaN also raises invalid. Keeps the payload of the first sNaN (or qNaN).
function propagateNaN(a: Decimal64Value, b: Decimal64Value, flags: Flags): { value: Decimal64Value; lines: string[] } | null {
  if (!isNaN64(a) && !isNaN64(b)) return null;
  const named: [string, Decimal64Value][] = [
    ['A', a],
    ['B', b],
  ];
  const sn = named.find(([, v]) => v.kind === 'snan');
  if (sn) {
    flags.invalid = true;
    return {
      value: quietNaN(sn[1].sign, sn[1].coefficient),
      lines: [
        `${sn[0]} is a signaling NaN, so this is an invalid operation.`,
        'Result: quiet NaN with the same payload.',
      ],
    };
  }
  const qn = named.find(([, v]) => v.kind === 'qnan')!;
  return {
    value: qn[1],
    lines: [`${qn[0]} is a quiet NaN, so the result is NaN (no flag).`],
  };
}

// an invalid operation (inf - inf, 0 / 0, inf / inf): default quiet NaN plus the invalid flag
function invalidResult(flags: Flags, why: string): { value: Decimal64Value; lines: string[] } {
  flags.invalid = true;
  return { value: quietNaN(), lines: [why, 'Result: NaN, invalid flag raised.'] };
}

// encode the final value, add the closing step and package the result
function finish(
  operation: Operation,
  a: Decimal64Value,
  b: Decimal64Value,
  value: Decimal64Value,
  flags: Flags,
  steps: Step[],
  special: boolean,
): ArithmeticResult {
  const encoding = encodeDecimal64(value);
  steps.push(encodingSummaryStep(value, encoding));
  return { operation, a, b, value, encoding, flags, steps, special };
}

// round using G, R, S then check for overflow or clamping (used by both subtraction and division)
function roundAndFit(reg: Register, sign: Sign, mode: RoundingMode, flags: Flags, steps: Step[]): Decimal64Value {
  const sticky = reg.r !== 0 || reg.s !== 0;
  const { cmpHalf, nonZero } = guardStickyComparison(reg.g, sticky);
  const decision = decideRounding(mode, sign, reg.coef % 2n === 1n, cmpHalf, nonZero);
  const discarded = !nonZero
    ? 'G, R, S are all 0, so the result is exact.'
    : cmpHalf < 0
      ? `G = ${reg.g} < 5, less than half.`
      : cmpHalf > 0
        ? reg.g > 5
          ? `G = ${reg.g} > 5, more than half.`
          : `G = 5 and R or S is not 0, more than half.`
        : 'G = 5, R = 0, S = 0, exactly half (tie).';
  let coef = decision.increment ? reg.coef + 1n : reg.coef;
  let exp = reg.exp;
  const lines = [
    `Before rounding: ${padDigits(reg.coef, PRECISION)} | ${grsText(reg)}`,
    discarded,
    `${roundingLabel(mode)}: ${decision.reason}`,
  ];
  if (coef === TEN16) {
    lines.push('The +1 made it 17 digits, so shift right once and add 1 to the exponent.');
    coef = TEN15;
    exp += 1;
  }
  lines.push(`After rounding: ${padDigits(coef, PRECISION)} × 10^${exp}${nonZero ? ' (inexact)' : ''}`);
  flags.inexact = nonZero;
  steps.push({
    title: `Round using G, R, S (${roundingLabel(mode)})`,
    lines,
    register: [row('before', reg), row('after', { coef, g: 0, r: 0, s: 0 })],
    tone: nonZero ? 'warning' : 'normal',
  });

  if (isOverflow(coef, exp)) {
    const { value, reason } = overflowResult(sign, mode);
    flags.overflow = true;
    flags.inexact = true;
    steps.push({
      title: 'Check the exponent range: overflow',
      tone: 'warning',
      lines: [`The leading digit is at 10^${exp + digitCount(coef) - 1}, which is above 10^384.`, reason],
    });
    return value;
  }
  if (exp > Q_MAX) {
    const c = clampHighExponent(coef, exp)!;
    flags.clamped = true;
    steps.push({
      title: 'Check the exponent range: clamp',
      tone: 'warning',
      lines: [
        `q = ${exp} is above 369, so pad ${c.padding} zero(s): ${c.coefficient} × 10^369.`,
      ],
    });
    return finite(sign, c.coefficient, c.exponent);
  }
  return finite(sign, coef, exp);
}

// subtraction

// special-case rules for A - B. Returns null when both operands are finite.
function subtractSpecial(a: Decimal64Value, b: Decimal64Value, flags: Flags): { value: Decimal64Value; lines: string[] } | null {
  const nan = propagateNaN(a, b, flags);
  if (nan) return nan;
  if (a.kind === 'inf' && b.kind === 'inf') {
    if (a.sign === b.sign) {
      return invalidResult(flags, `${a.sign ? '−' : '+'}∞ − ${b.sign ? '−' : '+'}∞ is undefined.`);
    }
    return { value: infinity(a.sign), lines: [`${a.sign ? '−' : '+'}∞ − ${b.sign ? '−' : '+'}∞ = ${a.sign ? '−' : '+'}∞.`] };
  }
  if (a.kind === 'inf') {
    return { value: infinity(a.sign), lines: ['∞ minus a finite number is still ∞ (no flag).'] };
  }
  if (b.kind === 'inf') {
    const s = (b.sign ^ 1) as Sign;
    return { value: infinity(s), lines: [`finite − (${b.sign ? '−' : '+'}∞) = ${s ? '−' : '+'}∞.`] };
  }
  return null;
}

// shift right by n digits, the digits that fall off become G, R and S
function shiftRightIntoGRS(coef: bigint, n: number): { coef: bigint; g: number; r: number; s: number; out: string } {
  if (n <= 0) return { coef, g: 0, r: 0, s: 0, out: '' };
  const unit = pow10(n);
  const out = padDigits(coef % unit, n);
  return {
    coef: coef / unit,
    g: Number(out[0]),
    r: n > 1 ? Number(out[1]) : 0,
    s: /[1-9]/.test(out.slice(2)) ? 1 : 0,
    out,
  };
}

// shorten a long digit string for display ("1230000000...000 (700 digits)")
function clip(digits: string): string {
  return digits.length <= 24 ? digits : `${digits.slice(0, 12)}…${digits.slice(-6)} (${digits.length} digits)`;
}

// A - B with all the steps
export function subtract(a: Decimal64Value, b: Decimal64Value, mode: RoundingMode): ArithmeticResult {
  const flags = noFlags();
  const steps: Step[] = [operandsStep(a, b)];
  const special = subtractSpecial(a, b, flags);
  if (special) {
    steps.push({ title: 'Special case', lines: special.lines, tone: 'special' });
    return finish('subtract', a, b, special.value, flags, steps, true);
  }

  // effective operation
  const negB = (b.sign ^ 1) as Sign; // A - B = A + (-B)
  const isAdd = a.sign === negB;
  steps.push({
    title: 'Effective operation',
    lines: [
      `A − B = A + (−B). A is ${a.sign ? 'negative' : 'positive'}, −B is ${negB ? 'negative' : 'positive'}.`,
      isAdd ? 'Same signs, so add the magnitudes.' : 'Signs differ, so subtract the magnitudes.',
    ],
  });

  // align exponents
  const ideal = Math.min(a.exponent, b.exponent);
  const aIsBig = a.exponent >= b.exponent;
  const [big, small] = aIsBig ? [a, b] : [b, a];
  const [bigName, smallName] = aIsBig ? ['A', 'B'] : ['B', 'A'];
  const diff = big.exponent - small.exponent;
  // zero has no digits to lose, so it can always move fully onto the other exponent
  const room = big.coefficient === 0n ? diff : PRECISION - digitCount(big.coefficient);
  const leftShift = Math.min(diff, room);
  const bigCoef = big.coefficient * pow10(leftShift);
  const rightShift = diff - leftShift;
  const sh = shiftRightIntoGRS(small.coefficient, rightShift);
  let exp = big.exponent - leftShift;
  const bigReg = { coef: bigCoef, g: 0, r: 0, s: 0 };
  const smallReg = { coef: sh.coef, g: sh.g, r: sh.r, s: sh.s };

  const alignLines = [`qA = ${a.exponent}, qB = ${b.exponent}.`];
  if (diff === 0) {
    alignLines.push('Exponents are already equal.');
  } else {
    alignLines.push(`${bigName} has the larger exponent (difference ${diff}).`);
    if (leftShift > 0) {
      alignLines.push(
        `Shift ${bigName} left by ${leftShift}: ${big.coefficient} → ${bigCoef}, exponent ${big.exponent} → ${exp}.`,
      );
    }
    if (rightShift > 0) {
      alignLines.push(
        `${bigName} has 16 digits now, so shift ${smallName} right by ${rightShift}: ${small.coefficient} → ${sh.coef}, shifted out: ${clip(sh.out)}.`,
        grsText(sh),
      );
    }
  }
  alignLines.push(`Common exponent: ${exp}.`);
  steps.push({
    title: 'Align the exponents',
    lines: alignLines,
    register: aIsBig ? [row('A', bigReg), row('B', smallReg)] : [row('A', smallReg), row('B', bigReg)],
  });

  // add / subtract the 19-digit registers
  const wBig = bigCoef * 1000n;
  const wSmall = sh.coef * 1000n + BigInt(sh.g * 100 + sh.r * 10 + sh.s);
  const [wA, wB] = aIsBig ? [wBig, wSmall] : [wSmall, wBig];
  let w: bigint;
  let sign: Sign;
  const opLines: string[] = [];
  if (isAdd) {
    w = wA + wB;
    sign = a.sign;
    opLines.push('Add the coefficients (with G, R, S).');
  } else {
    w = wA - wB;
    sign = a.sign;
    if (w < 0n) {
      w = -w;
      sign = negB;
      opLines.push('|B| > |A|, so compute |B| − |A| and use the sign of −B.');
    } else {
      opLines.push('Subtract the coefficients (with G, R, S).');
    }
  }
  const lastDigit = Number(w % 10n);
  if (lastDigit > 1) {
    // the S position only records "non-zero or not", so any non-zero digit there becomes 1
    w = w - BigInt(lastDigit) + 1n;
    opLines.push(`S position is ${lastDigit} after the borrow, which counts as S = 1.`);
  }
  const reg: Register = {
    coef: w / 1000n,
    g: Number((w / 100n) % 10n),
    r: Number((w / 10n) % 10n),
    s: Number(w % 10n),
    exp,
  };
  opLines.push(`Result: ${reg.coef} | ${grsText(reg)} × 10^${exp}${reg.coef >= TEN16 ? ' (17 digits, carry out)' : ''}`);
  steps.push({
    title: isAdd ? 'Add the coefficients' : 'Subtract the coefficients',
    lines: opLines,
    register: [
      row('A', aIsBig ? bigReg : smallReg),
      row(isAdd ? '+ (−B)' : '− B', aIsBig ? smallReg : bigReg),
      { ...row('=', reg), coefficient: reg.coef >= TEN16 ? reg.coef.toString() : padDigits(reg.coef, PRECISION) },
    ],
  });

  // normalize
  const normLines: string[] = [];
  if (reg.coef >= TEN16) {
    reg.s = reg.r !== 0 || reg.s !== 0 ? 1 : 0;
    reg.r = reg.g;
    reg.g = Number(reg.coef % 10n);
    reg.coef /= 10n;
    reg.exp += 1;
    normLines.push(
      '17 digits, so shift right by 1 (last digit → G, G → R, R → S) and add 1 to the exponent.',
    );
  } else {
    let shifts = 0;
    while (reg.coef < TEN15 && reg.exp > ideal) {
      if (reg.s !== 0 && shifts > 0) throw new Error('internal: a second left shift with S = 1 cannot happen');
      reg.coef = reg.coef * 10n + BigInt(reg.g);
      reg.g = reg.r;
      reg.r = 0;
      reg.exp -= 1;
      shifts++;
    }
    if (shifts > 0) {
      normLines.push(
        `Leading digits cancelled, so shift left by ${shifts} (G${shifts > 1 ? ' and R' : ''} move back into the coefficient) and subtract ${shifts} from the exponent.`,
        reg.exp === ideal && reg.coef < TEN15
          ? `Stopped at the ideal exponent min(qA, qB) = ${ideal}.`
          : 'Coefficient has 16 digits now.',
      );
    } else {
      normLines.push(
        reg.coef < TEN15
          ? `Already at the ideal exponent min(qA, qB) = ${ideal}, no shift.`
          : 'Already 16 digits, no shift.',
      );
    }
  }
  exp = reg.exp;
  normLines.push(`Normalized: ${padDigits(reg.coef, PRECISION)} | ${grsText(reg)} × 10^${exp}`);
  steps.push({ title: 'Normalize', lines: normLines, register: [row('normalized', reg)] });

  // exact zero: sign rule
  if (reg.coef === 0n && reg.g === 0 && reg.r === 0 && reg.s === 0) {
    const zeroSign: Sign = isAdd ? a.sign : mode === 'down' ? 1 : 0;
    steps.push({
      title: 'Sign of an exact zero',
      tone: 'special',
      lines: isAdd
        ? [`Both zeros have the same sign, so the result is ${zeroSign ? '−' : '+'}0.`]
        : [
            'Result is exactly 0. It is +0, except when rounding down (toward −∞), where it is −0.',
            `${roundingLabel(mode)} → ${zeroSign ? '−0' : '+0'}.`,
          ],
    });
    return finish('subtract', a, b, finite(zeroSign, 0n, exp), flags, steps, false);
  }

  const value = roundAndFit(reg, sign, mode, flags, steps);
  return finish('subtract', a, b, value, flags, steps, false);
}

// division

// special-case rules for A / B. Returns null when both are finite and B != 0 and A != 0.
function divideSpecial(a: Decimal64Value, b: Decimal64Value, flags: Flags): { value: Decimal64Value; lines: string[] } | null {
  const nan = propagateNaN(a, b, flags);
  if (nan) return nan;
  const sign = (a.sign ^ b.sign) as Sign;
  const signText = `Sign = sA XOR sB = ${a.sign} XOR ${b.sign} = ${sign}.`;
  if (a.kind === 'inf' && b.kind === 'inf') return invalidResult(flags, '∞ ÷ ∞ is undefined.');
  if (a.kind === 'inf') {
    return { value: infinity(sign), lines: ['∞ ÷ finite = ∞ (no flag).', signText] };
  }
  if (b.kind === 'inf') {
    flags.clamped = true;
    return {
      value: finite(sign, 0n, Q_MIN),
      lines: ['finite ÷ ∞ = 0.', signText, 'Uses the smallest exponent (−398), so the result is 0E-398 (clamped).'],
    };
  }
  if (b.coefficient === 0n) {
    if (a.coefficient === 0n) return invalidResult(flags, '0 ÷ 0 is undefined.');
    flags.divisionByZero = true;
    return {
      value: infinity(sign),
      lines: ['Dividing a non-zero number by 0 gives ∞.', signText, 'Division by zero flag raised.'],
    };
  }
  if (a.coefficient === 0n) {
    const ideal = a.exponent - b.exponent;
    const exp = Math.min(Math.max(ideal, Q_MIN), Q_MAX);
    if (exp !== ideal) flags.clamped = true;
    return {
      value: finite(sign, 0n, exp),
      lines: [
        '0 ÷ non-zero = 0.',
        signText + (sign ? ' So the result is −0.' : ''),
        `Exponent = qA − qB = ${a.exponent} − ${b.exponent} = ${ideal}${exp !== ideal ? `, clamped to ${exp}` : ''}.`,
      ],
    };
  }
  return null;
}

// long division one digit at a time (saves each step to show it)
function longDivision(n: bigint, d: bigint): { quotient: bigint; remainder: bigint; lines: string[] } {
  const digits = n.toString();
  let rem = 0n;
  let quotient = 0n;
  const lines: string[] = [];
  let started = false;
  let count = 0;
  for (const ch of digits) {
    const partial = rem * 10n + BigInt(ch);
    const q = partial / d;
    rem = partial % d;
    quotient = quotient * 10n + q;
    if (q !== 0n) started = true;
    if (started) {
      count++;
      lines.push(`  digit ${String(count).padStart(2)}: ${partial} ÷ ${d} = ${q}, remainder ${rem}`);
    }
  }
  return { quotient, remainder: rem, lines };
}

// A / B with all the steps
export function divide(a: Decimal64Value, b: Decimal64Value, mode: RoundingMode): ArithmeticResult {
  const flags = noFlags();
  const steps: Step[] = [operandsStep(a, b)];
  const special = divideSpecial(a, b, flags);
  if (special) {
    steps.push({ title: 'Special case', lines: special.lines, tone: 'special' });
    return finish('divide', a, b, special.value, flags, steps, true);
  }

  const sign = (a.sign ^ b.sign) as Sign;
  const ideal = a.exponent - b.exponent;
  steps.push({
    title: 'Sign and ideal exponent',
    lines: [
      `Sign = sA XOR sB = ${a.sign} XOR ${b.sign} = ${sign}.`,
      `Ideal exponent = qA − qB = ${a.exponent} − ${b.exponent} = ${ideal}.`,
    ],
  });

  // scale the dividend so the quotient has exactly 19 digits
  const c1 = a.coefficient;
  const c2 = b.coefficient;
  let k = 18 - (digitCount(c1) - digitCount(c2));
  if (c1 * pow10(k) < c2 * pow10(18)) k += 1;
  const dividend = c1 * pow10(k);
  steps.push({
    title: 'Scale the dividend',
    lines: [
      `Need 19 quotient digits (16 + G + R + 1 extra for S).`,
      `${c1} × 10^${k} = ${dividend}, so ${dividend} ÷ ${c2} has 19 digits.`,
    ],
  });

  // long division
  const ld = longDivision(dividend, c2);
  const q = ld.quotient;
  const qDigits = q.toString();
  steps.push({
    title: 'Long division',
    lines: [
      `${dividend} ÷ ${c2}:`,
      ...ld.lines,
      `Quotient Q = ${qDigits.slice(0, 16)} | ${qDigits[16]} ${qDigits[17]} | ${qDigits[18]}, remainder ${ld.remainder}.`,
    ],
  });

  // G, R, S
  const extra = Number(q % 10n);
  const reg: Register = {
    coef: q / 1000n,
    g: Number((q / 100n) % 10n),
    r: Number((q / 10n) % 10n),
    s: extra !== 0 || ld.remainder !== 0n ? 1 : 0,
    exp: ideal - k + 3,
  };
  const tiny = reg.exp + PRECISION - 1 < E_MIN; // exact quotient below the normal range
  steps.push({
    title: 'Guard, round and sticky digits',
    lines: [
      `First 16 digits: ${padDigits(reg.coef, PRECISION)}`,
      `G = digit 17 = ${reg.g}, R = digit 18 = ${reg.r}`,
      `S: digit 19 = ${extra}, remainder = ${ld.remainder} → S = ${reg.s}`,
      `Exponent = ${ideal} − ${k} + 3 = ${reg.exp}`,
    ],
    register: [row('quotient', reg)],
  });

  // exponent: exact results move toward the ideal; tiny ones underflow
  const expLines: string[] = [];
  if (reg.g === 0 && reg.r === 0 && reg.s === 0) {
    let stripped = 0;
    while (reg.exp < ideal && reg.coef % 10n === 0n) {
      reg.coef /= 10n;
      reg.exp += 1;
      stripped++;
    }
    expLines.push(
      stripped > 0
        ? `Exact quotient, so remove ${stripped} trailing zero(s) toward the ideal exponent ${ideal}: ${reg.coef} × 10^${reg.exp}.`
        : `Exact quotient, exponent stays ${reg.exp}.`,
    );
  } else {
    expLines.push('Inexact quotient, so keep all 16 digits.');
  }
  let underflowShift = 0;
  if (reg.exp < Q_MIN) {
    underflowShift = Q_MIN - reg.exp;
    for (let i = 0; i < underflowShift; i++) {
      if (reg.coef === 0n && reg.g === 0 && reg.r === 0) break; // only S can change now, and it is already set
      reg.s = reg.r !== 0 || reg.s !== 0 ? 1 : 0;
      reg.r = reg.g;
      reg.g = Number(reg.coef % 10n);
      reg.coef /= 10n;
    }
    reg.exp = Q_MIN;
    expLines.push(
      `Exponent is below −398, so shift right by ${underflowShift} into G, R, S before rounding (gradual underflow).`,
      `Now ${padDigits(reg.coef, PRECISION)} | ${grsText(reg)} × 10^${Q_MIN}.`,
    );
  }
  steps.push({ title: 'Result exponent', lines: expLines, register: [row('aligned', reg)] });

  const value = roundAndFit(reg, sign, mode, flags, steps);
  if (underflowShift > 0 && value.kind === 'finite' && value.coefficient === 0n) flags.clamped = true;
  flags.underflow = tiny && flags.inexact;
  if (flags.underflow) {
    steps[steps.length - 1].lines.push('Result is tiny and inexact, so the underflow flag is raised.');
  }
  return finish('divide', a, b, value, flags, steps, false);
}

// input handling for the UI

// how an operand was typed
export type OperandFormat = 'decimal' | 'hex';

// an operand as entered in the UI
export interface OperandInput {
  text: string;
  format: OperandFormat;
}

// read an operand: decimal gets converted (rounded if more than 16 digits), hex gets decoded
export function prepareOperand(label: string, input: OperandInput, mode: RoundingMode): ParseResult<{ value: Decimal64Value; step: Step }> {
  if (input.format === 'hex') {
    const bits = parseHex64(input.text);
    if (!bits.ok) return { ok: false, error: `Operand ${label}: ${bits.error}` };
    const dec = decodeDecimal64(bits.value);
    return { ok: true, value: { value: dec.value, step: decodingSteps(label, dec) } };
  }
  const conv = convertDecimal(input.text, mode);
  if (!conv.ok) return { ok: false, error: `Operand ${label}: ${conv.error}` };
  const { value, flags } = conv.value;
  const lines = [`${label} = "${input.text.trim()}" → ${value.kind === 'finite' ? formatCoefficientPower(value) : toScientificString(value)}`];
  if (flags.inexact && !flags.overflow) {
    lines.push(`More than 16 digits, rounded first (${roundingLabel(mode)}) to ${toScientificString(value)}.`);
  }
  if (flags.overflow) lines.push(`Too large for decimal64, became ${toScientificString(value)}.`);
  if (flags.clamped && !flags.inexact) lines.push('Exponent clamped into range.');
  if (value.kind === 'finite') lines.push(`Encoded as ${conv.value.encoding.hex}.`);
  return { ok: true, value: { value, step: { title: `Read ${label} (decimal)`, lines } } };
}

// parse both operands and run the operation. Errors start with "Operand A:" or "Operand B:" so the UI knows which box
export function calculate(op: Operation, aIn: OperandInput, bIn: OperandInput, mode: RoundingMode): ParseResult<ArithmeticResult> {
  const a = prepareOperand('A', aIn, mode);
  if (!a.ok) return a;
  const b = prepareOperand('B', bIn, mode);
  if (!b.ok) return b;
  const result = op === 'subtract' ? subtract(a.value.value, b.value.value, mode) : divide(a.value.value, b.value.value, mode);
  return { ok: true, value: { ...result, steps: [a.value.step, b.value.step, ...result.steps] } };
}
