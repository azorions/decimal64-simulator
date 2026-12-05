import { useMemo, useState } from 'react';
import { roundingDemo, type DigitsMode, type RoundingDemoResult } from '../core/roundingDemo';
import { roundingExamples } from '../examples/catalog';
import { ExampleSelect, Segmented, TextField } from './controls';

const first = roundingExamples[0];

const METHOD_NOTE: Record<string, string> = {
  chop: 'toward zero',
  up: 'toward +∞',
  down: 'toward −∞',
  nearestEven: 'ties to even',
};

// draw "3.14|159" as kept digits, a cut mark, and struck-through discarded digits
function SplitNumber({ text }: { text: string }) {
  const [kept, dropped] = text.split('|');
  return (
    <p className="split">
      <span className="kept">{kept}</span>
      {dropped !== undefined && (
        <>
          <span className="cut" aria-hidden="true" />
          <span className="visually-hidden"> discarded: </span>
          <span className="dropped">{dropped}</span>
        </>
      )}
    </p>
  );
}

// feature 2: rounding methods
export function RoundingPanel() {
  const [radix, setRadix] = useState<2 | 10>(first.radix);
  const [input, setInput] = useState(first.input);
  const [digits, setDigits] = useState(String(first.digits));
  const [digitsMode, setDigitsMode] = useState<DigitsMode>(first.digitsMode);
  const [exampleId, setExampleId] = useState(first.id);

  const digitsValue = /^\d+$/.test(digits.trim()) ? Number(digits.trim()) : NaN;
  const result = useMemo(
    () => (input.trim() === '' ? null : roundingDemo(input, radix, digitsValue, digitsMode)),
    [input, radix, digitsValue, digitsMode],
  );
  const error = result && !result.ok ? result.error : undefined;
  const digitsError = error && /number of digits/i.test(error) ? error : undefined;
  const inputError = error && !digitsError ? error : undefined;

  // fill in the inputs from a test case
  function load(id: string) {
    const ex = roundingExamples.find((e) => e.id === id)!;
    setRadix(ex.radix);
    setInput(ex.input);
    setDigits(String(ex.digits));
    setDigitsMode(ex.digitsMode);
    setExampleId(id);
  }
  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setExampleId('');
  };

  const unit = radix === 10 ? 'digits' : 'bits';
  return (
    <div className="workspace">
      <aside className="inputs" aria-label="Rounding inputs">
        <h2>Rounding methods</h2>
        <ExampleSelect examples={roundingExamples} value={exampleId} onLoad={load} />
        <Segmented
          label="Number system"
          value={String(radix) as '10' | '2'}
          options={[
            { value: '10', label: 'Decimal' },
            { value: '2', label: 'Binary' },
          ]}
          onChange={(v) => edit(setRadix)(v === '2' ? 2 : 10)}
        />
        <TextField
          label={radix === 10 ? 'Decimal number' : 'Binary number'}
          value={input}
          onChange={edit(setInput)}
          error={inputError ?? (input.trim() === '' ? 'Enter a number to round.' : undefined)}
          placeholder={radix === 10 ? '3.14159' : '-101.0110101'}
          hint={radix === 10 ? 'E-notation is allowed, e.g. 1.25E-3' : 'Only 0, 1, one point and a sign'}
        />
        <TextField
          label={`Number of ${unit}`}
          value={digits}
          onChange={edit(setDigits)}
          error={digitsError}
          inputMode="numeric"
        />
        <Segmented
          label="Round to"
          value={digitsMode}
          options={[
            { value: 'significant', label: `Significant ${unit}` },
            { value: 'fraction', label: 'After the point' },
          ]}
          onChange={edit(setDigitsMode)}
        />
      </aside>

      <section className="output" aria-label="Rounding result">
        {result && result.ok ? <RoundingView result={result.value} radix={radix} /> : <div className="empty">Enter a number to compare the four methods.</div>}
      </section>
    </div>
  );
}

// output column: the input with the cut, then the four methods side by side
function RoundingView({ result, radix }: { result: RoundingDemoResult; radix: 2 | 10 }) {
  return (
    <>
      <div className="section">
        <h2>Input</h2>
        <SplitNumber text={result.splitText} />
        <p className="lede">
          {result.summary}
          {radix === 2 && result.inputDecimalValue !== undefined && <> The input equals {result.inputDecimalValue} in decimal.</>}
        </p>
      </div>
      <div className="section">
        <h2>All four methods</h2>
        <div className="table-scroll">
        <table className="methods">
          <thead>
            <tr>
              <th>Method</th>
              <th>Result</th>
              <th>Discarded</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => (
              <tr key={row.mode}>
                <td className="method-name">
                  {row.label.replace(/ \(.*\)$/, '').replace(', ties to even', '')}
                  <small>{METHOD_NOTE[row.mode]}</small>
                </td>
                <td className="result">
                  <span>{row.resultText}</span>
                  {row.increment && <span className="tag up">+1</span>}
                  {row.carry && <span className="tag carry">carry</span>}
                  {radix === 2 && row.decimalValue !== undefined && <small>= {row.decimalValue} decimal</small>}
                  {radix === 10 && row.scientificText && row.scientificText !== row.resultText && <small>= {row.scientificText}</small>}
                </td>
                <td className="discarded">{row.discardedText || 'none'}</td>
                <td className="reason">{row.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </>
  );
}
