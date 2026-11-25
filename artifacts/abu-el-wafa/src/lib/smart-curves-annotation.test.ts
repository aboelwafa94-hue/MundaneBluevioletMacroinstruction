import test from 'node:test';
import assert from 'node:assert/strict';
import { bbox, hitTest, mapAnnotationBetweenPages, translate, type CurveObj } from './annotations';
import { geometryHandlePositions, isEditableGeometry, resizeGeometryFromHandle, rotateGeometry } from './annotation-geometry';
import { fitStrokeToCurve } from './smart-curves.mjs';
import { historyChanges } from './annotation-history.mjs';

const input = [10, 10, 20, 45, 36, 78, 60, 102, 92, 118, 132, 126, 180, 128];
const makeCurve = (): CurveObj => ({
  id: 'curve-1', type: 'curve', mode: 'custom', color: '#087f78', width: 3,
  opacity: 0.8, strokeOpacity: 0.7, lineStyle: 'solid',
  anchors: fitStrokeToCurve(input, 'custom'),
});

test('curve annotations are selectable and their bounds and hit tests follow the cubic path', () => {
  const curve = makeCurve();
  const bounds = bbox(curve);
  assert.ok(bounds.w > 160 && bounds.h > 100);
  assert.equal(isEditableGeometry(curve), true);
  assert.equal(hitTest(curve, 91, 117, 4), true);
  assert.equal(hitTest(curve, 94, 30, 3), false);
});

test('anchor and Bézier handles move, rotate, translate, and map between pages as vector data', () => {
  const curve = makeCurve();
  const handles = geometryHandlePositions(curve);
  assert.ok(handles.some((handle) => handle.kind === 'control'));
  const before = curve.anchors[1]!;
  const movedControl = resizeGeometryFromHandle(curve, 'curve-out-1', { x: before.handleOut.x + 12, y: before.handleOut.y - 8 });
  assert.equal(movedControl.anchors[1]!.handleOut.x, before.handleOut.x + 12);
  const movedAnchor = resizeGeometryFromHandle(curve, 'curve-anchor-1', { x: before.x + 7, y: before.y + 9 });
  assert.equal(movedAnchor.anchors[1]!.handleIn.x, before.handleIn.x + 7);
  const translated = translate(curve, 20, -5) as CurveObj;
  assert.equal(translated.anchors[0]!.handleOut.x, curve.anchors[0]!.handleOut.x + 20);
  const mapped = mapAnnotationBetweenPages(curve, { x: 0, y: 0 }, { x: 100, y: 50 }, 2, 1) as CurveObj;
  assert.equal(mapped.anchors[0]!.x, curve.anchors[0]!.x * 2 + 100);
  assert.equal(mapped.anchors[0]!.handleIn.y, curve.anchors[0]!.handleIn.y + 50);
  assert.notDeepEqual(rotateGeometry(curve, 25).anchors, curve.anchors);
  assert.deepEqual(JSON.parse(JSON.stringify(curve)), curve, 'saved vector controls survive JSON storage round trips');
});

test('generic undo and redo retain the complete curve control-point record', () => {
  const curve = makeCurve();
  const entry = { key: 'document:page:1', before: [], after: [curve] };
  assert.deepEqual(historyChanges(entry, 'undo')[0]!.objects, []);
  assert.deepEqual(historyChanges(entry, 'redo')[0]!.objects, [curve]);
});
