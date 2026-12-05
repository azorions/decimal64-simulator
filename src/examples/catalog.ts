// test cases for the "Load example" dropdowns (same ids as the screenshot file names)
import type { OperandInput, Operation } from '../core/arithmetic';
import type { DigitsMode } from '../core/roundingDemo';
import type { RoundingMode } from '../core/types';

// how the dropdown groups a case: everyday input, special value, or limit
export type Category = 'normal' | 'special' | 'edge';

// fields every example has
interface ExampleBase {
  id: string;
  title: string;
  category: Category;
}

// converter tab: a decimal number, an optional extra exponent, a rounding method
export interface ConverterExample extends ExampleBase {
  input: string;
  exponent?: string;
  mode: RoundingMode;
}

// rounding tab: a decimal or binary number and how many digits to keep
export interface RoundingExample extends ExampleBase {
  radix: 2 | 10;
  input: string;
  digits: number;
  digitsMode: DigitsMode;
}

// arithmetic tab: two operands (decimal or hex), the operation, a rounding method
export interface ArithmeticExample extends ExampleBase {
  op: Operation;
  a: OperandInput;
  b: OperandInput;
  mode: RoundingMode;
}

// an operand typed as a decimal number
const dec = (text: string): OperandInput => ({ text, format: 'decimal' });
// an operand typed as its 16-hex-digit decimal64 encoding
const hex = (text: string): OperandInput => ({ text, format: 'hex' });

export const converterExamples: ConverterExample[] = [
  { id: 'C01', title: 'Positive number', category: 'normal', input: '123.45', mode: 'nearestEven' },
  { id: 'C02', title: 'Negative number', category: 'normal', input: '-7.50', mode: 'nearestEven' },
  { id: 'C03', title: 'Negative fraction', category: 'normal', input: '-0.0001', mode: 'nearestEven' },
  { id: 'C04', title: 'Large number', category: 'normal', input: '6.02214076E+23', mode: 'nearestEven' },
  { id: 'C05', title: 'Tiny number (subnormal, exact)', category: 'edge', input: '1.234E-390', mode: 'nearestEven' },
  { id: 'C06', title: 'More than 16 digits (rounded)', category: 'edge', input: '3.14159265358979323846', mode: 'nearestEven' },
  { id: 'C07', title: 'Exactly 16 digits', category: 'edge', input: '1234567890123456', mode: 'nearestEven' },
  { id: 'C08', title: 'MSD 8 (11xxx combination)', category: 'edge', input: '8.000000000000001', mode: 'nearestEven' },
  { id: 'C09', title: 'MSD 9 (11xxx combination)', category: 'edge', input: '9876543210987654', mode: 'nearestEven' },
  { id: 'C10', title: 'Positive zero', category: 'special', input: '0', mode: 'nearestEven' },
  { id: 'C11', title: 'Negative zero', category: 'special', input: '-0', mode: 'nearestEven' },
  { id: 'C12', title: 'Largest finite number', category: 'edge', input: '9.999999999999999E+384', mode: 'nearestEven' },
  { id: 'C13', title: 'Smallest positive number', category: 'edge', input: '1E-398', mode: 'nearestEven' },
  { id: 'C14', title: 'Overflow to infinity', category: 'edge', input: '1E+385', mode: 'nearestEven' },
  { id: 'C15', title: 'Gradual underflow (rounded)', category: 'edge', input: '1.234567E-395', mode: 'nearestEven' },
  { id: 'C16', title: 'Underflow to zero', category: 'edge', input: '1E-400', mode: 'nearestEven' },
  { id: 'C17', title: 'Clamping (exponent above 369)', category: 'edge', input: '1E+384', mode: 'nearestEven' },
  { id: 'C18', title: 'Quiet NaN', category: 'special', input: 'NaN', mode: 'nearestEven' },
  { id: 'C19', title: 'Signaling NaN', category: 'special', input: 'sNaN', mode: 'nearestEven' },
  { id: 'C20', title: 'Positive infinity', category: 'special', input: 'Infinity', mode: 'nearestEven' },
  { id: 'C21', title: 'Negative infinity', category: 'special', input: '-Infinity', mode: 'nearestEven' },
  { id: 'C22', title: 'Scientific notation input', category: 'normal', input: '1.5E+10', mode: 'nearestEven' },
  { id: 'C23', title: 'Separate × 10^exp field', category: 'normal', input: '123.45', exponent: '3', mode: 'nearestEven' },
  { id: 'C24', title: 'Trailing zero is kept (65.0)', category: 'edge', input: '65.0', mode: 'nearestEven' },
  { id: 'C25', title: '17 digits, exact tie (ties to even)', category: 'edge', input: '1.0000000000000005', mode: 'nearestEven' },
  { id: 'C26', title: '17 digits, exact tie (round up)', category: 'edge', input: '1.0000000000000005', mode: 'up' },
  { id: 'C27', title: 'Overflow under chopping (largest finite)', category: 'edge', input: '1E+385', mode: 'chop' },
  { id: 'C28', title: 'Rounding carry overflows', category: 'edge', input: '9.9999999999999995E+384', mode: 'nearestEven' },
  { id: 'C29', title: 'Smallest normal number', category: 'edge', input: '1E-383', mode: 'nearestEven' },
];

