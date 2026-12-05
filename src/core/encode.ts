// decimal64 value -> 64 bits (DPD encoding)
// sign (1) | combination (5) | exponent continuation (8) | coefficient continuation (50)
// combination: MSD 0-7 -> ab cde, MSD 8-9 -> 11 cd e, 11110 = Infinity, 11111 = NaN
import { pow10, padDigits, toBits } from './bigint';
import { explainDeclet } from './dpd';
import { toHex16 } from './format';
import {
  BIAS,
  MAX_COEFFICIENT,
  MAX_PAYLOAD,
  Q_MAX,
  Q_MIN,
  type Decimal64Value,
  type Sign,
} from './types';

// how the combination field was formed
export type CombinationRule = 'msd-0-7' | 'msd-8-9' | 'infinity' | 'nan';

// one declet with the digits it carries and the table row used
export interface DecletInfo {
  digits: string;
  bits: number;
  indicator: string;
  rule: string;
}

// everything about an encoding that the UI shows field by field
export interface Encoding {
  bits: bigint;
  hex: string;
  sign: Sign;
  combination: number;
  exponentContinuation: number;
  declets: number[];
  decletInfo: DecletInfo[];
  combinationRule: CombinationRule;
  // finite only: q + 398
  biasedExponent?: number;
  // finite only: most significant digit of the 16-digit coefficient
  msd?: number;
  // finite: the 16 coefficient digits. NaN: the 15 payload digits.
  coefficientDigits?: string;
}

// split the 15 digits into 5 groups of 3 and encode each one
function encodeTrailing(digits15: string): DecletInfo[] {
  const out: DecletInfo[] = [];
  for (let k = 0; k < 5; k++) {
    const group = digits15.slice(3 * k, 3 * k + 3);
    const [d1, d2, d3] = [...group].map(Number);
    const { bits, indicator, rule } = explainDeclet(d1, d2, d3);
    out.push({ digits: group, bits, indicator, rule });
  }
  return out;
}

// assemble the four fields into one 64-bit BigInt
function assemble(sign: Sign, combination: number, expCont: number, declets: number[]): bigint {
  let trailing = 0n;
  for (const d of declets) trailing = (trailing << 10n) | BigInt(d);
  return (BigInt(sign) << 63n) | (BigInt(combination) << 58n) | (BigInt(expCont) << 50n) | trailing;
}

// encode a value that already fits the format (throws if it does not). Unused bits are 0.
export function encodeDecimal64(v: Decimal64Value): Encoding {
  if (v.kind === 'inf') {
    const combination = 0b11110;
    const declets = [0, 0, 0, 0, 0];
    const bits = assemble(v.sign, combination, 0, declets);
    return {
      bits,
      hex: toHex16(bits),
      sign: v.sign,
      combination,
      exponentContinuation: 0,
      declets,
      decletInfo: encodeTrailing('0'.repeat(15)),
      combinationRule: 'infinity',
    };
  }

  if (v.kind === 'qnan' || v.kind === 'snan') {
    if (v.coefficient < 0n || v.coefficient > MAX_PAYLOAD) {
      throw new RangeError(`NaN payload out of range: ${v.coefficient}`);
    }
    const combination = 0b11111;
    // first exponent-continuation bit distinguishes signaling (1) from quiet (0)
    const exponentContinuation = v.kind === 'snan' ? 0b10000000 : 0;
    const coefficientDigits = padDigits(v.coefficient, 15);
    const decletInfo = encodeTrailing(coefficientDigits);
    const declets = decletInfo.map((d) => d.bits);
    const bits = assemble(v.sign, combination, exponentContinuation, declets);
    return {
      bits,
      hex: toHex16(bits),
      sign: v.sign,
      combination,
      exponentContinuation,
      declets,
      decletInfo,
      combinationRule: 'nan',
      coefficientDigits,
    };
  }

  if (v.coefficient < 0n || v.coefficient > MAX_COEFFICIENT) {
    throw new RangeError(`coefficient does not fit in 16 digits: ${v.coefficient}`);
  }
  if (!Number.isInteger(v.exponent) || v.exponent < Q_MIN || v.exponent > Q_MAX) {
    throw new RangeError(`exponent out of range: ${v.exponent}`);
  }

  const biasedExponent = v.exponent + BIAS; // 0 ... 767, fits 10 bits
  const expHigh = biasedExponent >> 8; // top 2 bits (00, 01 or 10)
  const exponentContinuation = biasedExponent & 0xff; // low 8 bits
  const msd = Number(v.coefficient / pow10(15)); // a single digit, safe as Number
  const combination =
    msd <= 7
      ? (expHigh << 3) | msd // a b | c d e  = exponent MSBs | MSD (3 bits)
      : 0b11000 | (expHigh << 1) | (msd & 1); // 1 1 | c d | e = marker | exponent MSBs | MSD LSB
  const coefficientDigits = padDigits(v.coefficient, 16);
  const decletInfo = encodeTrailing(coefficientDigits.slice(1));
  const declets = decletInfo.map((d) => d.bits);
  const bits = assemble(v.sign, combination, exponentContinuation, declets);
  return {
    bits,
    hex: toHex16(bits),
    sign: v.sign,
    combination,
    exponentContinuation,
    declets,
    decletInfo,
    combinationRule: msd <= 7 ? 'msd-0-7' : 'msd-8-9',
    biasedExponent,
    msd,
    coefficientDigits,
  };
}

// biased exponent as a 10-bit string split "hh llllllll" for explanations
export function biasedExponentBits(biased: number): { high: string; low: string } {
  const all = toBits(biased, 10);
  return { high: all.slice(0, 2), low: all.slice(2) };
}
