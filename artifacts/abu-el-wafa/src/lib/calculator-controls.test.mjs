import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { MAX_ENGINEERING_EXPONENT_SHIFT, nextEngineeringExponentShift, normalizeEngineeringExponentShift, recordCalculatorHistory, toggleEngineeringFormat, toggleExpressionSign, toggleFractionDecimalFormat, transcriptCalculatorHistory } from './calculator-controls.ts';
import { evaluate, formatResult } from './calc.ts';

const vars = { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 };

test('calculation history appends every result and exposes completed entries chronologically', () => {
  const first = { expr: '2+3', value: 5 };
  const second = { expr: '4*5', value: 20 };
  const history = recordCalculatorHistory(recordCalculatorHistory([], first), second);

  assert.deepEqual(history, [second, first]);
  assert.deepEqual(transcriptCalculatorHistory(history, { expr: second.expr, value: second.value, evaluated: true }), [first]);
  assert.deepEqual(transcriptCalculatorHistory(history, { expr: first.expr, value: first.value, evaluated: true }), [second]);
  assert.deepEqual(transcriptCalculatorHistory(history, { expr: '6/2', value: null, evaluated: false }), [first, second]);
  assert.equal(recordCalculatorHistory(history, first).length, 3);
  assert.equal(Array.from({ length: 41 }).reduce((items, _, index) =>
    recordCalculatorHistory(items, { expr: `${index}`, value: index }), []).length, 40);
});

test('sign control toggles simple and compound expressions without changing precedence', () => {
  assert.equal(toggleExpressionSign(''), '-');
  assert.equal(toggleExpressionSign('5'), '-(5)');
  assert.equal(toggleExpressionSign('-(5)'), '5');
  assert.equal(toggleExpressionSign('2+3*4'), '-(2+3*4)');
  assert.equal(toggleExpressionSign('-(2+3*4)'), '2+3*4');
  assert.equal(evaluate(toggleExpressionSign('2+3*4'), 'deg', vars), -14);
  assert.equal(evaluate(toggleExpressionSign('-(2+3*4)'), 'deg', vars), 14);
});

test('S⇔D output formats remain reversible for exact and approximate fractions', () => {
  const third = evaluate('1/3', 'deg', vars);
  assert.equal(formatResult(third, true), '1/3');
  assert.equal(formatResult(third, false), '0.333333333333');
});

test('ENG starts with a normalized power and leaves zero stable', () => {
  assert.equal(formatResult(15000, false, true), '1.5 × 10^4');
  assert.equal(formatResult(1500, false, true), '1.5 × 10^3');
  assert.equal(formatResult(15, false, true), '1.5 × 10^1');
  assert.equal(formatResult(1.5, false, true), '1.5 × 10^0');
  assert.equal(formatResult(-15000, false, true), '-1.5 × 10^4');
  assert.equal(formatResult(9230769230.76923, false, true), '9.2307692308 × 10^9');
  assert.equal(formatResult(15000, false, true, 1), '0.15 × 10^5');
  assert.equal(formatResult(15000, false, true, 2), '0.015 × 10^6');
  assert.equal(formatResult(0, false, true), '0');
});

test('fraction and decimal modes format safe large ratios independently', () => {
  const value = evaluate('(1.2*10^(5))/(1.3*10^(-5))', 'deg', vars);
  assert.equal(formatResult(value, true), '120000000000/13');
  assert.equal(formatResult(value, false, true), '9.2307692308 × 10^9');
});

test('power entry without automatic parentheses evaluates positive and negative exponents', () => {
  assert.equal(evaluate('10^5', 'deg', vars), 100000);
  // Math.pow(10, -5) is not exactly representable; assert mathematical equality within float error.
  assert.ok(Math.abs(evaluate('10^-5', 'deg', vars) - 0.00001) < 1e-18);
});

test('S⇔D and ENG switch the result through fraction, decimal, and engineering formats', () => {
  assert.equal(toggleFractionDecimalFormat('fraction'), 'decimal');
  assert.equal(toggleFractionDecimalFormat('decimal'), 'fraction');
  assert.equal(toggleFractionDecimalFormat('engineering'), 'decimal');
  assert.equal(toggleEngineeringFormat('fraction'), 'engineering');
  assert.equal(toggleEngineeringFormat('decimal'), 'engineering');
  assert.equal(toggleEngineeringFormat('engineering'), 'decimal');
});

test('repeated ENG presses move the exponent by one and preserve the represented value', () => {
  assert.equal(nextEngineeringExponentShift(0), 1);
  assert.equal(nextEngineeringExponentShift(1), 2);
  assert.equal(normalizeEngineeringExponentShift(Number.NaN), 0);
  assert.equal(nextEngineeringExponentShift(MAX_ENGINEERING_EXPONENT_SHIFT), MAX_ENGINEERING_EXPONENT_SHIFT);
  assert.equal(formatResult(15, false, true, 0), '1.5 × 10^1');
  assert.equal(formatResult(15, false, true, 1), '0.15 × 10^2');
  assert.equal(formatResult(15, false, true, 2), '0.015 × 10^3');
});

test('power keys start a plain exponent without inserting visual parentheses', async () => {
  const source = await readFile(resolve(import.meta.dirname, '../components/calculator.tsx'), 'utf8');
  assert.match(source, /data-testid=\{k\.id === 'up' \? 'calc-key-fraction-up'[\s\S]*aria-pressed=\{[\s\S]*k\.id === 'eng' \? st\.engineering/);
  assert.match(source, /onClick=\{\(\) => press\(k\.id, k\)\}/);
  assert.match(source, /'10x': '10\^'/);
  assert.match(source, /ex: 'e\^'/);
  assert.match(source, /pow: '\^'/);
  assert.match(source, /exp: '\*10\^'/);
});
