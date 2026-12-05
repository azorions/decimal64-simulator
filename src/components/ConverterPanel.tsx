import { useMemo, useState } from 'react';
import { convertDecimal } from '../core/convert';
import { biasedExponentBits } from '../core/encode';
import { formatCoefficientPower, toPlainString, toScientificString } from '../core/format';
import { toBits } from '../core/bigint';
import type { RoundingMode } from '../core/types';
import { converterExamples } from '../examples/catalog';
import { BitWord } from './BitWord';
import { ExampleSelect, RoundingModeSelect, TextField } from './controls';
import { EncodingReadout } from './EncodingReadout';
import { FlagList } from './FlagList';
import { StepList } from './StepList';

const first = converterExamples[0];

// text for the "Kind" field
function kindText(kind: string, sign: number): string {
  if (kind === 'inf') return `${sign ? 'Negative' : 'Positive'} infinity`;
  if (kind === 'qnan') return 'Quiet NaN';
  if (kind === 'snan') return 'Signaling NaN';
  return 'Finite number';
}

// very long plain decimals (like 1E+384) get shortened, the full text is in the tooltip
function shortPlain(plain: string): string {
  if (plain.length <= 30) return plain;
  const digits = plain.replace(/[^0-9]/g, '').length;
  return `${plain.slice(0, 22)}… (${digits} digits)`;
}

// feature 1: decimal to decimal64 converter
export function ConverterPanel() {
  const [input, setInput] = useState(first.input);
  const [exponent, setExponent] = useState(first.exponent ?? '');
  const [mode, setMode] = useState<RoundingMode>(first.mode);
  const [exampleId, setExampleId] = useState(first.id);

  const result = useMemo(() => (input.trim() === '' ? null : convertDecimal(input, mode, exponent)), [input, mode, exponent]);
  const error = result && !result.ok ? result.error : undefined;
  const exponentError = error && /exponent field/i.test(error) ? error : undefined;
  const inputError = error && !exponentError ? error : undefined;

  // fill in the inputs from a test case
  function load(id: string) {
    const ex = converterExamples.find((e) => e.id === id)!;
    setInput(ex.input);
    setExponent(ex.exponent ?? '');
    setMode(ex.mode);
    setExampleId(id);
  }

  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setExampleId('');
  };

  return (
    <div className="workspace">
      <aside className="inputs" aria-label="Converter inputs">
        <h2>Decimal → decimal64</h2>
        <ExampleSelect examples={converterExamples} value={exampleId} onLoad={load} />
        <TextField
          label="Decimal number"
          value={input}
          onChange={edit(setInput)}
          error={inputError ?? (input.trim() === '' ? 'Enter a number to convert.' : undefined)}
          placeholder="123.45"
          hint="Examples: 123.45, -0.0001, 1.5E+10, NaN, sNaN, Infinity"
        />
        <div className="row">
          <span className="times">× 10^</span>
          <TextField
            label="Extra exponent (optional)"
            value={exponent}
            onChange={edit(setExponent)}
            error={exponentError}
            placeholder="0"
            inputMode="numeric"
          />
        </div>
        <RoundingModeSelect
          label="Rounding mode (if more than 16 digits)"
          value={mode}
          onChange={edit(setMode)}
        />
      </aside>

      <section className="output" aria-label="Conversion result">
        {result && result.ok ? (
          <ConversionView result={result.value} />
        ) : (
          <div className="empty">Enter a number to see the encoding.</div>
        )}
      </section>
    </div>
  );
}

// the output column for a successful conversion
function ConversionView({ result }: { result: Extract<ReturnType<typeof convertDecimal>, { ok: true }>['value'] }) {
  const { value, encoding, flags, steps } = result;
  const finite = value.kind === 'finite';
  const exp = finite ? biasedExponentBits(encoding.biasedExponent!) : null;
  const captions = {
    sign: value.sign ? '−' : '+',
    combination: finite ? `MSD ${encoding.msd}` : value.kind === 'inf' ? '∞' : 'NaN',
    exponent: finite ? `${encoding.biasedExponent} biased` : value.kind === 'snan' ? 'signaling' : undefined,
    declets: encoding.decletInfo.map((d) => d.digits),
  };

  return (
    <>
      <div className="section">
        <div className="section-head">
          <h2>decimal64 encoding</h2>
          <FlagList flags={flags} />
        </div>
        <p className="headline">
          {toScientificString(value)}
          {finite && (
            <>
              <span className="eq">=</span>
              {formatCoefficientPower(value)}
            </>
          )}
        </p>
        <BitWord bits={encoding.bits} captions={captions} />
        <EncodingReadout encoding={encoding} />
      </div>

      <div className="section">
        <h2>Fields</h2>
        <dl className="facts">
          <div className="fact">
            <dt>Kind</dt>
            <dd>{kindText(value.kind, value.sign)}</dd>
          </div>
          <div className="fact">
            <dt>Sign bit</dt>
            <dd>
              {encoding.sign} ({encoding.sign ? 'negative' : 'positive'})
            </dd>
          </div>
          {finite && (
            <>
              <div className="fact">
                <dt>Normalized form (coefficient × 10^q)</dt>
                <dd>{formatCoefficientPower(value)}</dd>
              </div>
              <div className="fact">
                <dt>Plain decimal</dt>
                <dd title={toPlainString(value)}>{shortPlain(toPlainString(value))}</dd>
              </div>
              <div className="fact">
                <dt>Biased exponent (q + 398)</dt>
                <dd>
                  {encoding.biasedExponent} = {exp!.high} {exp!.low}
                </dd>
              </div>
              <div className="fact">
                <dt>Most significant digit</dt>
                <dd>
                  {encoding.msd} ({encoding.msd! <= 7 ? 'ab cde path' : '11 cd e path'})
                </dd>
              </div>
            </>
          )}
          <div className="fact">
            <dt>Combination field</dt>
            <dd>{toBits(encoding.combination, 5)}</dd>
          </div>
          <div className="fact">
            <dt>Exponent continuation</dt>
            <dd>{toBits(encoding.exponentContinuation, 8)}</dd>
          </div>
          {finite && (
            <div className="fact">
              <dt>16 coefficient digits</dt>
              <dd>{encoding.coefficientDigits}</dd>
            </div>
          )}
        </dl>
        <div className="table-scroll">
        <table className="declets">
          <thead>
            <tr>
              <th>Declet</th>
              <th>Digits</th>
              <th>10 bits (DPD)</th>
              <th>Encoding rule</th>
            </tr>
          </thead>
          <tbody>
            {encoding.decletInfo.map((d, k) => (
              <tr key={k}>
                <td>{k + 1}</td>
                <td className="mono">{d.digits}</td>
                <td className="mono">{toBits(d.bits, 10)}</td>
                <td className="rule">
                  aei = {d.indicator}: {d.rule}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      <StepList steps={steps} />
    </>
  );
}
