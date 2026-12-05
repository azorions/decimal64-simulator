import { FLAG_LABELS, type Flags } from '../core/types';

const FLAG_INFO: Record<keyof Flags, { tone: 'bad' | 'warn' | 'info'; title: string }> = {
  invalid: { tone: 'bad', title: 'Invalid operation, result is NaN' },
  divisionByZero: { tone: 'bad', title: 'Divided by zero' },
  overflow: { tone: 'bad', title: 'Too large for decimal64' },
  underflow: { tone: 'warn', title: 'Tiny and inexact' },
  inexact: { tone: 'warn', title: 'Rounding changed the value' },
  clamped: { tone: 'info', title: 'Exponent changed to fit' },
};

// the IEEE exception flags an operation raised, or a note that it was exact
export function FlagList({ flags }: { flags: Flags }) {
  const raised = FLAG_LABELS.filter(([k]) => flags[k]);
  return (
    <ul className="flags" aria-label="Exception flags">
      {raised.length === 0 && <li className="flag none">No exceptions</li>}
      {raised.map(([k, label]) => (
        <li key={k} className={`flag ${FLAG_INFO[k].tone}`} title={FLAG_INFO[k].title}>
          {label}
        </li>
      ))}
    </ul>
  );
}
