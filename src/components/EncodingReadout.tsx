import type { Encoding } from '../core/encode';
import { formatBinaryFields, groupHex, splitFields } from '../core/format';
import { CopyButton } from './CopyButton';

// hex and binary output with copy buttons, binary is shown as S | CCCCC | EEEEEEEE | declets
export function EncodingReadout({ encoding }: { encoding: Encoding }) {
  const f = splitFields(encoding.bits);
  return (
    <dl className="readout">
      <dt>Hexadecimal</dt>
      <dd>
        <span className="hex-big">
          {encoding.hex}
        </span>
        <span style={{ color: 'var(--text-light)', marginLeft: 14 }}>{groupHex(encoding.hex)}</span>
      </dd>
      <dd>
        <CopyButton text={encoding.hex} label="hexadecimal" />
      </dd>
      <dt>Binary</dt>
      <dd className="bin-line" aria-label={formatBinaryFields(encoding.bits)}>
        <span className="s">{f.sign}</span>
        <span className="sep"> | </span>
        <span className="c">{f.combination}</span>
        <span className="sep"> | </span>
        <span className="e">{f.exponent}</span>
        <span className="sep"> | </span>
        {f.declets.map((d, k) => (
          <span key={k} className={`d${k % 2 ? ' alt' : ''}`}>
            {d}
            {k < 4 ? ' ' : ''}
          </span>
        ))}
      </dd>
      <dd>
        <CopyButton text={formatBinaryFields(encoding.bits)} label="binary" />
      </dd>
    </dl>
  );
}
