import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const layer = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
const scale = readFileSync(new URL('./annotation-scale.ts', import.meta.url), 'utf8');

test('zoom-scaled ink strokes are cached so AnnShape memo can hit', () => {
  assert.match(scale, /new WeakMap/);
  assert.match(scale, /cached\.zoom === safeZoom/);
});
test('static ordering is memoised and the pen draft is appended without re-sorting', () => {
  assert.match(layer, /const staticOrdered = useMemo/);
  assert.match(layer, /draft\.type === 'pen' && !draft\.hidden/);
});
test('pen samples stay in place; live ink paints directly and complex previews coalesce by frame', () => {
  assert.doesNotMatch(layer, /const pts = d\.points\.slice\(\)/);
  assert.match(layer, /scheduleDraftRender\(preview\)/);
  assert.match(layer, /paintLiveStroke\(nd, nd\.points\.length \/ 2, livePreviewTailPoints, livePreviewTailWidths\)/);
  assert.match(layer, /if \(canUseLiveStroke\(nd\)\) \{\s*livePreviewTailPoints = \[\]/);
});
test('smart-shape recognition is delayed until the configured stationary hold', () => {
  const start = layer.indexOf('const updateShapePreviewWhileInContact');
  const end = layer.indexOf('const selSet', start);
  const update = layer.slice(start, end);
  assert.doesNotMatch(update, /const shape = recognizeSmartShape\(stroke\.points/);
  assert.match(update, /hold\.timer = window\.setTimeout/);
  assert.match(update, /recognizeSmartShape\(completed\.points/);
  assert.match(update, /cancelScheduledDraftRender\(\);\s*setDraft\(makeRecognizedAnnotation/);
});
test('scaled stroke keeps identity per zoom and changes width with zoom', async () => {
  const { scaleInkStrokeForZoom } = await import('./annotation-scale.ts');
  const o = { id: 'a', type: 'pen', width: 4, points: [0, 0, 1, 1], color: '#000' };
  assert.equal(scaleInkStrokeForZoom(o, 2), scaleInkStrokeForZoom(o, 2));
  assert.equal(scaleInkStrokeForZoom(o, 2).width, 2);
  assert.equal(scaleInkStrokeForZoom(o, 4).width, 1);
  assert.equal(o.width, 4);
});
