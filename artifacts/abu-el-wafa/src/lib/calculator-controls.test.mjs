import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { toggleExpressionSign } from './calculator-controls.ts';
import { evaluate, formatResult } from './calc.ts';

const vars = { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 };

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

test('engineering notation uses exponents divisible by three and leaves zero stable', () => {
  assert.equal(formatResult(15000, false, true), '15 × 10^3');
  assert.equal(formatResult(1500, false, true), '1.5 × 10^3');
  assert.equal(formatResult(1.5, false, true), '1.5 × 10^0');
  assert.equal(formatResult(-15000, false, true), '-15 × 10^3');
  assert.equal(formatResult(9230769230.76923, false, true), '9.2307692308 × 10^9');
  assert.equal(formatResult(0, false, true), '0');
});

test('fraction mode keeps safe large exact ratios available for a decimal approximation', () => {
  const value = evaluate('(1.2*10^(5))/(1.3*10^(-5))', 'deg', vars);
  assert.equal(formatResult(value, true), '120000000000/13');
  assert.equal(formatResult(value, false, true), '9.2307692308 × 10^9');
});

test('ENG is directly available in both keypad modes and exits fraction mode', async () => {
  const source = await readFile(resolve(import.meta.dirname, '../components/calculator.tsx'), 'utf8');
  assert.match(source, /data-testid="calc-key-eng" aria-pressed=\{st\.engineering\}/);
  assert.match(source, /case 'eng': setSt\(\(s\) => \(\{ \.\.\.s, engineering: !s\.engineering, fraction: false, dms: false \}\)\)/);
  assert.match(source, /calculator-controls grid grid-cols-8/);
  assert.match(source, /data-testid="text-calc-result-approximation"/);
  assert.match(source, /formatResult\(result\.value, true\)/);
});
