import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place, rotateAround } from './shape-fixtures.mjs';
void rotateAround; void place;
const R = Math.PI;
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

const bubble = (mirror) => { const w = 260, h = 160, r = 30, bh = 125; const [l, rr, tip] = mirror ? [0.62, 0.84, 0.9] : [0.16, 0.38, 0.08];
  return [...arc(w - r, r, r, r, -R / 2, 0, 8), ...arc(w - r, bh - r, r, r, 0, R / 2, 8), [w * rr, bh], [w * tip, h], [w * l, bh], ...arc(r, bh - r, r, r, R / 2, R, 8), ...arc(r, r, r, r, R, 1.5 * R, 8)]; };
test('recognizes a speech bubble with its tail on either side', () => {
  for (const mirror of [false, true]) {
    assert.equal(kindOf(densify(bubble(mirror).map(([x, y]) => [x + 300, y + 300]), 12, true)), 'bubble', String(mirror));
  }
});

test('bubble: never produced by everyday shapes (circle, ellipse, square, rectangle, triangle, star, heart, cloud, line, arrow, V, elbow)', () => {
  assertNoFalsePositive(assert, 'bubble');
});
