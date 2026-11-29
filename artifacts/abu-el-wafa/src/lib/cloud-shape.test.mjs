import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';
import { smoothClosedPath } from './annotations.ts';
import { geometryHandlePositions } from './annotation-geometry.ts';

const cloudPoints = () => Array.from({ length: 144 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 143;
  const radius = 1 + 0.24 * Math.cos(8 * angle);
  return [100 + 75 * radius * Math.cos(angle), 80 + 50 * radius * Math.sin(angle)];
}).flat();

test('a recognised cloud is marked as a cloud', () => {
  const shape = recognizeSmartShape(cloudPoints());
  assert.equal(shape?.type, 'polyline');
  assert.equal(shape?.closed, true);
  assert.equal(shape?.cloud, true);
});

test('a plain closed polygon is not marked as a cloud', () => {
  const shape = recognizeSmartShape([0, 0, 120, 0, 150, 90, 60, 140, -20, 80, 0, 0]);
  assert.notEqual(shape?.cloud, true);
});

test('smoothClosedPath builds a closed quadratic outline through edge midpoints', () => {
  const path = smoothClosedPath([0, 0, 10, 0, 10, 10, 0, 10]);
  assert.match(path, /^M5 0Q10 0 10 5Q10 10 5 10Q0 10 0 5Q0 0 5 0Z$/);
});

test('cloud polylines have no per-vertex edit handles; other polylines keep them', () => {
  const base = { id: 'a', type: 'polyline', color: '#000', width: 2, points: [0, 0, 10, 0, 10, 10, 0, 10], closed: true };
  assert.equal(geometryHandlePositions({ ...base, cloud: true }).length, 0);
  assert.equal(geometryHandlePositions(base).length, 4);
});
