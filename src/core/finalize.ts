// overflow and clamping, used by the converter and the arithmetic
// The overflow result depends on the rounding mode (IEEE 754 section 7.4).
import { pow10 } from './bigint';
import {
  E_MAX,
  MAX_COEFFICIENT,
  PRECISION,
  Q_MAX,
  finite,
  infinity,
  type Decimal64Value,
  type RoundingMode,
  type Sign,
} from './types';

// +/-9.999999999999999E+384, the largest finite decimal64 magnitude
export function maxFinite(sign: Sign): Decimal64Value {
  return finite(sign, MAX_COEFFICIENT, Q_MAX);
}

// the value an overflow produces under `mode`, with the reason in words
export function overflowResult(sign: Sign, mode: RoundingMode): { value: Decimal64Value; reason: string } {
  const toInfinity =
    mode === 'nearestEven' || (mode === 'up' && sign === 0) || (mode === 'down' && sign === 1);
  if (toInfinity) {
    const why = mode === 'nearestEven' ? 'round to nearest' : `rounding toward ${sign === 0 ? '+∞' : '−∞'}`;
    return { value: infinity(sign), reason: `Overflow → ${sign ? '−' : '+'}Infinity (${why}).` };
  }
  const why = mode === 'chop' ? 'chopping' : `rounding toward ${mode === 'up' ? '+∞' : '−∞'} on a ${sign ? 'negative' : 'positive'} number`;
  return {
    value: maxFinite(sign),
    reason: `Overflow → ${sign ? '−' : '+'}9.999999999999999E+384, the largest finite number (${why}).`,
  };
}

// overflow if the leading digit is above 10^384 (zero never overflows)
export function isOverflow(coefficient: bigint, exponent: number): boolean {
  if (coefficient === 0n) return false;
  return exponent + coefficient.toString().length - 1 > E_MAX;
}

// clamping: if q > 369 but the number fits, pad with zeros and set q = 369. Returns null if it doesn't fit.
export function clampHighExponent(
  coefficient: bigint,
  exponent: number,
): { coefficient: bigint; exponent: number; padding: number } | null {
  if (exponent <= Q_MAX) return { coefficient, exponent, padding: 0 };
  const padding = exponent - Q_MAX;
  if (coefficient === 0n) return { coefficient, exponent: Q_MAX, padding };
  if (coefficient.toString().length + padding > PRECISION) return null;
  return { coefficient: coefficient * pow10(padding), exponent: Q_MAX, padding };
}