export const roundingExamples: RoundingExample[] = [
  { id: 'R01', title: 'Decimal, positive', category: 'normal', radix: 10, input: '3.14159', digits: 3, digitsMode: 'significant' },
  { id: 'R02', title: 'Decimal, negative', category: 'normal', radix: 10, input: '-3.14159', digits: 3, digitsMode: 'significant' },
  { id: 'R03', title: 'Decimal tie, 2.5 → 2', category: 'edge', radix: 10, input: '2.5', digits: 1, digitsMode: 'significant' },
  { id: 'R04', title: 'Decimal tie, 3.5 → 4', category: 'edge', radix: 10, input: '3.5', digits: 1, digitsMode: 'significant' },
  { id: 'R05', title: 'Decimal negative tie, −2.5', category: 'edge', radix: 10, input: '-2.5', digits: 1, digitsMode: 'significant' },
  { id: 'R06', title: 'Ripple carry, 9.99 → 10.0', category: 'edge', radix: 10, input: '9.99', digits: 1, digitsMode: 'fraction' },
  { id: 'R07', title: 'Ripple carry, significant digits', category: 'edge', radix: 10, input: '9.99', digits: 2, digitsMode: 'significant' },
  { id: 'R08', title: 'Decimal, already fits', category: 'edge', radix: 10, input: '1.25', digits: 3, digitsMode: 'significant' },
  { id: 'R09', title: 'Decimal zero', category: 'special', radix: 10, input: '0', digits: 3, digitsMode: 'significant' },
  { id: 'R10', title: 'Digits after the point', category: 'normal', radix: 10, input: '2.71828', digits: 2, digitsMode: 'fraction' },
  { id: 'R11', title: 'Negative rounds to −0.0', category: 'edge', radix: 10, input: '-0.0042', digits: 1, digitsMode: 'fraction' },
  { id: 'R12', title: 'Not a tie: 2.5000001', category: 'edge', radix: 10, input: '2.5000001', digits: 1, digitsMode: 'significant' },
  { id: 'R13', title: 'Binary, positive', category: 'normal', radix: 2, input: '101.0110101', digits: 4, digitsMode: 'significant' },
  { id: 'R14', title: 'Binary, negative', category: 'normal', radix: 2, input: '-101.0110101', digits: 4, digitsMode: 'significant' },
  { id: 'R15', title: 'Binary tie, 10.1 → 10', category: 'edge', radix: 2, input: '10.1', digits: 2, digitsMode: 'significant' },
  { id: 'R16', title: 'Binary tie, 11.1 → 100', category: 'edge', radix: 2, input: '11.1', digits: 2, digitsMode: 'significant' },
  { id: 'R17', title: 'Binary negative tie, −10.1', category: 'edge', radix: 2, input: '-10.1', digits: 2, digitsMode: 'significant' },
  { id: 'R18', title: 'Binary ripple carry, 11.11', category: 'edge', radix: 2, input: '11.11', digits: 2, digitsMode: 'significant' },
  { id: 'R19', title: 'Binary, already fits', category: 'edge', radix: 2, input: '1.01', digits: 3, digitsMode: 'significant' },
  { id: 'R20', title: 'Binary zero', category: 'special', radix: 2, input: '0', digits: 3, digitsMode: 'significant' },
  { id: 'R21', title: 'Binary, bits after the point', category: 'normal', radix: 2, input: '0.10110', digits: 2, digitsMode: 'fraction' },
  { id: 'R22', title: 'Binary carry after the point, 1.111', category: 'edge', radix: 2, input: '1.111', digits: 2, digitsMode: 'fraction' },
];

