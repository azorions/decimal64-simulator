// feature 1: decimal string -> decimal64
// parse -> round to 16 digits (and q >= -398) -> clamp or overflow -> encode
// Both reasons for dropping digits are handled in one rounding so it never rounds twice.
import { digitCount, padDigits, pow10 } from './bigint';
import { encodeDecimal64, type Encoding } from './encode';
import { clampHighExponent, isOverflow, overflowResult } from './finalize';
import { formatCoefficientPower } from './format';
import { parseDecimal, type ExactDecimal, type ParseResult } from './parse';
import { roundMagnitude } from './rounding';
import { encodingSteps } from './steps';
import {
  E_MIN,
  PRECISION,
  Q_MAX,
  Q_MIN,
  finite,
  infinity,
  noFlags,
  quietNaN,
  roundingLabel,
  signalingNaN,
  type Decimal64Value,
  type Flags,
  type RoundingMode,
  type Step,
} from './types';

// everything the converter tab displays
export interface ConversionResult {
  input: ExactDecimal;
  value: Decimal64Value;
  encoding: Encoding;
  flags: Flags;
  steps: Step[];
}

// result of fitting an exact decimal into the format (before encoding)
export interface FitResult {
  value: Decimal64Value;
  flags: Flags;
  steps: Step[];
}

// "1 digit" / "3 digits", for readable step text
function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// fit an exact decimal into decimal64 using `mode`. NaN and Infinity pass through.
export function fitToDecimal64(exact: ExactDecimal, mode: RoundingMode): FitResult {
  const flags = noFlags();
  if (exact.kind === 'inf') {
    return { value: infinity(exact.sign), flags, steps: [] };
  }
  if (exact.kind === 'qnan' || exact.kind === 'snan') {
    const value = exact.kind === 'snan' ? signalingNaN(exact.sign, exact.coefficient) : quietNaN(exact.sign, exact.coefficient);
    return { value, flags, steps: [] };
  }

  const steps: Step[] = [];
  const { sign } = exact;
  let coefficient = exact.coefficient;
  const q = exact.exponent;
  const n = digitCount(coefficient);
  const tiny = coefficient !== 0n && q + n - 1 < E_MIN; // below the normal range before rounding

  // 2. precision and lower exponent limit: how many digits must go?
  const precisionDrop = Math.max(0, n - PRECISION);
  const target = Math.max(q + precisionDrop, Q_MIN);
  const drop = target - q;
  const rangeDrop = drop - precisionDrop;
  let exponent = q;

  const precisionLines = [
    n <= PRECISION
      ? `Coefficient ${coefficient} has ${plural(n, 'digit')}, fits in 16.`
      : `Coefficient has ${n} digits, so drop the last ${plural(precisionDrop, 'digit')}.`,
  ];
  if (rangeDrop > 0) {
    precisionLines.push(
      `Exponent ${q + precisionDrop} is below −398, so drop ${plural(rangeDrop, 'more digit')} (gradual underflow).`,
    );
  }
  steps.push({ title: 'Check the precision (16 digits)', lines: precisionLines, tone: drop > 0 ? 'warning' : 'normal' });

  let inexact = false;
  if (drop > 0) {
    const r = roundMagnitude(coefficient, drop, 10, mode, sign);
    inexact = r.discardedNonZero;
    const keptText = r.truncated === 0n ? '0' : r.truncated.toString();
    const lines = [
      `Keep ${keptText} | drop ${padDigits(r.discarded, drop)}`,
      `${roundingLabel(mode)}: ${r.reason}`,
    ];
    let kept = r.kept;
    exponent = target;
    if (kept === pow10(PRECISION)) {
      // 9999999999999999.5 -> 10000000000000000 has 17 digits: drop the (zero) last digit
      lines.push(`Carry made 17 digits (${kept}), so drop a zero and add 1 to the exponent.`);
      kept = pow10(PRECISION - 1);
      exponent += 1;
    }
    lines.push(`Result: ${formatCoefficientPower(finite(sign, kept, exponent))}${inexact ? ' (inexact)' : ' (exact)'}`);
    if (kept === 0n && rangeDrop > 0) lines.push(`All digits lost, result is ${sign ? '−' : '+'}0.`);
    coefficient = kept;
    steps.push({ title: `Round (${roundingLabel(mode)})`, lines, tone: inexact ? 'warning' : 'normal' });
  }
  flags.inexact = inexact;
  flags.underflow = tiny && inexact;
  if (rangeDrop > 0 && coefficient === 0n) flags.clamped = true;

  // 3. upper exponent limit: overflow or clamp
  if (isOverflow(coefficient, exponent)) {
    const { value, reason } = overflowResult(sign, mode);
    flags.overflow = true;
    flags.inexact = true;
    steps.push({
      title: 'Check the exponent range: overflow',
      tone: 'warning',
      lines: [
        `Leading digit is at 10^${exponent + digitCount(coefficient) - 1}, which is above 10^384.`,
        reason,
      ],
    });
    return { value, flags, steps };
  }
  if (exponent > Q_MAX) {
    const clamped = clampHighExponent(coefficient, exponent)!;
    flags.clamped = true;
    steps.push({
      title: 'Check the exponent range: clamp',
      tone: 'warning',
      lines: [
        `q = ${exponent} is above 369.`,
        coefficient === 0n
          ? 'Zero, so just set the exponent to 369.'
          : `Pad with ${plural(clamped.padding, 'zero')}: ${clamped.coefficient} × 10^369 (clamped).`,
      ],
    });
    coefficient = clamped.coefficient;
    exponent = clamped.exponent;
  } else {
    const lines = [`q = ${exponent} is in range (−398 to 369).`];
    if (coefficient !== 0n && exponent + digitCount(coefficient) - 1 < E_MIN) {
      lines.push(`Leading digit is at 10^${exponent + digitCount(coefficient) - 1}, below 10^−383, so it's subnormal.`);
    }
    if (flags.underflow) lines.push('Tiny and inexact, so the underflow flag is raised.');
    steps.push({ title: 'Check the exponent range', lines });
  }

  return { value: finite(sign, coefficient, exponent), flags, steps };
}

