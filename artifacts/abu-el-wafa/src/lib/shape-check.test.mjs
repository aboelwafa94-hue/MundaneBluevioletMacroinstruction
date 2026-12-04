import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place } from './shape-fixtures.mjs';
const OTHERS = {
  vee: [[0, 0], [0.5, 1], [1, 0]], elbow: [[0, 0], [0, 1], [1, 1]], zee: [[0, 0], [1, 0], [0, 1], [1, 1]], en: [[0, 1], [0, 0], [1, 1], [1, 0]],
  plusStroke: [[0.5, 0], [0.5, 1], [0.5, 0.5], [0, 0.5], [1, 0.5]], line: [[0, 0], [1, 0.15]],
};
const others = (w, h) => Object.entries(OTHERS).map(([name, unit]) => [name, densify(place(unit, w, h), 14)]);

test('recognizes a check mark with different arm proportions and sizes', () => {
  for (const [unit, w, h] of [
    [[[0, 0.55], [0.3, 1], [1, 0]], 150, 110], [[[0, 0.5], [0.4, 1], [1, 0.05]], 120, 100], [[[0, 0.45], [0.25, 1], [1, 0]], 220, 170], [[[0, 0.6], [0.35, 1], [1, 0.1]], 90, 80],
  ]) {
    assert.equal(kindOf(densify(place(unit, w, h), 14)), 'check', JSON.stringify(unit));
  }
});
test('a symmetric V stays a V (polyline), not a check mark', () => {
  assert.notEqual(kindOf(densify(place([[0, 0], [0.5, 1], [1, 0]], 120, 110), 14)), 'check');
});

test('check: not produced by everyday shapes', () => {
  assertNoFalsePositive(assert, 'check');
  for (const [name, pts] of others(130, 120)) assert.notEqual(kindOf(pts), 'check', name);
});
