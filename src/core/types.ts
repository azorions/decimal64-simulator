// types and constants for decimal64
// value = (-1)^sign x coefficient x 10^exponent, coefficient is up to 16 digits.
// The coefficient is a BigInt since 16 digits is too big for a JS number to hold exactly.

// sign bit: 0 = positive, 1 = negative (zeros and infinities carry a sign too)
export type Sign = 0 | 1;

// the four classes of decimal64 datum
export type Kind = 'finite' | 'inf' | 'qnan' | 'snan';

// a decimal64 value
// - finite: coefficient 0 ... 10^16-1, exponent -398 ... +369
// - inf:    coefficient 0, exponent 0 (ignored)
// - qnan / snan: coefficient holds the diagnostic payload (0 ... 10^15-1)
export interface Decimal64Value {
  sign: Sign;
  coefficient: bigint;
  exponent: number;
  kind: Kind;
}

// number of decimal digits in the coefficient (the precision p)
export const PRECISION = 16;
// exponent bias: biased exponent = q + 398, so the stored value is never negative
export const BIAS = 398;
// smallest exponent q of the integer coefficient (q_min = emin - p + 1)
export const Q_MIN = -398;
// largest exponent q of the integer coefficient (q_max = emax - p + 1)
export const Q_MAX = 369;
// emax: largest "scientific" exponent (exponent of the leading digit)
export const E_MAX = 384;
// emin: smallest scientific exponent of a NORMAL number; below it is subnormal
export const E_MIN = -383;
// largest representable coefficient, 9 999 999 999 999 999
export const MAX_COEFFICIENT = 10n ** 16n - 1n;
// largest NaN payload: 15 digits fit in the five declets of the trailing field
export const MAX_PAYLOAD = 10n ** 15n - 1n;

// rounding methods:
// - chop:        truncate toward zero (roundTowardZero)
// - up:          toward +inf (roundTowardPositive)
// - down:        toward -inf (roundTowardNegative)
// - nearestEven: to nearest, ties to even (roundTiesToEven, the IEEE default)
export type RoundingMode = 'chop' | 'up' | 'down' | 'nearestEven';

// display metadata for the rounding methods, in the order the UI lists them
export const ROUNDING_MODES: ReadonlyArray<{ id: RoundingMode; label: string; ieee: string }> = [
  { id: 'nearestEven', label: 'Round to nearest, ties to even', ieee: 'roundTiesToEven' },
  { id: 'chop', label: 'Chopping (toward zero)', ieee: 'roundTowardZero' },
  { id: 'up', label: 'Round up (toward +∞)', ieee: 'roundTowardPositive' },
  { id: 'down', label: 'Round down (toward −∞)', ieee: 'roundTowardNegative' },
];

// human-readable name of a rounding mode
export function roundingLabel(mode: RoundingMode): string {
  return ROUNDING_MODES.find((m) => m.id === mode)!.label;
}

// IEEE flags, plus clamped (not an IEEE flag, decNumber reports it too)
export interface Flags {
  invalid: boolean;
  divisionByZero: boolean;
  overflow: boolean;
  underflow: boolean;
  inexact: boolean;
  clamped: boolean;
}

// a fresh flag set with nothing raised
export function noFlags(): Flags {
  return {
    invalid: false,
    divisionByZero: false,
    overflow: false,
    underflow: false,
    inexact: false,
    clamped: false,
  };
}

// flag names in display order
export const FLAG_LABELS: [keyof Flags, string][] = [
  ['invalid', 'Invalid operation'],
  ['divisionByZero', 'Division by zero'],
  ['overflow', 'Overflow'],
  ['underflow', 'Underflow'],
  ['inexact', 'Inexact'],
  ['clamped', 'Clamped'],
];

// one row of the G/R/S register drawing
export interface RegisterRow {
  label: string;
  coefficient: string;
  g?: string;
  r?: string;
  s?: string;
  note?: string;
}

// one step of the explanation
export interface Step {
  title: string;
  lines: string[];
  register?: RegisterRow[];
  tone?: 'normal' | 'special' | 'warning';
}

// build a finite value (no range checks; callers guarantee validity)
export function finite(sign: Sign, coefficient: bigint, exponent: number): Decimal64Value {
  return { kind: 'finite', sign, coefficient, exponent };
}

// +/-Infinity
export function infinity(sign: Sign): Decimal64Value {
  return { kind: 'inf', sign, coefficient: 0n, exponent: 0 };
}

// a quiet NaN with an optional payload
export function quietNaN(sign: Sign = 0, payload = 0n): Decimal64Value {
  return { kind: 'qnan', sign, coefficient: payload, exponent: 0 };
}

// a signaling NaN with an optional payload
export function signalingNaN(sign: Sign = 0, payload = 0n): Decimal64Value {
  return { kind: 'snan', sign, coefficient: payload, exponent: 0 };
}

// true for qNaN and sNaN
export function isNaN64(v: Decimal64Value): boolean {
  return v.kind === 'qnan' || v.kind === 'snan';
}

// true for a finite zero of either sign
export function isZero(v: Decimal64Value): boolean {
  return v.kind === 'finite' && v.coefficient === 0n;
}
