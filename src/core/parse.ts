// parsing for decimal, binary and 16-digit hex input
// The coefficient is kept exactly as typed, so 65.0 (650 x 10^-1) and 65 stay different.
// Errors are returned as messages so the UI can show them under the input.
import type { Kind, Sign } from './types';

// a parsed value or an error message
export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

// an exact decimal number as typed: (-1)^sign x coefficient x 10^exponent
export interface ExactDecimal {
  kind: Kind;
  sign: Sign;
  // exact coefficient (any length) or NaN payload
  coefficient: bigint;
  exponent: number;
}

// a finite number in radix 2 or 10: (-1)^sign x significand x radix^exponent
export interface RadixNumber {
  radix: 2 | 10;
  sign: Sign;
  significand: bigint;
  exponent: number;
}

// largest |exponent| accepted. Anything bigger would overflow/underflow anyway.
export const EXPONENT_LIMIT = 1_000_000;

const fail = <T>(error: string): ParseResult<T> => ({ ok: false, error });

// trim and replace the unicode minus sign with '-'
function normalize(text: string): string {
  return text.trim().replace(/−/g, '-');
}

// remove one leading sign, returns null if there are two (like --5)
function takeSign(text: string): { sign: Sign; rest: string } | null {
  let sign: Sign = 0;
  let rest = text;
  if (rest[0] === '+' || rest[0] === '-') {
    sign = rest[0] === '-' ? 1 : 0;
    rest = rest.slice(1);
  }
  if (rest[0] === '+' || rest[0] === '-') return null;
  return { sign, rest };
}

// parse an optionally signed integer exponent string, enforcing EXPONENT_LIMIT
function parseExponentDigits(text: string): ParseResult<number> {
  const big = BigInt(text);
  if (big > BigInt(EXPONENT_LIMIT) || big < -BigInt(EXPONENT_LIMIT)) {
    return fail(`Exponent is too large (max ±${EXPONENT_LIMIT.toLocaleString('en-US')}).`);
  }
  return { ok: true, value: Number(big) };
}

// parse a decimal like 123.45, -0.0001, 1.5E+10, Infinity, NaN, sNaN (NaN can have a payload like NaN123)
// exponentField is the separate "x 10^exp" box, it gets added to the exponent
export function parseDecimal(input: string, exponentField = ''): ParseResult<ExactDecimal> {
  const text = normalize(input);
  if (text === '') return fail('Enter a number, e.g. 123.45, -0.0001, 1.5E+10, NaN or Infinity.');
  const signed = takeSign(text);
  if (!signed) return fail('Only one leading sign (+ or −) is allowed.');
  const { sign, rest } = signed;

  let extra = 0;
  const field = normalize(exponentField);
  if (field !== '') {
    if (!/^[+-]?\d+$/.test(field)) return fail('The exponent field must be a whole number like 3 or -12.');
    const e = parseExponentDigits(field);
    if (!e.ok) return e;
    extra = e.value;
  }

  const lower = rest.toLowerCase();
  if (lower === 'inf' || lower === 'infinity') {
    if (field !== '') return fail('The exponent field is used only for finite numbers.');
    return { ok: true, value: { kind: 'inf', sign, coefficient: 0n, exponent: 0 } };
  }
  const nan = /^(q?nan|snan)(\d*)$/.exec(lower);
  if (nan) {
    if (field !== '') return fail('The exponent field is used only for finite numbers.');
    const payloadDigits = nan[2].replace(/^0+/, '');
    if (payloadDigits.length > 15) return fail('A NaN payload can have at most 15 digits.');
    return {
      ok: true,
      value: {
        kind: nan[1] === 'snan' ? 'snan' : 'qnan',
        sign,
        coefficient: payloadDigits === '' ? 0n : BigInt(payloadDigits),
        exponent: 0,
      },
    };
  }

  // mantissa: digits with at most one '.', then an optional exponent
  let intDigits = '';
  let fracDigits = '';
  let seenPoint = false;
  let i = 0;
  const offset = text.length - rest.length; // for 1-based positions in messages
  for (; i < rest.length; i++) {
    const ch = rest[i];
    if (ch >= '0' && ch <= '9') {
      if (seenPoint) fracDigits += ch;
      else intDigits += ch;
    } else if (ch === '.') {
      if (seenPoint) return fail('Only one decimal point is allowed.');
      seenPoint = true;
    } else if (ch === 'e' || ch === 'E') {
      break;
    } else {
      return fail(`Unexpected character "${ch}" at position ${offset + i + 1}.`);
    }
  }
  if (intDigits === '' && fracDigits === '') return fail('A number needs at least one digit.');

  let exponent = 0;
  if (i < rest.length) {
    const expText = rest.slice(i + 1);
    if (!/^[+-]?\d+$/.test(expText)) {
      const bad = /[^0-9+-]/.exec(expText);
      if (bad) return fail(`Unexpected character "${bad[0]}" at position ${offset + i + 2 + bad.index}.`);
      return fail('The exponent after "E" needs at least one digit, e.g. 1.5E+10.');
    }
    const e = parseExponentDigits(expText);
    if (!e.ok) return e;
    exponent = e.value;
  }

  const total = exponent + extra - fracDigits.length;
  if (Math.abs(total) > EXPONENT_LIMIT) {
    return fail(`Exponent is too large (max ±${EXPONENT_LIMIT.toLocaleString('en-US')}).`);
  }
  return {
    ok: true,
    value: { kind: 'finite', sign, coefficient: BigInt(intDigits + fracDigits), exponent: total },
  };
}

