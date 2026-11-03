import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluate, formatResult } from './calc.ts';

const vars = { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 };

test('division evaluates normally and formats as a ratio when fraction mode is selected', () => {
  const value = evaluate('3/4', 'deg', vars);

  assert.equal(value, 0.75);
  assert.equal(formatResult(value, true), '3/4');
  assert.equal(formatResult(value, false), '0.75');
});

test('the calculator fraction-entry template remains valid math input', () => {
  assert.equal(evaluate('(3)/(4)', 'deg', vars), 0.75);
});
