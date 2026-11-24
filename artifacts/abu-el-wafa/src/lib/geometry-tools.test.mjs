import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  canLockGeometryTool, canStartGeometryPointer, clientToPagePoint, compassPoints, constrainCircleEndpoint, createMeasuredAngleObjects, createRulerStroke, geometryLockChange, isGeometryDrawEnabled,
  normalizeDegrees, pointOnCircle, projectToGuide, rulerLengthFromPoint, shortestAngleDelta, snapDegrees,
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

test('circle drag keeps equal width and height in every drag direction', () => {
  assert.deepEqual(constrainCircleEndpoint({ x: 20, y: 30 }, { x: 75, y: 42 }), { x: 75, y: 85 });
  assert.deepEqual(constrainCircleEndpoint({ x: 20, y: 30 }, { x: 8, y: 90 }), { x: -40, y: 90 });
});

test('ruler endpoint handle changes length along the ruler axis at any rotation', () => {
  const center = { x: 100, y: 200 };
  assert.equal(rulerLengthFromPoint({ x: 180, y: 200 }, center, 0, 20), 160);
  assert.equal(rulerLengthFromPoint({ x: 100, y: 260 }, center, Math.PI / 2, 20), 120);
  assert.equal(rulerLengthFromPoint({ x: 80, y: 200 }, center, 0, 20), 20);
});

test('ruler drawing keeps the selected pen, marker or highlighter annotation style', () => {
  const points = [0, 4, 10, 4];
  assert.deepEqual(createRulerStroke({
    id: 'pen-line', points, color: '#123456', width: 3, brush: 'pencil', opacity: 100, roundness: 85,
  }), {
    id: 'pen-line', type: 'pen', points, color: '#123456', width: 3, brush: 'pencil', opacity: 1, roundness: 85,
  });
  assert.deepEqual(createRulerStroke({
    id: 'marker-line', points, color: '#ff0000', width: 12, brush: 'marker', opacity: 72, roundness: 0,
  }), {
    id: 'marker-line', type: 'pen', points, color: '#ff0000', width: 12, brush: 'marker', opacity: 0.72, roundness: 0,
  });
  assert.deepEqual(createRulerStroke({
    id: 'highlight-line', points, color: '#ffee00', width: 18, brush: 'pen', highlight: true, opacity: 45,
  }), {
    id: 'highlight-line', type: 'highlight', points, color: '#ffee00', width: 18, opacity: 0.45, roundness: 100,
  });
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

test('geometry tools accept mouse and stylus, and allow touch only when explicitly enabled', () => {
  assert.equal(canStartGeometryPointer('pen', 0, null), true);
  assert.equal(canStartGeometryPointer('mouse', 0, null), true);
  assert.equal(canStartGeometryPointer('touch', 0, null), false);
  assert.equal(canStartGeometryPointer('touch', 0, null, true), true);
  assert.equal(canStartGeometryPointer('touch', 0, null, true, false), false);
  assert.equal(canStartGeometryPointer('pen', 2, null), false);
  assert.equal(canStartGeometryPointer('pen', 0, 17), false);
});

test('measured angle creates two rays, a shorter-arc marker, and a degree label', () => {
  const objects = createMeasuredAngleObjects({
    vertex: { x: 10, y: 10 }, firstEnd: { x: 60, y: 10 }, secondEnd: { x: 10, y: 60 },
    color: '#123456', width: 2, idFactory: (() => { let id = 0; return () => `angle-${++id}`; })(),
  });
  assert.equal(objects.length, 4);
  assert.deepEqual(objects.slice(0, 2).map(({ type, x1, y1, x2, y2 }) => ({ type, x1, y1, x2, y2 })), [
    { type: 'line', x1: 10, y1: 10, x2: 60, y2: 10 },
    { type: 'line', x1: 10, y1: 10, x2: 10, y2: 60 },
  ]);
  assert.equal(objects[2]?.type, 'polyline');
  assert.equal(objects[3]?.type, 'text');
  if (objects[3]?.type === 'text') assert.equal(objects[3].text, '90°');
});

test('geometry drawing is possible only after a valid lock and unlock returns to adjust mode', () => {
  assert.equal(isGeometryDrawEnabled({ locked: false, mode: 'draw' }), false);
  assert.equal(isGeometryDrawEnabled({ locked: true, mode: 'adjust' }), false);
  assert.equal(isGeometryDrawEnabled({ locked: true, mode: 'draw' }), true);
  assert.equal(geometryLockChange(false, false), null);
  assert.deepEqual(geometryLockChange(false, true), { locked: true, mode: 'draw', placement: null });
  assert.deepEqual(geometryLockChange(true, false), { locked: false, mode: 'adjust', placement: null });
});

test('ruler, protractor, and compass lock only when their drawing setup is ready', () => {
  assert.equal(canLockGeometryTool({ tool: 'ruler' }), true);
  assert.equal(canLockGeometryTool({ tool: 'protractor', protractor: { vertexReady: false } }), false);
  assert.equal(canLockGeometryTool({ tool: 'protractor', protractor: { vertexReady: true } }), true);
  assert.equal(canLockGeometryTool({ tool: 'compass', compass: { centerReady: true, radiusReady: false } }), false);
  assert.equal(canLockGeometryTool({ tool: 'compass', compass: { centerReady: true, radiusReady: true } }), true);
  assert.equal(canLockGeometryTool(null), false);
});

test('geometry drawing has a direct lock toggle in the toolbar and fullscreen tools menu', async () => {
  const [workspace, component] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/geometry-tools.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /testId="button-geometry-lock-draw"/);
  assert.match(workspace, /data-testid="button-geometry-tools-fullscreen"[\s\S]*data-testid="button-geometry-lock-draw-fullscreen"/);
  assert.match(workspace, /onSelect=\{\(\) => \{ if \(change\) updateGeometryTools\(\{ \.\.\.geometryTools, \.\.\.change \}\); \}\}/);
  assert.match(component, /قفل الأداة وفعّل الرسم بالقلم/);
  assert.match(component, /مقفل · القلم يرسم/);
});