// a finite decimal number for the rounding demo (NaN/Infinity cannot be rounded)
export function parseDecimalNumber(input: string): ParseResult<RadixNumber> {
  const parsed = parseDecimal(input);
  if (!parsed.ok) return parsed;
  if (parsed.value.kind !== 'finite') return fail('Only finite numbers can be rounded (no NaN or Infinity).');
  const { sign, coefficient, exponent } = parsed.value;
  return { ok: true, value: { radix: 10, sign, significand: coefficient, exponent } };
}

// parse a binary number like -101.0110101 (value = significand x 2^-(bits after the point))
export function parseBinaryNumber(input: string): ParseResult<RadixNumber> {
  const text = normalize(input);
  if (text === '') return fail('Enter a number, e.g. -101.0110101.');
  const signed = takeSign(text);
  if (!signed) return fail('Only one leading sign (+ or −) is allowed.');
  const { sign, rest } = signed;
  let digits = '';
  let fracLen = 0;
  let seenPoint = false;
  for (const ch of rest) {
    if (ch === '0' || ch === '1') {
      digits += ch;
      if (seenPoint) fracLen++;
    } else if (ch === '.') {
      if (seenPoint) return fail('Only one binary point is allowed.');
      seenPoint = true;
    } else {
      return fail(`Binary numbers may only contain 0, 1, one "." and a leading sign ("${ch}" is not allowed).`);
    }
  }
  if (digits === '') return fail('A number needs at least one digit.');
  // `0 - fracLen` (not `-fracLen`) avoids producing the float -0 when there are no fraction bits
  return { ok: true, value: { radix: 2, sign, significand: BigInt('0b' + digits), exponent: 0 - fracLen } };
}

// parse 16 hex digits (spaces, 0x or # and lower case are allowed)
export function parseHex64(input: string): ParseResult<bigint> {
  let text = input.replace(/\s+/g, '');
  if (text.startsWith('#')) text = text.slice(1);
  else if (/^0x/i.test(text)) text = text.slice(2);
  if (text === '') return fail('Enter a 16-digit hex encoding, e.g. 22300000000003D0.');
  const bad = /[^0-9a-fA-F]/.exec(text);
  if (bad) return fail(`"${bad[0]}" is not a hex digit (use 0–9 and A–F).`);
  if (text.length !== 16) {
    return fail(`A decimal64 encoding must be exactly 16 hex digits (got ${text.length}).`);
  }
  return { ok: true, value: BigInt('0x' + text) };
}
