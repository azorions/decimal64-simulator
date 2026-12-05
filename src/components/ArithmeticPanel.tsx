import { useMemo, useState } from 'react';
import { calculate, type ArithmeticResult, type OperandFormat, type Operation } from '../core/arithmetic';
import { convertDecimal } from '../core/convert';
import { decodeDecimal64 } from '../core/decode';
import { formatCoefficientPower, toPlainString, toScientificString } from '../core/format';
import { parseHex64 } from '../core/parse';
import type { RoundingMode } from '../core/types';
import { arithmeticExamples } from '../examples/catalog';
import { BitWord } from './BitWord';
import { ExampleSelect, RoundingModeSelect, Segmented, TextField } from './controls';
import { EncodingReadout } from './EncodingReadout';
import { FlagList } from './FlagList';
import { StepList } from './StepList';

const first = arithmeticExamples[0];

// when the decimal/hex toggle changes, convert the text in the box to the other format
function convertOperandText(text: string, from: OperandFormat, to: OperandFormat, mode: RoundingMode): string {
  if (from === to || text.trim() === '') return text;
  if (to === 'hex') {
    const r = convertDecimal(text, mode);
    return r.ok ? r.value.encoding.hex : text;
  }
  const bits = parseHex64(text);
  return bits.ok ? toScientificString(decodeDecimal64(bits.value).value) : text;
}

// one operand (format toggle + text box)
function OperandBox(props: {
  name: 'A' | 'B';
  text: string;
  format: OperandFormat;
  error?: string;
  onText: (t: string) => void;
  onFormat: (f: OperandFormat) => void;
}) {
  return (
    <div className="operand">
      <div className="operand-head">
        <strong>{props.name}</strong>
        <Segmented
          label={`Operand ${props.name} format`}
          hideLabel
          value={props.format}
          options={[
            { value: 'decimal', label: 'Decimal' },
            { value: 'hex', label: 'Hex' },
          ]}
          onChange={props.onFormat}
        />
      </div>
      <TextField
        label={props.format === 'hex' ? `Operand ${props.name}, 16 hex digits` : `Operand ${props.name}, decimal`}
        value={props.text}
        onChange={props.onText}
        error={props.error}
        placeholder={props.format === 'hex' ? '22300000000003D0' : '7.50'}
      />
    </div>
  );
}

// feature 3: subtraction and division with guard, round and sticky digits
export function ArithmeticPanel() {
  const [aText, setAText] = useState(first.a.text);
  const [aFormat, setAFormat] = useState<OperandFormat>(first.a.format);
  const [bText, setBText] = useState(first.b.text);
  const [bFormat, setBFormat] = useState<OperandFormat>(first.b.format);
  const [op, setOp] = useState<Operation>(first.op);
  const [mode, setMode] = useState<RoundingMode>(first.mode);
  const [exampleId, setExampleId] = useState(first.id);

  const result = useMemo(() => {
    if (aText.trim() === '' || bText.trim() === '') return null;
    return calculate(op, { text: aText, format: aFormat }, { text: bText, format: bFormat }, mode);
  }, [aText, aFormat, bText, bFormat, op, mode]);
  const error = result && !result.ok ? result.error : undefined;
  const aError = error?.startsWith('Operand A: ') ? error.slice(11) : aText.trim() === '' ? 'Enter operand A.' : undefined;
  const bError = error?.startsWith('Operand B: ') ? error.slice(11) : bText.trim() === '' ? 'Enter operand B.' : undefined;

  // fill in the inputs from a test case
  function load(id: string) {
    const ex = arithmeticExamples.find((e) => e.id === id)!;
    setAText(ex.a.text);
    setAFormat(ex.a.format);
    setBText(ex.b.text);
    setBFormat(ex.b.format);
    setOp(ex.op);
    setMode(ex.mode);
    setExampleId(id);
  }
  // editing an input unselects the example
  const touched = () => setExampleId('');

  return (
    <div className="workspace">
      <aside className="inputs" aria-label="Arithmetic inputs">
        <h2>Subtraction and division</h2>
        <ExampleSelect examples={arithmeticExamples} value={exampleId} onLoad={load} />
        <OperandBox
          name="A"
          text={aText}
          format={aFormat}
          error={aError}
          onText={(t) => (setAText(t), touched())}
          onFormat={(f) => (setAText(convertOperandText(aText, aFormat, f, mode)), setAFormat(f), touched())}
        />
        <Segmented
          label="Operation"
          value={op}
          options={[
            { value: 'subtract', label: 'A − B' },
            { value: 'divide', label: 'A ÷ B' },
          ]}
          onChange={(v) => (setOp(v), touched())}
        />
        <OperandBox
          name="B"
          text={bText}
          format={bFormat}
          error={bError}
          onText={(t) => (setBText(t), touched())}
          onFormat={(f) => (setBText(convertOperandText(bText, bFormat, f, mode)), setBFormat(f), touched())}
        />
        <RoundingModeSelect label="Rounding mode" value={mode} onChange={(m) => (setMode(m), touched())} />
      </aside>

      <section className="output" aria-label="Arithmetic result">
        {result && result.ok ? <ResultView result={result.value} /> : <div className="empty">Enter both operands to see the result.</div>}
      </section>
    </div>
  );
}

// output column for a computed result
function ResultView({ result }: { result: ArithmeticResult }) {
  const { a, b, value, encoding, flags, steps, operation } = result;
  const finite = value.kind === 'finite';
  const plain = toPlainString(value);
  return (
    <>
      <div className="section">
        <div className="section-head">
          <h2>Result</h2>
          <FlagList flags={flags} />
        </div>
        <p className="headline">
          {toScientificString(a)}
          <span className="op">{operation === 'subtract' ? '−' : '÷'}</span>
          {toScientificString(b)}
          <span className="eq">=</span>
          <span>{toScientificString(value)}</span>
        </p>
        <BitWord
          bits={encoding.bits}
          captions={{
            sign: value.sign ? '−' : '+',
            combination: finite ? `MSD ${encoding.msd}` : value.kind === 'inf' ? '∞' : 'NaN',
            exponent: finite ? `${encoding.biasedExponent} biased` : undefined,
            declets: encoding.decletInfo.map((d) => d.digits),
          }}
        />
        <dl className="readout">
          <dt>Scientific</dt>
          <dd className="span2">{toScientificString(value)}</dd>
          <dt>Plain</dt>
          <dd className="span2">{plain.length > 90 ? `${plain.slice(0, 87)}…` : plain}</dd>
          {finite && (
            <>
              <dt>Coefficient × 10^q</dt>
              <dd className="span2">{formatCoefficientPower(value)}</dd>
            </>
          )}
        </dl>
        <EncodingReadout encoding={encoding} />
      </div>
      <StepList steps={steps} />
    </>
  );
}
