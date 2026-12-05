// DPD (densely packed decimal, IEEE 754-2008 section 3.5.2): 3 digits in 10 bits
//
// BCD digits: d1 = a b c d, d2 = e f g h, d3 = i j k m
// declet: p q r s t u v w x y
// a, e, i = 1 when that digit is 8 or 9
//
//   a e i | p q r | s t u | v | w x y
//   0 0 0 | b c d | f g h | 0 | j k m      all digits small
//   0 0 1 | b c d | f g h | 1 | 0 0 m      d3 large
//   0 1 0 | b c d | j k h | 1 | 0 1 m      d2 large
//   1 0 0 | j k d | f g h | 1 | 1 0 m      d1 large
//   1 1 0 | j k d | 0 0 h | 1 | 1 1 m      d1, d2 large
//   1 0 1 | f g d | 0 1 h | 1 | 1 1 m      d1, d3 large
//   0 1 1 | b c d | 1 0 h | 1 | 1 1 m      d2, d3 large
//   1 1 1 | 0 0 d | 1 1 h | 1 | 1 1 m      all digits large

// bit k (0 = least significant) of a small integer
function bit(value: number, k: number): number {
  return (value >> k) & 1;
}

// pack ten bits p..y (most significant first) into an integer 0-1023
function pack(bits: number[]): number {
  return bits.reduce((acc, b) => (acc << 1) | b, 0);
}

// the table row text for each indicator pattern (a e i), used in explanations
const RULES: Record<string, string> = {
  '000': 'all digits 0–7: pqr = bcd, stu = fgh, v = 0, wxy = jkm',
  '001': 'third digit is 8/9: pqr = bcd, stu = fgh, v = 1, wxy = 00m',
  '010': 'second digit is 8/9: pqr = bcd, stu = jkh, v = 1, wxy = 01m',
  '100': 'first digit is 8/9: pqr = jkd, stu = fgh, v = 1, wxy = 10m',
  '110': 'first and second digits are 8/9: pqr = jkd, stu = 00h, v = 1, wxy = 11m',
  '101': 'first and third digits are 8/9: pqr = fgd, stu = 01h, v = 1, wxy = 11m',
  '011': 'second and third digits are 8/9: pqr = bcd, stu = 10h, v = 1, wxy = 11m',
  '111': 'all digits are 8/9: pqr = 00d, stu = 11h, v = 1, wxy = 11m',
};

// throws if d isn't 0-9
function checkDigit(d: number): void {
  if (!Number.isInteger(d) || d < 0 || d > 9) throw new RangeError(`not a decimal digit: ${d}`);
}

// 3 digits -> 10-bit declet using the table above
export function encodeDeclet(d1: number, d2: number, d3: number): number {
  [d1, d2, d3].forEach(checkDigit);
  // BCD bits of each digit
  const [a, b, c, d] = [bit(d1, 3), bit(d1, 2), bit(d1, 1), bit(d1, 0)];
  const [e, f, g, h] = [bit(d2, 3), bit(d2, 2), bit(d2, 1), bit(d2, 0)];
  const [i, j, k, m] = [bit(d3, 3), bit(d3, 2), bit(d3, 1), bit(d3, 0)];
  switch (`${a}${e}${i}`) {
    case '000':
      return pack([b, c, d, f, g, h, 0, j, k, m]);
    case '001':
      return pack([b, c, d, f, g, h, 1, 0, 0, m]);
    case '010':
      return pack([b, c, d, j, k, h, 1, 0, 1, m]);
    case '100':
      return pack([j, k, d, f, g, h, 1, 1, 0, m]);
    case '110':
      return pack([j, k, d, 0, 0, h, 1, 1, 1, m]);
    case '101':
      return pack([f, g, d, 0, 1, h, 1, 1, 1, m]);
    case '011':
      return pack([b, c, d, 1, 0, h, 1, 1, 1, m]);
    default: // '111'
      return pack([0, 0, d, 1, 1, h, 1, 1, 1, m]);
  }
}

// declet -> 3 digits (the 24 redundant patterns decode the same as the canonical ones)
export function decodeDeclet(declet: number): [number, number, number] {
  if (!Number.isInteger(declet) || declet < 0 || declet > 1023) {
    throw new RangeError(`not a 10-bit declet: ${declet}`);
  }
  const [p, q, r, s, t, u, v, w, x, y] = Array.from({ length: 10 }, (_, n) => bit(declet, 9 - n));
  const n3 = (h: number, mid: number, l: number) => h * 4 + mid * 2 + l; // 3 bits -> 0..7
  if (v === 0) return [n3(p, q, r), n3(s, t, u), n3(w, x, y)];
  if (w === 0 && x === 0) return [n3(p, q, r), n3(s, t, u), 8 + y];
  if (w === 0 && x === 1) return [n3(p, q, r), 8 + u, n3(s, t, y)];
  if (w === 1 && x === 0) return [8 + r, n3(s, t, u), n3(p, q, y)];
  // w x = 1 1: look at s t to see which digits are large
  if (s === 0 && t === 0) return [8 + r, 8 + u, n3(p, q, y)];
  if (s === 0 && t === 1) return [8 + r, n3(p, q, u), 8 + y];
  if (s === 1 && t === 0) return [n3(p, q, r), 8 + u, 8 + y];
  return [8 + r, 8 + u, 8 + y]; // s t = 1 1: p and q are ignored
}

// encode and also return which table row was used (shown in the UI)
export function explainDeclet(d1: number, d2: number, d3: number): {
  bits: number;
  indicator: string;
  rule: string;
} {
  const bits = encodeDeclet(d1, d2, d3);
  const indicator = `${d1 >= 8 ? 1 : 0}${d2 >= 8 ? 1 : 0}${d3 >= 8 ? 1 : 0}`;
  return { bits, indicator, rule: RULES[indicator] };
}
