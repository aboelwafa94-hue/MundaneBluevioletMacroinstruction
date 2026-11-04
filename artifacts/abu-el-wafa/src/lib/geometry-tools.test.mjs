import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canStartGeometryPointer, clientToPagePoint, compassPoints, geometryLockChange, isGeometryDrawEnabled,
  normalizeDegrees, pointOnCircle, projectToGuide, shortestAngleDelta, snapDegrees,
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

test('maps pointer coordinates consistently through zoom and scroll offsets', () => {
  const pageWidth = 1200;
  const pageHeight = 1600;
  const pagePoint = { x: 420, y: 960 };

  for (const [zoom, left, top] of [[0.5, 180, 40], [1.25, -220, -480], [2.4, -860, -1320]]) {
    const rect = { left, top, width: pageWidth * zoom, height: pageHeight * zoom };
    const pointer = {
      x: rect.left + (pagePoint.x / pageWidth) * rect.width,
      y: rect.top + (pagePoint.y / pageHeight) * rect.height,
    };
    const mapped = clientToPagePoint(pointer.x, pointer.y, rect, pageWidth, pageHeight);
    assert.ok(Math.abs(mapped.x - pagePoint.x) < 1e-9, `x coordinate at zoom ${zoom}`);
    assert.ok(Math.abs(mapped.y - pagePoint.y) < 1e-9, `y coordinate at zoom ${zoom}`);
  }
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

test('geometry tools accept one mouse or stylus pointer and reject touch or a second pointer', () => {
  assert.equal(canStartGeometryPointer('pen', 0, null), true);
  assert.equal(canStartGeometryPointer('mouse', 0, null), true);
  assert.equal(canStartGeometryPointer('touch', 0, null), false);
  assert.equal(canStartGeometryPointer('pen', 2, null), false);
  assert.equal(canStartGeometryPointer('pen', 0, 17), false);
});

test('geometry drawing is possible only after a valid lock and unlock returns to adjust mode', () => {
  assert.equal(isGeometryDrawEnabled({ locked: false, mode: 'draw' }), false);
  assert.equal(isGeometryDrawEnabled({ locked: true, mode: 'adjust' }), false);
  assert.equal(isGeometryDrawEnabled({ locked: true, mode: 'draw' }), true);
  assert.equal(geometryLockChange(false, false), null);
  assert.deepEqual(geometryLockChange(false, true), { locked: true, mode: 'draw', placement: null });
  assert.deepEqual(geometryLockChange(true, false), { locked: false, mode: 'adjust', placement: null });
});
