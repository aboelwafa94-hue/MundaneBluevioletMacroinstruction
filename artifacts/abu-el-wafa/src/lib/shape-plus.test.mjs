import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place, rotateAround } from './shape-fixtures.mjs';
void rotateAround; void place;
const R = Math.PI;
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

const plus = (size, arm) => { const a = (size - arm) / 2, b = a + arm; return [[a, 0], [b, 0], [b, a], [size, a], [size, b], [b, b], [b, size], [a, size], [a, b], [0, b], [0, a], [a, a]]; };
test('recognizes a plus outline drawn in one stroke, at several sizes and arm widths', () => {
  for (const [size, arm] of [[200, 60], [140, 50], [260, 90]]) {
    assert.equal(kindOf(densify(plus(size, arm).map(([x, y]) => [x + 300, y + 300]), 14, true)), 'plus', size + '/' + arm);
  }
});

test('plus: never produced by everyday shapes (circle, ellipse, square, rectangle, triangle, star, heart, cloud, line, arrow, V, elbow)', () => {
  assertNoFalsePositive(assert, 'plus');
});
