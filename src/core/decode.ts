// 64 bits -> decimal64 value (used for hex operands). Non-canonical patterns are accepted and noted.
import { decodeDeclet, encodeDeclet } from './dpd';
import type { CombinationRule } from './encode';
import { toHex16 } from './format';
import { BIAS, finite, infinity, quietNaN, signalingNaN, type Decimal64Value, type Sign } from './types';

// one declet read from a bit pattern: its bits, the 3 digits, and whether it was canonical
export interface DecodedDeclet {
  bits: number;
  digits: string;
  canonical: boolean;
}

// result of decoding: the value plus each field and any canonicalisation notes
export interface Decoding {
  value: Decimal64Value;
  bits: bigint;
  hex: string;
  sign: Sign;
  combination: number;
  exponentContinuation: number;
  declets: DecodedDeclet[];
  combinationRule: CombinationRule;
  biasedExponent?: number;
  msd?: number;
  // true when re-encoding the value reproduces exactly these bits
  canonical: boolean;
  notes: string[];
}

// read the five 10-bit declets of the 50-bit trailing field (most significant first)
function readDeclets(bits: bigint): DecodedDeclet[] {
  const out: DecodedDeclet[] = [];
  for (let k = 4; k >= 0; k--) {
    const declet = Number((bits >> BigInt(10 * k)) & 0x3ffn);
    const digits = decodeDeclet(declet);
    out.push({
      bits: declet,
      digits: digits.join(''),
      canonical: encodeDeclet(digits[0], digits[1], digits[2]) === declet,
    });
  }
  return out;
}

// decode a 64-bit pattern. The combination field picks the interpretation:
//   11110 -> +/-Infinity (all other bits ignored)
//   11111 -> NaN; the next bit chooses signaling (1) or quiet (0); declets = payload
//   11xxx -> MSD 8 or 9, exponent MSBs in bits c d
//   else  -> MSD 0-7 in bits c d e, exponent MSBs in bits a b
export function decodeDecimal64(bits: bigint): Decoding {
  if (bits < 0n || bits >= 1n << 64n) throw new RangeError('not a 64-bit pattern');
  const sign = Number(bits >> 63n) as Sign;
  const combination = Number((bits >> 58n) & 0x1fn);
  const exponentContinuation = Number((bits >> 50n) & 0xffn);
  const trailing = bits & ((1n << 50n) - 1n);
  const declets = readDeclets(trailing);
  const notes: string[] = [];
  const base = { bits, hex: toHex16(bits), sign, combination, exponentContinuation, declets };
  const nonCanonicalDeclets = declets.filter((d) => !d.canonical).length;

  if (combination === 0b11110) {
    if (exponentContinuation !== 0 || trailing !== 0n) {
      notes.push('Non-canonical infinity: the exponent and coefficient continuation bits are ignored.');
    }
    return { ...base, value: infinity(sign), combinationRule: 'infinity', canonical: notes.length === 0, notes };
  }

  if (combination === 0b11111) {
    const signaling = (exponentContinuation & 0x80) !== 0;
    if ((exponentContinuation & 0x7f) !== 0) {
      notes.push('Non-canonical NaN: the remaining 7 exponent-continuation bits are ignored.');
    }
    if (nonCanonicalDeclets) notes.push(`${nonCanonicalDeclets} redundant declet(s) decoded to their canonical digits.`);
    const payload = BigInt(declets.map((d) => d.digits).join(''));
    const value = signaling ? signalingNaN(sign, payload) : quietNaN(sign, payload);
    return { ...base, value, combinationRule: 'nan', canonical: notes.length === 0, notes };
  }

  let msd: number;
  let expHigh: number;
  let combinationRule: CombinationRule;
  if (combination >> 3 === 0b11) {
    // 1 1 c d e : exponent MSBs = c d, MSD = 1 0 0 e (8 or 9)
    expHigh = (combination >> 1) & 0b11;
    msd = 8 + (combination & 1);
    combinationRule = 'msd-8-9';
  } else {
    // a b c d e : exponent MSBs = a b, MSD = c d e (0-7)
    expHigh = combination >> 3;
    msd = combination & 0b111;
    combinationRule = 'msd-0-7';
  }
  const biasedExponent = (expHigh << 8) | exponentContinuation;
  const coefficient = BigInt(String(msd) + declets.map((d) => d.digits).join(''));
  if (nonCanonicalDeclets) notes.push(`${nonCanonicalDeclets} redundant declet(s) decoded to their canonical digits.`);
  return {
    ...base,
    value: finite(sign, coefficient, biasedExponent - BIAS),
    combinationRule,
    biasedExponent,
    msd,
    canonical: notes.length === 0,
    notes,
  };
}
