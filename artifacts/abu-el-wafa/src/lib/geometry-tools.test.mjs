import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compassPoints, normalizeDegrees, pointOnCircle, projectToGuide, shortestAngleDelta, snapDegrees,
} from './geometry-tools.mjs';

test('snaps guide angles to the configured increment and wraps at 360', () => {
  assert.equal(snapDegrees(43, 15), 45);
  assert.equal(snapDegrees(359, 15), 0);
  assert.equal(normalizeDegrees(-90), 270);
});

test('projects a pen point onto the ruler axis without changing the guide', () => {
  const projected = projectToGuide({ x: 6, y: 9 }, { x: 1, y: 2 }, 0);
  assert.deepEqual(projected, { x: 6, y: 2 });
});

test('compass points remain on the locked radius for a circle and an arc', () => {
  const center = { x: 20, y: 30 };
  const circle = compassPoints(center, 12, 0, Math.PI * 2, 64);
  const arc = compassPoints(center, 12, 0, Math.PI / 2, 16);
  for (let index = 0; index < circle.length; index += 2) {
    assert.ok(Math.abs(Math.hypot(circle[index] - center.x, circle[index + 1] - center.y) - 12) < 1e-9);
  }
  assert.equal(arc.length, 34);
  assert.deepEqual(pointOnCircle(center, 12, 0), { x: 32, y: 30 });
});

test('unwraps pointer angle changes across the zero-degree boundary', () => {
  assert.ok(Math.abs(shortestAngleDelta(6.2, 0.1) - 0.1831853071795866) < 1e-9);
});
