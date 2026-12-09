import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, densify, kindOf, place } from './shape-fixtures.mjs';
const OTHERS = {
  vee: [[0, 0], [0.5, 1], [1, 0]], elbow: [[0, 0], [0, 1], [1, 1]], zee: [[0, 0], [1, 0], [0, 1], [1, 1]], en: [[0, 1], [0, 0], [1, 1], [1, 0]],
  plusStroke: [[0.5, 0], [0.5, 1], [0.5, 0.5], [0, 0.5], [1, 0.5]], line: [[0, 0], [1, 0.15]],
};
const others = (w, h) => Object.entries(OTHERS).map(([name, unit]) => [name, densify(place(unit, w, h), 14)]);

test('recognizes an X drawn in one stroke from any corner, either connector side', () => {
  const corners = [[0, 0], [1, 0], [0, 1], [1, 1]];
  for (const start of corners) {
    for (const connector of [0, 1]) {
      const end = [1 - start[0], 1 - start[1]];
      const corner = connector ? [end[0], start[1]] : [start[0], end[1]];
      const pts = densify(place([start, end, corner, [1 - corner[0], 1 - corner[1]]], 120, 120), 14);
      const shape = kindOf(pts);
      assert.equal(shape, 'xmark', JSON.stringify([start, connector]));
    }
  }
});
test('the X result is two separate diagonals (the connector stroke is dropped)', async () => {
  const { shapeOf } = await import('./shape-fixtures.mjs');
  const shape = shapeOf(densify(place([[0, 0], [1, 1], [1, 0], [0, 1]], 120, 120), 14));
  assert.deepEqual(shape.breaks, [2]);
  assert.equal(shape.points.length, 8);
});

test('xmark: not produced by everyday shapes', () => {
  assertNoFalsePositive(assert, 'xmark');
  for (const [name, pts] of others(130, 120)) assert.notEqual(kindOf(pts), 'xmark', name);
});