export const arithmeticExamples: ArithmeticExample[] = [
  { id: 'A01', title: 'Exact subtraction', category: 'normal', op: 'subtract', a: dec('10.75'), b: dec('3.5'), mode: 'nearestEven' },
  { id: 'A02', title: 'Alignment shifts left, nothing lost', category: 'normal', op: 'subtract', a: dec('1.5'), b: dec('0.25'), mode: 'nearestEven' },
  { id: 'A03', title: 'Result needs GRS rounding', category: 'normal', op: 'subtract', a: dec('1234567890123456'), b: dec('0.0789'), mode: 'nearestEven' },
  { id: 'A04', title: 'Sticky digit decides (below half)', category: 'edge', op: 'subtract', a: dec('1234567890123456'), b: dec('0.5000001'), mode: 'nearestEven' },
  { id: 'A05', title: 'Sticky digit decides (above half)', category: 'edge', op: 'subtract', a: dec('1234567890123456'), b: dec('-0.5000001'), mode: 'nearestEven' },
  { id: 'A06', title: 'Cancellation, normalize left', category: 'edge', op: 'subtract', a: dec('1.000000000000000'), b: dec('0.9999999999999999'), mode: 'nearestEven' },
  { id: 'A07', title: 'Carry out, normalize right', category: 'edge', op: 'subtract', a: dec('9999999999999999'), b: dec('-1'), mode: 'nearestEven' },
  { id: 'A08', title: 'Hex operands', category: 'normal', op: 'subtract', a: hex('2238000000000001'), b: hex('22300000000003D0'), mode: 'nearestEven' },
  { id: 'A09', title: 'Mixed formats (decimal − hex)', category: 'normal', op: 'subtract', a: dec('7.50'), b: hex('2238000000000002'), mode: 'nearestEven' },
  { id: 'A10', title: 'x − x = +0', category: 'special', op: 'subtract', a: dec('7.5'), b: dec('7.5'), mode: 'nearestEven' },
  { id: 'A11', title: 'x − x = −0 when rounding down', category: 'special', op: 'subtract', a: dec('7.5'), b: dec('7.5'), mode: 'down' },
  { id: 'A12', title: '∞ − ∞ is invalid', category: 'special', op: 'subtract', a: dec('Infinity'), b: dec('Infinity'), mode: 'nearestEven' },
  { id: 'A13', title: '∞ − finite = ∞', category: 'special', op: 'subtract', a: dec('Infinity'), b: dec('5'), mode: 'nearestEven' },
  { id: 'A14', title: 'Quiet NaN operand', category: 'special', op: 'subtract', a: dec('NaN'), b: dec('1'), mode: 'nearestEven' },
  { id: 'A15', title: 'Signaling NaN operand (invalid)', category: 'special', op: 'subtract', a: dec('1'), b: hex('7E00000000000000'), mode: 'nearestEven' },
  { id: 'A16', title: 'Overflow to infinity', category: 'edge', op: 'subtract', a: dec('9.999999999999999E+384'), b: dec('-9.999999999999999E+384'), mode: 'nearestEven' },
  { id: 'A17', title: 'Overflow under chopping (largest finite)', category: 'edge', op: 'subtract', a: dec('9.999999999999999E+384'), b: dec('-9.999999999999999E+384'), mode: 'chop' },
  { id: 'A18', title: 'Exact division', category: 'normal', op: 'divide', a: dec('7.5'), b: dec('2.5'), mode: 'nearestEven' },
  { id: 'A19', title: 'Inexact division, 1 ÷ 3', category: 'normal', op: 'divide', a: dec('1'), b: dec('3'), mode: 'nearestEven' },
  { id: 'A20', title: 'Inexact division rounds up, 2 ÷ 3', category: 'normal', op: 'divide', a: dec('2'), b: dec('3'), mode: 'nearestEven' },
  { id: 'A21', title: 'Sticky from the remainder decides', category: 'edge', op: 'divide', a: dec('1'), b: dec('7484'), mode: 'nearestEven' },
  { id: 'A22', title: 'x ÷ 0 = ∞ (division by zero)', category: 'special', op: 'divide', a: dec('5'), b: dec('0'), mode: 'nearestEven' },
  { id: 'A23', title: '0 ÷ 0 is invalid', category: 'special', op: 'divide', a: dec('0'), b: dec('0'), mode: 'nearestEven' },
  { id: 'A24', title: '∞ ÷ ∞ is invalid', category: 'special', op: 'divide', a: dec('Infinity'), b: dec('-Infinity'), mode: 'nearestEven' },
  { id: 'A25', title: 'finite ÷ ∞ = 0', category: 'special', op: 'divide', a: dec('42'), b: dec('Infinity'), mode: 'nearestEven' },
  { id: 'A26', title: '∞ ÷ finite = ∞', category: 'special', op: 'divide', a: dec('-Infinity'), b: dec('3'), mode: 'nearestEven' },
  { id: 'A27', title: '−0 ÷ 5 = −0', category: 'special', op: 'divide', a: dec('-0'), b: dec('5'), mode: 'nearestEven' },
  { id: 'A28', title: 'Division overflow', category: 'edge', op: 'divide', a: dec('9E+384'), b: dec('0.1'), mode: 'nearestEven' },
  { id: 'A29', title: 'Division underflow (gradual)', category: 'edge', op: 'divide', a: dec('1E-390'), b: dec('3'), mode: 'nearestEven' },
  { id: 'A30', title: 'Hex operands', category: 'normal', op: 'divide', a: hex('22300000000003D0'), b: hex('2238000000000002'), mode: 'nearestEven' },
  { id: 'A31', title: 'Exact result keeps the ideal exponent', category: 'normal', op: 'divide', a: dec('100'), b: dec('1E+2'), mode: 'nearestEven' },
];
