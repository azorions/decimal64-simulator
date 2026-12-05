// the four rounding methods. The converter, the rounding tab and the arithmetic all use this
// so they round the same way. Values are magnitudes, the sign is passed separately.
import { digitCountRadix, powRadix } from './bigint';
import type { RoundingMode, Sign } from './types';

// -1, 0 or +1: the discarded part is below, exactly at, or above half a unit
export type HalfComparison = -1 | 0 | 1;

// the outcome of a rounding decision, with a one-line explanation
export interface RoundingDecision {
  increment: boolean;
  reason: string;
}

// decide whether to add one unit to the truncated magnitude
// sign: 0 = +, 1 = -. keptIsOdd: last kept digit is odd (only ties to even uses it).
// cmpHalf: dropped part vs half a unit. nonZero: anything non-zero was dropped.
export function decideRounding(
  mode: RoundingMode,
  sign: Sign,
  keptIsOdd: boolean,
  cmpHalf: HalfComparison,
  nonZero: boolean,
): RoundingDecision {
  if (!nonZero) {
    return { increment: false, reason: 'Nothing dropped, exact.' };
  }
  switch (mode) {
    case 'chop':
      return { increment: false, reason: 'Just drop the extra digits.' };
    case 'up':
      return sign === 0
        ? { increment: true, reason: 'Positive, so add 1.' }
        : { increment: false, reason: 'Negative, so just drop the digits.' };
    case 'down':
      return sign === 1
        ? { increment: true, reason: 'Negative, so add 1 to the magnitude.' }
        : { increment: false, reason: 'Positive, so just drop the digits.' };
    case 'nearestEven':
      if (cmpHalf < 0) return { increment: false, reason: 'Less than half, round down.' };
      if (cmpHalf > 0) return { increment: true, reason: 'More than half, round up.' };
      return keptIsOdd
        ? { increment: true, reason: 'Tie and last digit is odd, round up to even.' }
        : { increment: false, reason: 'Tie and last digit is even, keep it.' };
  }
}

// for G/R/S: compare the dropped part with half using G and a sticky flag (G = 5 is only a tie if sticky is 0)
export function guardStickyComparison(guard: number, sticky: boolean): { cmpHalf: HalfComparison; nonZero: boolean } {
  const cmpHalf: HalfComparison = guard > 5 ? 1 : guard < 5 ? -1 : sticky ? 1 : 0;
  return { cmpHalf, nonZero: guard !== 0 || sticky };
}

// full result of dropping digits from a magnitude and rounding
export interface MagnitudeRounding extends RoundingDecision {
  // magnitude with the low digits removed, before any increment
  truncated: bigint;
  // final magnitude (truncated, plus one if incremented)
  kept: bigint;
  // the removed low-order digits as an integer (to be shown padded to `dropCount`)
  discarded: bigint;
  dropCount: number;
  cmpHalf: HalfComparison;
  discardedNonZero: boolean;
  // the increment rippled through all kept digits and added a new leading digit (e.g. 99 -> 100)
  carryOut: boolean;
}

// drop the last dropCount digits (radix 10 or 2) and round. extraSticky = there were more non-zero digits after these
export function roundMagnitude(
  magnitude: bigint,
  dropCount: number,
  radix: 2 | 10,
  mode: RoundingMode,
  sign: Sign,
  extraSticky = false,
): MagnitudeRounding {
  if (magnitude < 0n) throw new RangeError('roundMagnitude expects a magnitude (≥ 0)');
  if (dropCount <= 0) {
    if (extraSticky) throw new RangeError('cannot round away a sticky remainder without dropping digits');
    return {
      ...decideRounding(mode, sign, false, -1, false),
      truncated: magnitude,
      kept: magnitude,
      discarded: 0n,
      dropCount: 0,
      cmpHalf: -1,
      discardedNonZero: false,
      carryOut: false,
    };
  }
  const unit = powRadix(radix, dropCount);
  const truncated = magnitude / unit;
  const discarded = magnitude % unit;
  const twice = discarded * 2n;
  // a sticky remainder only matters at an exact tie: it tips it above half
  // (Below half stays below: unit is even, so 2*discarded <= unit - 2.)
  let cmpHalf: HalfComparison = twice < unit ? -1 : twice > unit ? 1 : 0;
  if (cmpHalf === 0 && extraSticky) cmpHalf = 1;
  const discardedNonZero = discarded !== 0n || extraSticky;
  const keptIsOdd = truncated % 2n === 1n;
  const decision = decideRounding(mode, sign, keptIsOdd, cmpHalf, discardedNonZero);
  const kept = decision.increment ? truncated + 1n : truncated;
  const carryOut =
    decision.increment && truncated !== 0n && digitCountRadix(kept, radix) > digitCountRadix(truncated, radix);
  return { ...decision, truncated, kept, discarded, dropCount, cmpHalf, discardedNonZero, carryOut };
}
