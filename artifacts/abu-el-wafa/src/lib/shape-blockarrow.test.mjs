import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place, rotateAround } from './shape-fixtures.mjs';
void rotateAround; void place;
const R = Math.PI;
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

const block = [[0.5, 0], [1, 0.45], [0.7, 0.45], [0.7, 1], [0.3, 1], [0.3, 0.45], [0, 0.45]];
test('recognizes a block arrow pointing up, down, left and right', () => {
  for (const angle of [0, R / 2, R, 1.5 * R]) {
    const pts = rotateAround(block.map(([x, y]) => [400 + (x - 0.5) * 160, 400 + (y - 0.5) * 230]), angle);
    assert.equal(kindOf(densify(pts, 14, true)), 'blockarrow', angle.toFixed(2));
  }
});

test('blockarrow: never produced by everyday shapes (circle, ellipse, square, rectangle, triangle, star, heart, cloud, line, arrow, V, elbow)', () => {
  assertNoFalsePositive(assert, 'blockarrow');
});
