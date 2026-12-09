import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place, rotateAround } from './shape-fixtures.mjs';
void rotateAround; void place;
const R = Math.PI;
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

const bolt = [[0.6, 0], [0.2, 0.55], [0.47, 0.55], [0.35, 1], [0.85, 0.4], [0.58, 0.4], [0.78, 0]];
test('recognizes a lightning bolt and its mirror image', () => {
  for (const flip of [false, true]) {
    const pts = bolt.map(([x, y]) => [300 + (flip ? 1 - x : x) * 160, 300 + y * 230]);
    assert.equal(kindOf(densify(pts, 14, true)), 'bolt', String(flip));
  }
});

test('bolt: never produced by everyday shapes (circle, ellipse, square, rectangle, triangle, star, heart, cloud, line, arrow, V, elbow)', () => {
  assertNoFalsePositive(assert, 'bolt');
});
