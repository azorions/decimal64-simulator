// BigInt helpers, all the coefficient math uses BigInt so nothing gets rounded by JS

const pow10Cache: bigint[] = [1n];

// 10^n as a BigInt (cached)
export function pow10(n: number): bigint {
  if (n < 0 || !Number.isInteger(n)) throw new RangeError(`pow10: bad exponent ${n}`);
  for (let i = pow10Cache.length; i <= n; i++) pow10Cache.push(pow10Cache[i - 1] * 10n);
  return pow10Cache[n];
}

// 2^n as a BigInt (n >= 0); binary rounding works with powers of two
export function pow2(n: number): bigint {
  if (n < 0 || !Number.isInteger(n)) throw new RangeError(`pow2: bad exponent ${n}`);
  return 1n << BigInt(n);
}

// radix^n for radix 2 or 10
export function powRadix(radix: 2 | 10, n: number): bigint {
  return radix === 10 ? pow10(n) : pow2(n);
}

// number of decimal digits (0 counts as 1)
export function digitCount(n: bigint): number {
  if (n < 0n) throw new RangeError('digitCount expects a non-negative value');
  return n.toString().length;
}

// number of digits of a non-negative integer written in the given radix
export function digitCountRadix(n: bigint, radix: 2 | 10): number {
  return n.toString(radix).length;
}

// left-pad the decimal digits of n with zeros to `width` (e.g. 750 -> "0000000000000750")
export function padDigits(n: bigint, width: number): string {
  return n.toString().padStart(width, '0');
}

// bits of a non-negative integer as a zero-padded binary string of `width` characters
export function toBits(n: bigint | number, width: number): string {
  return n.toString(2).padStart(width, '0');
}
