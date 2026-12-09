import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluate, formatResult } from './calc.ts';
import { fractionTemplateForInsertion } from './calculator-fraction.ts';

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

test('a fraction after multiplication stays grouped as a separate factor', () => {
  const template = fractionTemplateForInsertion('1*', 2);
  assert.deepEqual(template, { template: '(()/())', cursorOffset: 2 });
  assert.equal(evaluate('1*((2)/(3))', 'deg', vars), 2 / 3);
  assert.ok(Math.abs(evaluate('168*((5)/(9))', 'deg', vars) - (168 * 5 / 9)) < 1e-12);
});

test('a fraction at the start or after addition keeps its simple template', () => {
  assert.deepEqual(fractionTemplateForInsertion('', 0), { template: '()/()', cursorOffset: 1 });
  assert.deepEqual(fractionTemplateForInsertion('1+', 2), { template: '()/()', cursorOffset: 1 });
});
