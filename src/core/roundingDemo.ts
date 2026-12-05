// feature 2: round one number (decimal or binary) with all four methods
// N can be significant digits or digits after the point (bits for binary).
import { digitCountRadix, powRadix } from './bigint';
import { toScientificString } from './format';
import { parseBinaryNumber, parseDecimalNumber, type ParseResult, type RadixNumber } from './parse';
import { roundMagnitude } from './rounding';
import { ROUNDING_MODES, type RoundingMode, type Sign } from './types';

// what "N digits" counts
export type DigitsMode = 'significant' | 'fraction';

// largest N the demo accepts (keeps the table readable)
export const MAX_DEMO_DIGITS = 60;

// one row of the comparison table
export interface RoundingRow {
  mode: RoundingMode;
  label: string;
  result: RadixNumber;
  // positional text in the input radix, e.g. "3.14" or "-101.1"
  resultText: string;
  // decimal inputs: the GDA scientific form, e.g. "1.2E+5"
  scientificText?: string;
  // binary inputs: the exact decimal value of the result, e.g. "2.5"
  decimalValue?: string;
  // the dropped digits, padded to the number dropped ("" if none)
  discardedText: string;
  reason: string;
  increment: boolean;
  carry: boolean;
  // whether the value differs from the input
  changed: boolean;
}

// the whole demo output
export interface RoundingDemoResult {
  input: RadixNumber;
  inputText: string;
  inputDecimalValue?: string;
  significantDigits: number;
  fractionDigits: number;
  dropCount: number;
  // the input with "|" between the kept and the discarded digits
  splitText: string;
  alreadyFits: boolean;
  summary: string;
  rows: RoundingRow[];
}

// write the number out, e.g. (0, 314, -2, 10) -> "3.14". markAt puts a | where the digits get cut
export function positional(sign: Sign, magnitude: bigint, exponent: number, radix: 2 | 10, markAt?: number): string {
  const s = magnitude.toString(radix);
  const len = s.length;
  const high = Math.max(len - 1 + exponent, 0, markAt ?? 0);
  const low = Math.min(exponent, 0, markAt === undefined ? 0 : markAt - 1);
  let out = '';
  for (let place = high; place >= low; place--) {
    const idx = place - exponent; // index from the right inside s
    out += idx >= 0 && idx < len ? s[len - 1 - idx] : '0';
    if (place === 0 && low < 0) out += '.';
    if (markAt !== undefined && place === markAt && place > low) out += '|';
  }
  return (sign ? '-' : '') + out;
}

// exact decimal value of a binary number: m x 2^-k = m x 5^k / 10^k
export function binaryToDecimalString(sign: Sign, magnitude: bigint, exponent: number): string {
  const prefix = sign ? '-' : '';
  if (exponent >= 0) return prefix + (magnitude << BigInt(exponent)).toString();
  const k = -exponent;
  const digits = (magnitude * 5n ** BigInt(k)).toString().padStart(k + 1, '0');
  let text = `${digits.slice(0, digits.length - k)}.${digits.slice(digits.length - k)}`;
  text = text.replace(/0+$/, '').replace(/\.$/, '');
  return prefix + text;
}

// value equality (including the sign of zero) of two numbers in the same radix
function sameValue(a: RadixNumber, b: RadixNumber): boolean {
  if (a.sign !== b.sign) return false;
  const shift = a.exponent - b.exponent;
  const scaledA = shift >= 0 ? a.significand * powRadix(a.radix, shift) : a.significand;
  const scaledB = shift >= 0 ? b.significand : b.significand * powRadix(a.radix, -shift);
  return scaledA === scaledB;
}

// "1 digit" / "3 bits" helper
function count(n: number, radix: 2 | 10): string {
  const word = radix === 10 ? 'digit' : 'bit';
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// round text to `digits` digits with all four methods
export function roundingDemo(
  text: string,
  radix: 2 | 10,
  digits: number,
  digitsMode: DigitsMode,
): ParseResult<RoundingDemoResult> {
  const min = digitsMode === 'significant' ? 1 : 0;
  if (!Number.isInteger(digits) || digits < min || digits > MAX_DEMO_DIGITS) {
    return { ok: false, error: `The number of digits must be a whole number from ${min} to ${MAX_DEMO_DIGITS}.` };
  }
  const parsed = radix === 10 ? parseDecimalNumber(text) : parseBinaryNumber(text);
  if (!parsed.ok) return parsed;
  const input = parsed.value;
  const { sign, significand, exponent } = input;

  const isZero = significand === 0n;
  const significantDigits = isZero ? 0 : digitCountRadix(significand, radix);
  const fractionDigits = Math.max(0, -exponent);
  const dropCount =
    digitsMode === 'significant'
      ? Math.max(0, significantDigits - digits)
      : Math.max(0, fractionDigits - digits);

  const unit = radix === 10 ? 'digit' : 'bit';
  const summary =
    digitsMode === 'significant'
      ? isZero
        ? 'Zero, nothing to round.'
        : `Keep ${count(digits, radix)} of ${significantDigits}, drop ${count(dropCount, radix)}.`
      : `Keep ${count(digits, radix)} after the point (input has ${fractionDigits}), drop ${count(dropCount, radix)}.`;

  const rows: RoundingRow[] = ROUNDING_MODES.map(({ id: mode, label }) => {
    const r = roundMagnitude(significand, dropCount, radix, mode, sign);
    let kept = r.kept;
    let resultExponent = exponent + dropCount;
    let reason = dropCount === 0 ? 'Already fits.' : r.reason;
    if (r.carryOut) {
      reason += ` The carry adds a new leading ${unit}.`;
      if (digitsMode === 'significant' && kept === powRadix(radix, digits)) {
        // e.g. 9.99 -> 10.0 has one digit too many for 2 significant digits: drop the trailing 0
        kept /= BigInt(radix);
        resultExponent += 1;
        reason += ' Trailing 0 dropped.';
      }
    }
    const result: RadixNumber = { radix, sign, significand: kept, exponent: resultExponent };
    const resultText = positional(sign, kept, resultExponent, radix);
    return {
      mode,
      label,
      result,
      resultText,
      scientificText:
        radix === 10 ? toScientificString({ kind: 'finite', sign, coefficient: kept, exponent: resultExponent }) : undefined,
      decimalValue: radix === 2 ? binaryToDecimalString(sign, kept, resultExponent) : undefined,
      discardedText: dropCount > 0 ? r.discarded.toString(radix).padStart(dropCount, '0') : '',
      reason: isZero && dropCount === 0 ? 'Zero stays zero.' : reason,
      increment: r.increment,
      carry: r.carryOut,
      changed: !sameValue(input, result),
    };
  });

  return {
    ok: true,
    value: {
      input,
      inputText: positional(sign, significand, exponent, radix),
      inputDecimalValue: radix === 2 ? binaryToDecimalString(sign, significand, exponent) : undefined,
      significantDigits,
      fractionDigits,
      dropCount,
      splitText:
        dropCount > 0
          ? positional(sign, significand, exponent, radix, exponent + dropCount)
          : positional(sign, significand, exponent, radix),
      alreadyFits: dropCount === 0,
      summary,
      rows,
    },
  };
}
