import { useEffect, useRef } from 'react';
import { toBits } from '../core/bigint';

// optional captions printed under each field of the word
export interface WordCaptions {
  sign?: string;
  combination?: string;
  exponent?: string;
  declets?: string[];
}

interface Group {
  key: string;
  cls: string;
  name: string;
  from: number; // index into the 64-character bit string (0 = bit 63)
  to: number;
  caption?: string;
}

// draws the 64 bits like a register diagram, one colour per field (bits that change get animated)
export function BitWord({ bits, captions }: { bits: bigint; captions?: WordCaptions }) {
  const all = toBits(bits, 64);
  const previous = useRef<string | null>(null);
  const before = previous.current;
  useEffect(() => {
    previous.current = all;
  }, [all]);

  const groups: Group[] = [
    { key: 's', cls: 'f-sign', name: 'Sign', from: 0, to: 1, caption: captions?.sign },
    { key: 'c', cls: 'f-comb', name: 'Combination', from: 1, to: 6, caption: captions?.combination },
    { key: 'e', cls: 'f-exp', name: 'Exponent continuation', from: 6, to: 14, caption: captions?.exponent },
    ...[0, 1, 2, 3, 4].map((k) => ({
      key: `d${k}`,
      cls: `f-coef${k % 2 ? ' alt' : ''}`,
      name: `Declet ${k + 1}`,
      from: 14 + 10 * k,
      to: 24 + 10 * k,
      caption: captions?.declets?.[k],
    })),
  ];

  return (
    <div className="word-wrap">
    <div className="word" role="img" aria-label={`64-bit pattern ${all}`}>
      {groups.map((g) => (
        <div className={`field-group ${g.cls}`} key={g.key} aria-hidden="true">
          <div className="range">
            <span>{63 - g.from}</span>
            {g.to - g.from > 1 && <span>{63 - (g.to - 1)}</span>}
          </div>
          <div className="bits">
            {[...all.slice(g.from, g.to)].map((b, i) => {
              const index = g.from + i;
              const changed = before !== null && before[index] !== b;
              return (
                <span key={`${index}-${b}`} className={`bit${b === '1' ? ' on' : ''}${changed ? ' changed' : ''}`}>
                  {b}
                </span>
              );
            })}
          </div>
          <div className="name">
            {g.name}
            {g.caption && <b>{g.caption}</b>}
          </div>
        </div>
      ))}
    </div>
    </div>
  );
}
