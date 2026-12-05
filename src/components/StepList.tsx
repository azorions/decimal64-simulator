import { useEffect, useState } from 'react';
import type { RegisterRow, Step } from '../core/types';

// G/R/S register drawing: 16 digits then G, R, S (leading zeros are dimmed)
function RegisterTable({ rows }: { rows: RegisterRow[] }) {
  const width = Math.max(16, ...rows.map((r) => r.coefficient.length));
  return (
    <table className="register" aria-label="Register: coefficient digits followed by guard, round and sticky">
      <thead>
        <tr>
          <th />
          <th colSpan={width}>coefficient ({width} digits)</th>
          <th className="gap" />
          <th>G</th>
          <th>R</th>
          <th>S</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => {
          const digits = row.coefficient.padStart(width, ' ');
          const firstSignificant = digits.search(/[1-9]/);
          return (
            <tr key={i} className={row.label === '=' ? 'total' : undefined}>
              <td className="label">{row.label}</td>
              {[...digits].map((d, j) => (
                <td key={j} className={`digit${firstSignificant === -1 || j < firstSignificant ? ' lead' : ''}`}>
                  {d.trim()}
                </td>
              ))}
              <td className="gap" />
              <td className="grs">{row.g ?? ''}</td>
              <td className="grs">{row.r ?? ''}</td>
              <td className="grs">{row.s ?? ''}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// numbered steps, all open by default, each one can be collapsed
export function StepList({ steps }: { steps: Step[] }) {
  const [open, setOpen] = useState<boolean[]>(() => steps.map(() => true));

  // open all steps again when the result changes
  useEffect(() => {
    setOpen(steps.map(() => true));
  }, [steps]);

  const allOpen = open.every(Boolean);
  return (
    <div className="section">
      <div className="section-head">
        <h2>Step by step</h2>
        <button type="button" className="link-button" onClick={() => setOpen(steps.map(() => !allOpen))}>
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>
      <ol className="steps">
        {steps.map((step, i) => (
          <li key={`${i}-${step.title}`}>
            <details
              className={`step tone-${step.tone ?? 'normal'}`}
              open={open[i] ?? true}
              onToggle={(e) => {
                const isOpen = (e.currentTarget as HTMLDetailsElement).open;
                setOpen((prev) => (prev[i] === isOpen ? prev : prev.map((v, j) => (j === i ? isOpen : v))));
              }}
            >
              <summary>{step.title}</summary>
              <div className="step-body">
                <ul className="step-lines">
                  {step.lines.map((line, j) => (
                    <li key={j}>{line}</li>
                  ))}
                </ul>
                {step.register && step.register.length > 0 && (
                  <div className="table-scroll">
                    <RegisterTable rows={step.register} />
                  </div>
                )}
              </div>
            </details>
          </li>
        ))}
      </ol>
    </div>
  );
}
