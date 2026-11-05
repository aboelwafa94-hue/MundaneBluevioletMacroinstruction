import assert from 'node:assert/strict';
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