// the first step: what the parser read from the text
function parseStep(text: string, exponentField: string, exact: ExactDecimal): Step {
  const lines = [`Input: "${text.trim()}"${exponentField.trim() ? ` × 10^${exponentField.trim()}` : ''}`];
  if (exact.kind === 'inf') {
    lines.push(`Special value: ${exact.sign ? '−' : '+'}Infinity.`);
  } else if (exact.kind === 'qnan' || exact.kind === 'snan') {
    lines.push(
      `Special value: ${exact.kind === 'snan' ? 'signaling' : 'quiet'} NaN${exact.coefficient ? ` with payload ${exact.coefficient}` : ''}.`,
    );
  } else {
    lines.push(
      `Sign = ${exact.sign}, coefficient = ${exact.coefficient}, q = ${exact.exponent}`,
      `Value = ${formatCoefficientPower(exact)}`,
    );
  }
  return { title: 'Parse the input', lines, tone: exact.kind === 'finite' ? 'normal' : 'special' };
}

// convert the input text (and the optional exponent field) to decimal64
export function convertDecimal(text: string, mode: RoundingMode, exponentField = ''): ParseResult<ConversionResult> {
  const parsed = parseDecimal(text, exponentField);
  if (!parsed.ok) return parsed;
  const exact = parsed.value;
  const fit = fitToDecimal64(exact, mode);
  const encoding = encodeDecimal64(fit.value);
  const steps = [parseStep(text, exponentField, exact), ...fit.steps, ...encodingSteps(fit.value, encoding)];
  return { ok: true, value: { input: exact, value: fit.value, encoding, flags: fit.flags, steps } };
}
