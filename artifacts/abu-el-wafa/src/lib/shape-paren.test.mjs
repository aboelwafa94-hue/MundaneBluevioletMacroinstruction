import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place } from './shape-fixtures.mjs';
const OTHERS = {
  vee: [[0, 0], [0.5, 1], [1, 0]], elbow: [[0, 0], [0, 1], [1, 1]], zee: [[0, 0], [1, 0], [0, 1], [1, 1]], en: [[0, 1], [0, 0], [1, 1], [1, 0]],
  plusStroke: [[0.5, 0], [0.5, 1], [0.5, 0.5], [0, 0.5], [1, 0.5]], line: [[0, 0], [1, 0.15]],
};
const others = (w, h) => Object.entries(OTHERS).map(([name, unit]) => [name, densify(place(unit, w, h), 14)]);

test('recognizes ( and ) as clean smooth parentheses', () => {
  for (const mirror of [false, true]) {
    const pts = Array.from({ length: 30 }, (_, i) => { const y = i / 29, x = 1 - 4 * y * (1 - y); return [300 + (mirror ? 1 - x : x) * 40, 300 + y * 180]; });
    assert.equal(kindOf(pts), 'paren', String(mirror));
  }
});
test('a wide or horizontal arc is an arc, not a parenthesis', () => {
  const arc = Array.from({ length: 40 }, (_, i) => { const a = Math.PI * 1.2 + (Math.PI * 0.6 * i) / 39; return [400 + 120 * Math.cos(a), 400 + 120 * Math.sin(a)]; });
  assert.equal(kindOf(arc), 'arc');
});

test('paren: not produced by everyday shapes', () => {
  assertNoFalsePositive(assert, 'paren');
  for (const [name, pts] of others(130, 120)) assert.notEqual(kindOf(pts), 'paren', name);
});
