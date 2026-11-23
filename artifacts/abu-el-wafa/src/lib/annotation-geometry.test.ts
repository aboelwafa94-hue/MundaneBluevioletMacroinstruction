import assert from 'node:assert/strict';
import test from 'node:test';
import type { AngleObj, ShapeObj } from './annotations';
import { bbox, hitTest, mapAnnotationBetweenPages, translate } from './annotations';
import {
  angleFromPolyline, angleMetrics, geometryHandlePositions, resizeGeometryFromHandle, rotateGeometry, setAngleDegrees,
} from './annotation-geometry';

test('editable angle keeps its rays linked and recalculates the degree label', () => {
  const angle: AngleObj = {
    id: 'a', type: 'angle', color: '#123456', width: 2,
    vertex: { x: 10, y: 10 }, firstEnd: { x: 60, y: 10 }, secondEnd: { x: 10, y: 60 },
  };
  assert.equal(angleMetrics(angle).degrees, 90);
  assert.equal(angleMetrics(angle).label.text, '90°');
  assert.ok(angleMetrics(angle).label.width >= 20 && angleMetrics(angle).label.height >= 18);
  const acute = angleMetrics({
    ...angle, firstEnd: { x: 110, y: 10 }, secondEnd: { x: 110, y: 48 },
  });
  const acuteRadius = Math.hypot(acute.labelPoint.x - angle.vertex.x, acute.labelPoint.y - angle.vertex.y);
  assert.ok(acuteRadius > acute.radius && acuteRadius < 100);
  const changed = setAngleDegrees(angle, 45);
  assert.equal(angleMetrics(changed).degrees, 45);
  assert.equal(Math.round(Math.hypot(changed.secondEnd.x - changed.vertex.x, changed.secondEnd.y - changed.vertex.y)), 50);
  const moved = resizeGeometryFromHandle(changed, 'vertex', { x: 20, y: 30 });
  assert.deepEqual(moved.vertex, { x: 20, y: 30 });
  assert.equal(Math.round(Math.hypot(moved.firstEnd.x - moved.vertex.x, moved.firstEnd.y - moved.vertex.y)), 50);
});

test('a connected two-side polyline shows the angle at its shared middle vertex', () => {
  const path = {
    id: 'path', type: 'polyline' as const, color: '#123456', width: 2,
    points: [60, 10, 10, 10, 10, 60],
  };
  const angle = angleFromPolyline(path);
  assert.ok(angle);
  const metrics = angleMetrics(angle);
  assert.equal(metrics.degrees, 90);
  assert.equal(hitTest(path, metrics.labelPoint.x, metrics.labelPoint.y, 0), true);
  const box = bbox(path);
  assert.ok(metrics.labelPoint.x >= box.x && metrics.labelPoint.x <= box.x + box.w);
  assert.ok(metrics.labelPoint.y >= box.y && metrics.labelPoint.y <= box.y + box.h);
});

test('a curved arrow is not mistaken for an angle annotation', () => {
  const curvedArrow = {
    id: 'curve', type: 'polyline' as const, color: '#123456', width: 2,
    points: [0, 0, 20, 18, 40, 0], arrowHead: true, smooth: true,
  };
  assert.equal(angleFromPolyline(curvedArrow), null);
  assert.equal(geometryHandlePositions(curvedArrow).length, 3);
});

test('rectangles expose resize and rotation controls without changing the hit-area model', () => {
  const rect: ShapeObj = { id: 'r', type: 'rect', color: '#000000', width: 2, x1: 10, y1: 20, x2: 90, y2: 60 };
  assert.equal(geometryHandlePositions(rect).length, 8);
  const resized = resizeGeometryFromHandle(rect, 'se', { x: 120, y: 80 });
  assert.deepEqual([resized.x1, resized.y1, resized.x2, resized.y2], [10, 20, 120, 80]);
  const rotated = rotateGeometry(rect, 30);
  assert.equal(rotated.rotation, 30);
});

test('line and arrow endpoint handles move only the endpoint being dragged', () => {
  for (const type of ['line', 'arrow'] as const) {
    const shape: ShapeObj = { id: type, type, color: '#000000', width: 2, x1: 10, y1: 20, x2: 90, y2: 60 };
    assert.deepEqual(
      geometryHandlePositions(shape).map(({ id, x, y }) => ({ id, x, y })),
      [{ id: 'start', x: 10, y: 20 }, { id: 'end', x: 90, y: 60 }],
    );

    const movedStart = resizeGeometryFromHandle(shape, 'start', { x: 7, y: 8 });
    assert.deepEqual([movedStart.x1, movedStart.y1, movedStart.x2, movedStart.y2], [7, 8, 90, 60]);
    const movedEnd = resizeGeometryFromHandle(shape, 'end', { x: 101, y: 111 });
    assert.deepEqual([movedEnd.x1, movedEnd.y1, movedEnd.x2, movedEnd.y2], [10, 20, 101, 111]);
  }
});

test('polygon vertex handles move a single vertex and rotation preserves all points', () => {
  const triangle = { id: 't', type: 'triangle' as const, color: '#000000', width: 2, points: [0, 0, 20, 0, 10, 20] };
  const changed = resizeGeometryFromHandle(triangle, 'vertex-1', { x: 30, y: 4 });
  assert.deepEqual(changed.points, [0, 0, 30, 4, 10, 20]);
  assert.equal(rotateGeometry(triangle, 90).points.length, 6);
});

test('new editable annotations remain vector-shaped and old annotation records still load', () => {
  const angle: AngleObj = {
    id: 'angle', type: 'angle', color: '#123456', width: 2,
    vertex: { x: 10, y: 10 }, firstEnd: { x: 50, y: 10 }, secondEnd: { x: 10, y: 50 },
  };
  const moved = translate(angle, 5, 7) as AngleObj;
  assert.deepEqual(moved.vertex, { x: 15, y: 17 });
  assert.ok(bbox(angle).w > 40 && bbox(angle).h > 40);
  assert.equal(hitTest(angle, 30, 10, 3), true);
  const oldShape = JSON.parse(JSON.stringify({ id: 'old', type: 'rect', color: '#000000', width: 2, x1: 1, y1: 2, x2: 20, y2: 30 }));
  assert.ok(bbox(oldShape).w > 0);
  assert.equal(hitTest({ ...oldShape, fillColor: '#ff0000' }, 10, 10, 2), true);
});

test('page transfer keeps an annotation attached to the dragged point and preserves display size', () => {
  const image = {
    id: 'image', type: 'image' as const, color: '#123456', x: 10, y: 20, width: 40, height: 30, src: '',
  };
  const transferred = mapAnnotationBetweenPages(image, { x: 20, y: 30 }, { x: 100, y: 120 }, 2, 0.5);
  assert.deepEqual(
    { x: transferred.x, y: transferred.y, width: transferred.width, height: transferred.height },
    { x: 80, y: 115, width: 80, height: 15 },
  );
  const line: ShapeObj = {
    id: 'line', type: 'line', color: '#123456', width: 4, x1: 5, y1: 10, x2: 15, y2: 20,
  };
  const movedLine = mapAnnotationBetweenPages(line, { x: 5, y: 10 }, { x: 50, y: 60 }, 2, 3);
  assert.deepEqual([movedLine.x1, movedLine.y1, movedLine.x2, movedLine.y2], [50, 60, 70, 90]);
  assert.equal(movedLine.width, 4 * Math.sqrt(6));
});
