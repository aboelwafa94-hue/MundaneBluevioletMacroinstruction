import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place } from './shape-fixtures.mjs';
const OTHERS = {
  vee: [[0, 0], [0.5, 1], [1, 0]], elbow: [[0, 0], [0, 1], [1, 1]], zee: [[0, 0], [1, 0], [0, 1], [1, 1]], en: [[0, 1], [0, 0], [1, 1], [1, 0]],
  plusStroke: [[0.5, 0], [0.5, 1], [0.5, 0.5], [0, 0.5], [1, 0.5]], line: [[0, 0], [1, 0.15]],
};
const others = (w, h) => Object.entries(OTHERS).map(([name, unit]) => [name, densify(place(unit, w, h), 14)]);

test('recognizes [ and ] drawn as one stroke', () => {
  for (const [unit, w, h] of [[[[1, 0], [0, 0], [0, 1], [1, 1]], 45, 170], [[[0, 0], [1, 0], [1, 1], [0, 1]], 45, 170], [[[1, 0], [0, 0], [0, 1], [1, 1]], 70, 220]]) {
    assert.equal(kindOf(densify(place(unit, w, h), 14)), 'bracket-square', JSON.stringify(unit));
  }
});

test('bracket-square: not produced by everyday shapes', () => {
  assertNoFalsePositive(assert, 'bracket-square');
  for (const [name, pts] of others(130, 120)) assert.notEqual(kindOf(pts), 'bracket-square', name);
});
