import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place, rotateAround } from './shape-fixtures.mjs';
void rotateAround; void place;
const R = Math.PI;
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

test('recognizes a closed semicircle (arc plus flat side) in four orientations', () => {
  const half = [...arc(0, 0, 110, 110, R, 2 * R, 40), [110, 0], [55, 0], [0, 0], [-55, 0]];
  for (const angle of [0, R / 2, R, 1.5 * R]) {
    const pts = rotateAround(half.map(([x, y]) => [x + 400, y + 400]), angle);
    assert.equal(kindOf(densify(pts, 6, true)), 'semicircle', angle.toFixed(2));
  }
  assert.equal(kindOf(densify([...arc(400, 400, 150, 90, R, 2 * R, 40), [550, 400], [475, 400], [400, 400], [325, 400]], 6, true)), 'semicircle');
});

test('semicircle: never produced by everyday shapes (circle, ellipse, square, rectangle, triangle, star, heart, cloud, line, arrow, V, elbow)', () => {
  assertNoFalsePositive(assert, 'semicircle');
});
