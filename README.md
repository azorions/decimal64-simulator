# Machine 5: Decimal64 Floating-Point Machine

IEEE 754 decimal64 (DPD) simulator.

- Decimal to decimal64 conversion (binary and hex)
- Rounding: chopping, round up, round down, round to nearest ties to even
- Subtraction and division using GRS, step by step

Live: https://azorions.github.io/decimal64-simulator/

Video: https://youtu.be/Ni9RdUPsLvQ

![Converter tab](screenshots/overview.png)

## Analysis

### Format

| Bits | Field |
| --- | --- |
| 63 | Sign |
| 62–58 | Combination (5 bits) |
| 57–50 | Exponent continuation (8 bits) |
| 49–0 | Coefficient continuation, 5 declets (50 bits) |

Bias = 398, q = −398 to 369. Max = 9.999999999999999E+384, min positive = 1E-398.

### Combination field

| MSD | Bits |
| --- | --- |
| 0–7 | `ee ddd` |
| 8–9 | `11 ee d` |
| Infinity | `11110` |
| NaN | `11111` |

### DPD (3 digits → 10 bits)

Digits `abcd efgh ijkm`, declet `pqr stu v wxy`:

| a e i | p q r | s t u | v | w x y |
| --- | --- | --- | --- | --- |
| 000 | b c d | f g h | 0 | j k m |
| 001 | b c d | f g h | 1 | 0 0 m |
| 010 | b c d | j k h | 1 | 0 1 m |
| 100 | j k d | f g h | 1 | 1 0 m |
| 110 | j k d | 0 0 h | 1 | 1 1 m |
| 101 | f g d | 0 1 h | 1 | 1 1 m |
| 011 | b c d | 1 0 h | 1 | 1 1 m |
| 111 | 0 0 d | 1 1 h | 1 | 1 1 m |

### Example: −7.50

```
C = 750, q = −2, biased exponent = 396 = 01 10001100, MSD = 0
1 | 01000 | 10001100 | 0000000000 0000000000 0000000000 0000000000 1111010000
A2300000000003D0
```

### Rounding

| Method | Adds 1 when |
| --- | --- |
| Chopping | never |
| Round up (+∞) | positive and something was dropped |
| Round down (−∞) | negative and something was dropped |
| Nearest, ties to even | dropped part > half, or = half and last digit is odd |

### GRS

Register = 16 digits + G (guard) + R (round) + S (sticky, 1 if any digit after R is not 0).

- Subtraction: align exponents → subtract → normalize → round with GRS → encode
- Division: long division to 19 digits (16 + G + R + 1 extra), S = 1 if the extra digit or remainder is not 0

### Special cases

| Case | Result | Flag |
| --- | --- | --- |
| sNaN operand | NaN | invalid |
| NaN operand | NaN | none |
| ∞ − ∞, 0 ÷ 0, ∞ ÷ ∞ | NaN | invalid |
| x ÷ 0 | ±∞ | division by zero |
| x ÷ ∞ | ±0 | clamped |
| Overflow | ±∞ or largest finite (depends on rounding) | overflow |
| Underflow | gradual, 0 if all digits are lost | underflow |

## Test cases

Screenshots of all 82 test cases are in [`screenshots/`](screenshots/) (C01–C29 converter, R01–R22 rounding, A01–A31 subtraction/division). Same IDs as the "Load example" dropdown in the app.

## Run locally

Node 20.19+

```bash
npm ci
npm run dev
```
