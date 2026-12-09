import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place } from './shape-fixtures.mjs';
const OTHERS = {
  vee: [[0, 0], [0.5, 1], [1, 0]], elbow: [[0, 0], [0, 1], [1, 1]], zee: [[0, 0], [1, 0], [0, 1], [1, 1]], en: [[0, 1], [0, 0], [1, 1], [1, 0]],
  plusStroke: [[0.5, 0], [0.5, 1], [0.5, 0.5], [0, 0.5], [1, 0.5]], line: [[0, 0], [1, 0.15]],
};
const others = (w, h) => Object.entries(OTHERS).map(([name, unit]) => [name, densify(place(unit, w, h), 14)]);

test('recognizes angle brackets and chevrons < > in tall and wide forms', () => {
  for (const [unit, w, h] of [[[[1, 0], [0, 0.5], [1, 1]], 70, 150], [[[0, 0], [1, 0.5], [0, 1]], 70, 150], [[[1, 0], [0, 0.5], [1, 1]], 140, 100], [[[0, 0], [1, 0.5], [0, 1]], 140, 100]]) {
    assert.equal(kindOf(densify(place(unit, w, h), 14)), 'bracket-angle', JSON.stringify(unit));
  }
});
test('a V pointing up or down is not an angle bracket', () => {
  assert.notEqual(kindOf(densify(place([[0, 0], [0.5, 1], [1, 0]], 120, 110), 14)), 'bracket-angle');
  assert.notEqual(kindOf(densify(place([[0, 1], [0.5, 0], [1, 1]], 120, 110), 14)), 'bracket-angle');
});

test('bracket-angle: not produced by everyday shapes', () => {
  assertNoFalsePositive(assert, 'bracket-angle');
  for (const [name, pts] of others(130, 120)) assert.notEqual(kindOf(pts), 'bracket-angle', name);
});
