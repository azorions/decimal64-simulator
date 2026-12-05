// form controls used by all three tabs
import { useId, type ReactNode } from 'react';
import { ROUNDING_MODES, type RoundingMode } from '../core/types';

// a labelled text input with an optional inline error and hint
export function TextField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  placeholder?: string;
  inputMode?: 'text' | 'decimal' | 'numeric';
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  return (
    <div className="field">
      <label htmlFor={id}>{props.label}</label>
      <input
        id={id}
        value={props.value}
        placeholder={props.placeholder}
        spellCheck={false}
        autoComplete="off"
        inputMode={props.inputMode}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={[props.error ? errorId : '', props.hint ? hintId : ''].filter(Boolean).join(' ') || undefined}
        onChange={(e) => props.onChange(e.target.value)}
      />
      {props.error && (
        <p className="field-error" id={errorId} role="alert">
          {props.error}
        </p>
      )}
      {props.hint && (
        <p className="field-hint" id={hintId}>
          {props.hint}
        </p>
      )}
    </div>
  );
}

// a two-or-more option toggle built from radio buttons (keyboard friendly)
export function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  hideLabel?: boolean;
}) {
  const name = useId();
  return (
    <div className="field" role="radiogroup" aria-label={props.label}>
      {!props.hideLabel && <span className="field-label">{props.label}</span>}
      <div className="segmented">
        {props.options.map((o) => (
          <label key={o.value}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={props.value === o.value}
              onChange={() => props.onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

// rounding-method picker listing the four methods in a fixed order
export function RoundingModeSelect(props: {
  label: string;
  value: RoundingMode;
  onChange: (mode: RoundingMode) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{props.label}</label>
      <select
        id={id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value as RoundingMode)}
      >
        {ROUNDING_MODES.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const CATEGORY_LABEL = { normal: 'Normal cases', special: 'Special values', edge: 'Edge cases' } as const;

// "Load example" dropdown, fills in the inputs for a test case (same ids as the screenshots)
export function ExampleSelect(props: {
  examples: { id: string; title: string; category: keyof typeof CATEGORY_LABEL }[];
  value: string;
  onLoad: (id: string) => void;
}) {
  const id = useId();
  const groups = (Object.keys(CATEGORY_LABEL) as (keyof typeof CATEGORY_LABEL)[]).map((cat) => ({
    cat,
    items: props.examples.filter((e) => e.category === cat),
  }));
  return (
    <div className="field">
      <label htmlFor={id}>Load example</label>
      <select id={id} value={props.value} onChange={(e) => e.target.value && props.onLoad(e.target.value)}>
        <option value="">Custom input</option>
        {groups.map(
          (g) =>
            g.items.length > 0 && (
              <optgroup key={g.cat} label={CATEGORY_LABEL[g.cat]}>
                {g.items.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.id} {e.title}
                  </option>
                ))}
              </optgroup>
            ),
        )}
      </select>
    </div>
  );
}
