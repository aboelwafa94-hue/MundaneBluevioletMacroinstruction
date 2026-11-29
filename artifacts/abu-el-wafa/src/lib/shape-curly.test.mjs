import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place } from './shape-fixtures.mjs';
const OTHERS = {
  vee: [[0, 0], [0.5, 1], [1, 0]], elbow: [[0, 0], [0, 1], [1, 1]], zee: [[0, 0], [1, 0], [0, 1], [1, 1]], en: [[0, 1], [0, 0], [1, 1], [1, 0]],
  plusStroke: [[0.5, 0], [0.5, 1], [0.5, 0.5], [0, 0.5], [1, 0.5]], line: [[0, 0], [1, 0.15]],
};
const others = (w, h) => Object.entries(OTHERS).map(([name, unit]) => [name, densify(place(unit, w, h), 14)]);

const CURLY = [[1, 0], [0.74, 0.02], [0.55, 0.1], [0.5, 0.22], [0.5, 0.38], [0.38, 0.46], [0.16, 0.49], [0, 0.5], [0.16, 0.51], [0.38, 0.54], [0.5, 0.62], [0.5, 0.78], [0.55, 0.9], [0.74, 0.98], [1, 1]];
test('recognizes { and } drawn as one stroke', () => {
  for (const mirror of [false, true]) {
    const unit = CURLY.map(([x, y]) => [mirror ? 1 - x : x, y]);
    assert.equal(kindOf(densify(place(unit, 60, 180), 4)), 'bracket-curly', String(mirror));
  }
});
test('a plain parenthesis is not a curly brace', () => {
  const pts = Array.from({ length: 30 }, (_, i) => { const y = i / 29; return [300 + (1 - 4 * y * (1 - y)) * 40, 300 + y * 180]; });
  assert.notEqual(kindOf(pts), 'bracket-curly');
});

test('bracket-curly: not produced by everyday shapes', () => {
  assertNoFalsePositive(assert, 'bracket-curly');
  for (const [name, pts] of others(130, 120)) assert.notEqual(kindOf(pts), 'bracket-curly', name);
});
