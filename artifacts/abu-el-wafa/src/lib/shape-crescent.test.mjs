import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place, rotateAround } from './shape-fixtures.mjs';
void rotateAround; void place;
const R = Math.PI;
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

const crescent = () => {
  const outer = arc(100, 100, 100, 100, -1.0, -1.0 - (2 * R - 2.0), 60);
  const a = outer[0], b = outer.at(-1), cx = 145;
  const r = Math.hypot(b[0] - cx, b[1] - 100);
  const a0 = Math.atan2(b[1] - 100, b[0] - cx), a1 = Math.atan2(a[1] - 100, a[0] - cx);
  return [...outer, ...arc(cx, 100, r, r, a0, a1 + (a1 < a0 ? 2 * R : 0), 40)];
};
test('recognizes a crescent moon in four orientations', () => {
  for (const angle of [0, R / 2, R, 1.5 * R]) {
    assert.equal(kindOf(densify(rotateAround(crescent().map(([x, y]) => [x + 300, y + 300]), angle, 400, 400), 2, true)), 'crescent', angle.toFixed(2));
  }
});

test('crescent: never produced by everyday shapes (circle, ellipse, square, rectangle, triangle, star, heart, cloud, line, arrow, V, elbow)', () => {
  assertNoFalsePositive(assert, 'crescent');
});
