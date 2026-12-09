import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place, rotateAround } from './shape-fixtures.mjs';
void rotateAround; void place;
const R = Math.PI;
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

const roundRect = (w, h, r) => [...arc(w - r, r, r, r, -R / 2, 0, 8), ...arc(w - r, h - r, r, r, 0, R / 2, 8), ...arc(r, h - r, r, r, R / 2, R, 8), ...arc(r, r, r, r, R, 1.5 * R, 8)];
test('recognizes a rounded rectangle at several sizes and aspects, but keeps a sharp rectangle a rectangle', () => {
  for (const [w, h, r] of [[260, 160, 45], [200, 200, 50], [130, 300, 35], [320, 120, 38]]) {
    assert.equal(kindOf(densify(roundRect(w, h, r).map(([x, y]) => [x + 300, y + 300]), 12, true)), 'roundrect', w + 'x' + h);
  }
  assert.equal(kindOf(densify([[0, 0], [260, 0], [260, 150], [0, 150]], 20, true)), 'rect');
});

test('roundrect: never produced by everyday shapes (circle, ellipse, square, rectangle, triangle, star, heart, cloud, line, arrow, V, elbow)', () => {
  assertNoFalsePositive(assert, 'roundrect');
});
