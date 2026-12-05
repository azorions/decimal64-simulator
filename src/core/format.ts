// formatting values and bit patterns as text
import { toBits } from './bigint';
import type { Decimal64Value } from './types';

// anything with the shape of a decimal value (the coefficient may exceed 16 digits)
export type DecimalLike = Pick<Decimal64Value, 'kind' | 'sign' | 'coefficient' | 'exponent'>;

// to-scientific-string from the General Decimal Arithmetic spec (7.50 and 7.5 print differently)
// adjusted = exponent + digits - 1. Plain notation if exponent <= 0 and adjusted >= -6, otherwise d.ddd...E+adjusted
export function toScientificString(v: DecimalLike): string {
  const sign = v.sign ? '-' : '';
  if (v.kind === 'inf') return `${sign}Infinity`;
  if (v.kind === 'qnan' || v.kind === 'snan') {
    const payload = v.coefficient === 0n ? '' : v.coefficient.toString();
    return `${sign}${v.kind === 'snan' ? 's' : ''}NaN${payload}`;
  }
  const c = v.coefficient.toString();
  const adjusted = v.exponent + c.length - 1;
  if (v.exponent <= 0 && adjusted >= -6) {
    if (v.exponent === 0) return sign + c;
    const intLen = c.length + v.exponent; // digits before the point
    if (intLen > 0) return `${sign}${c.slice(0, intLen)}.${c.slice(intLen)}`;
    return `${sign}0.${'0'.repeat(-intLen)}${c}`;
  }
  const mantissa = c.length > 1 ? `${c[0]}.${c.slice(1)}` : c;
  return `${sign}${mantissa}E${adjusted >= 0 ? '+' : '-'}${Math.abs(adjusted)}`;
}

// plain decimal with no exponent, trailing zeros are kept (7.50 stays 7.50)
export function toPlainString(v: DecimalLike): string {
  if (v.kind !== 'finite') return toScientificString(v);
  const sign = v.sign ? '-' : '';
  const c = v.coefficient.toString();
  if (v.exponent >= 0) {
    return v.coefficient === 0n ? `${sign}0` : sign + c + '0'.repeat(v.exponent);
  }
  const intLen = c.length + v.exponent;
  if (intLen > 0) return `${sign}${c.slice(0, intLen)}.${c.slice(intLen)}`;
  return `${sign}0.${'0'.repeat(-intLen)}${c}`;
}

// "coefficient x 10^exponent" with the sign in front, e.g. "-750 x 10^-2"
export function formatCoefficientPower(v: DecimalLike): string {
  if (v.kind !== 'finite') return toScientificString(v);
  return `${v.sign ? '-' : ''}${v.coefficient} × 10^${v.exponent}`;
}

// the 64-bit pattern as 16 uppercase hex digits
export function toHex16(bits: bigint): string {
  return bits.toString(16).toUpperCase().padStart(16, '0');
}

// hex in groups of 4, e.g. "2230 0000 0000 03D0"
export function groupHex(hex: string): string {
  return hex.replace(/(.{4})(?=.)/g, '$1 ');
}

// the four decimal64 fields of a bit pattern as binary strings
export interface BinaryFields {
  sign: string;
  combination: string;
  exponent: string;
  declets: string[];
}

// split a 64-bit pattern into sign (1) | combination (5) | exponent
// continuation (8) | coefficient continuation (5 declets x 10 bits).
export function splitFields(bits: bigint): BinaryFields {
  const all = toBits(bits, 64);
  return {
    sign: all.slice(0, 1),
    combination: all.slice(1, 6),
    exponent: all.slice(6, 14),
    declets: [0, 1, 2, 3, 4].map((k) => all.slice(14 + 10 * k, 24 + 10 * k)),
  };
}

// binary as "S | CCCCC | EEEEEEEE | DDDDDDDDDD x5"
export function formatBinaryFields(bits: bigint): string {
  const f = splitFields(bits);
  return `${f.sign} | ${f.combination} | ${f.exponent} | ${f.declets.join(' ')}`;
}
