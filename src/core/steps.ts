// step text for encoding and decoding (used by the converter and the arithmetic tab)
import { toBits } from './bigint';
import type { Decoding } from './decode';
import { biasedExponentBits, type Encoding } from './encode';
import { formatBinaryFields, formatCoefficientPower, groupHex } from './format';
import { BIAS, type Decimal64Value, type Step } from './types';

// the final "assemble" step: the fields side by side, then binary and hex
function assembleStep(enc: Encoding): Step {
  return {
    title: 'Assemble the 64 bits',
    lines: [
      'sign | combination | exponent continuation | coefficient continuation (5 declets)',
      `Binary: ${formatBinaryFields(enc.bits)}`,
      `Hex:    ${enc.hex}  (${groupHex(enc.hex)})`,
    ],
  };
}

// one explanatory line per declet: digits -> bits and the table row used
function decletLines(enc: Encoding): string[] {
  return enc.decletInfo.map(
    (d, k) => `Declet ${k + 1}: ${d.digits} → ${toBits(d.bits, 10)}   [aei = ${d.indicator}: ${d.rule}]`,
  );
}

// encoding steps: biased exponent, combination field, declets, then the 64 bits
export function encodingSteps(value: Decimal64Value, enc: Encoding): Step[] {
  if (value.kind === 'inf') {
    return [
      {
        title: 'Encode ±Infinity',
        tone: 'special',
        lines: [
          `Sign bit = ${enc.sign} (${enc.sign ? 'negative' : 'positive'}).`,
          'Combination field = 11110 (infinity).',
          'Exponent and coefficient continuation are all zeros.',
        ],
      },
      assembleStep(enc),
    ];
  }
  if (value.kind === 'qnan' || value.kind === 'snan') {
    const signaling = value.kind === 'snan';
    return [
      {
        title: `Encode ${signaling ? 'a signaling' : 'a quiet'} NaN`,
        tone: 'special',
        lines: [
          'Combination field = 11111 (NaN).',
          `First exponent-continuation bit = ${signaling ? '1 (signaling)' : '0 (quiet)'}, the other 7 bits are 0.`,
          `Payload = ${value.coefficient}, stored in the declets as ${enc.coefficientDigits}.`,
        ],
      },
      { title: 'Coefficient continuation (payload, DPD)', lines: decletLines(enc) },
      assembleStep(enc),
    ];
  }
  const biased = enc.biasedExponent!;
  const { high, low } = biasedExponentBits(biased);
  const msd = enc.msd!;
  const comb = toBits(enc.combination, 5);
  return [
    {
      title: 'Biased exponent',
      lines: [
        `Biased exponent = q + ${BIAS} = ${value.exponent} + ${BIAS} = ${biased}.`,
        `${biased} = ${high} ${low} in binary. Top 2 bits go to the combination field, low 8 bits are the exponent continuation.`,
      ],
    },
    {
      title: 'Combination field (MSD + exponent MSBs)',
      lines: [
        `Coefficient = ${enc.coefficientDigits}, MSD = ${msd}.`,
        msd <= 7
          ? `MSD ≤ 7, so combination = ${high} + ${toBits(msd, 3)} = ${comb}.`
          : `MSD is 8 or 9, so combination = 11 + ${high} + ${msd & 1} = ${comb}.`,
      ],
    },
    { title: 'Coefficient continuation (Densely Packed Decimal)', lines: decletLines(enc) },
    assembleStep(enc),
  ];
}

// the encoding steps as one step (used at the end of the arithmetic tab)
export function encodingSummaryStep(value: Decimal64Value, enc: Encoding, title = 'Encode the result'): Step {
  return { title, lines: encodingSteps(value, enc).flatMap((s) => s.lines) };
}

// steps for decoding a hex operand
export function decodingSteps(label: string, dec: Decoding): Step {
  const comb = toBits(dec.combination, 5);
  const lines = [`${label} = ${dec.hex} → ${formatBinaryFields(dec.bits)}`, `Sign bit = ${dec.sign}.`];
  if (dec.combinationRule === 'infinity') {
    lines.push(`Combination ${comb} = 11110 → ${dec.sign ? '−' : '+'}Infinity.`);
  } else if (dec.combinationRule === 'nan') {
    lines.push(
      `Combination ${comb} = 11111 → NaN; first exponent-continuation bit = ${dec.value.kind === 'snan' ? '1 → signaling' : '0 → quiet'}.`,
    );
    if (dec.value.coefficient !== 0n) lines.push(`Payload from the declets = ${dec.value.coefficient}.`);
  } else {
    const high = dec.combinationRule === 'msd-8-9' ? comb.slice(2, 4) : comb.slice(0, 2);
    lines.push(
      dec.combinationRule === 'msd-8-9'
        ? `Combination ${comb} starts with 11 → exponent MSBs = ${high}, MSD = 100${comb[4]} = ${dec.msd}.`
        : `Combination ${comb} → exponent MSBs = ${high}, MSD = ${comb.slice(2)} = ${dec.msd}.`,
      `Biased exponent = ${high} ${toBits(dec.exponentContinuation, 8)} = ${dec.biasedExponent} → q = ${dec.biasedExponent} − ${BIAS} = ${dec.value.exponent}.`,
      `Declets → ${dec.declets.map((d) => d.digits).join(' ')} → coefficient = ${dec.msd}${dec.declets.map((d) => d.digits).join('')} = ${dec.value.coefficient}.`,
      `Value = ${formatCoefficientPower(dec.value)}.`,
    );
  }
  lines.push(...dec.notes);
  return { title: `Decode ${label} from hex`, lines };
}
