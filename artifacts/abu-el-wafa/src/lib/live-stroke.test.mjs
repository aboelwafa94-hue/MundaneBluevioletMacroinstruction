import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { createElement } from 'react';
globalThis.React = React;
import { renderToStaticMarkup } from 'react-dom/server';
import { canUseLiveStroke, liveStrokeParts, plainStrokeFrame, LIVE_CHUNK_POINTS } from './live-stroke.ts';
import { strokePath } from './annotations.ts';

const base = { id: 's', type: 'pen', color: '#123456', width: 3, points: [0, 0, 10, 4, 20, 9, 30, 9], opacity: 0.8 };
const withWidths = { ...base, widths: [0.6, 0.9, 1.1, 0.7] };

const { PenStroke } = await import('../components/annotation-pen-stroke.tsx');

test('live parts match what PenStroke renders (pressure and plain pen)', () => {
  for (const stroke of [base, withWidths]) {
    const html = renderToStaticMarkup(createElement(PenStroke, { o: stroke }));
    const parts = liveStrokeParts(stroke);
    assert.ok(parts);
    assert.ok(html.includes(`d="${parts.d}"`), 'path data identical');
    assert.equal(parts.opacity, 0.8);
    assert.equal((html.match(/<circle/g) || []).length, parts.caps.length);
  }
});
test('special brushes and presets fall back to the React path', () => {
  for (const brush of ['fountain', 'brush', 'marker', 'pencil', 'pencil-2b', 'felt-tip']) {
    assert.equal(canUseLiveStroke({ ...base, brush }), false, brush);
    assert.equal(liveStrokeParts({ ...base, brush }), null, brush);
  }
  assert.equal(canUseLiveStroke({ ...base, brushPresetId: 'x' }), false);
  assert.equal(canUseLiveStroke({ ...base, type: 'highlight' }), false);
  assert.equal(canUseLiveStroke({ ...base, brush: 'pen' }), true);
});
test('layer paints live strokes without setDraft and saves through the old path', () => {
  const layer = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
  assert.match(layer, /paintLiveStroke\(nd, nd\.points\.length \/ 2, livePreviewTailPoints, livePreviewTailWidths\)/);
  assert.match(layer, /data-testid="live-stroke-layer"/);
  assert.match(layer, /liveStrokeActive/);
  assert.match(layer, /predictStroke/);
});

test('live group sits in the normal z-order slot of the draft, not after all objects', () => {
  const layer = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
  assert.match(layer, /liveStrokeActive && draft && o\.id === draft\.id/);
  assert.doesNotMatch(layer, /\{liveStrokeActive && <g ref=\{liveGroupRef\}/);
  assert.match(layer, /const renderObjects = !draft\n/);
});

test('incremental outline vertices are identical to the full outline (final vertices never change)', async () => {
  const { penOutlineRange, penOutlineVertex, LIVE_CHUNK_POINTS } = await import('./live-stroke.ts');
  const { fountainOutline } = await import('./annotations.ts');
  const pts = [], ws = [];
  for (let i = 0; i < 150; i++) { pts.push(10 + i * 2.5, 100 + 40 * Math.sin(i / 7)); ws.push(0.5 + Math.abs(Math.sin(i / 5))); }
  const full = fountainOutline(pts, ws, 4, [], false);
  assert.equal(penOutlineRange(pts, ws, 4, 0, 149, 150), full);
  // a vertex computed while the stroke was shorter equals its final value once i <= n - 3
  for (const shortN of [40, 77, 130]) {
    const prefix = pts.slice(0, shortN * 2);
    for (let i = 0; i <= shortN - 3; i++) {
      assert.deepEqual(penOutlineVertex(prefix, ws, 4, i, shortN), penOutlineVertex(pts, ws, 4, i, 150), `vertex ${i} at n=${shortN}`);
    }
  }
  assert.ok(LIVE_CHUNK_POINTS >= 8);
});
test('unpressured live stroke chunks stitch back to the exact saved quadratic path', () => {
  for (const count of [2, 3, 27, 75, 320]) {
    const points = [];
    for (let i = 0; i < count; i++) points.push(10 + i * 1.3, 80 + Math.sin(i / 5) * 24);
    let emitted = 1;
    const chunks = [];
    for (let realCount = 1; realCount <= count; realCount++) {
      const currentPoints = points.slice(0, realCount * 2);
      const frame = plainStrokeFrame(currentPoints, realCount, emitted);
      chunks.push(...frame.chunks);
      emitted = frame.nextControl;
      assert.ok((frame.tail.match(/Q/g) ?? []).length <= LIVE_CHUNK_POINTS - 1);
    }
    const frame = plainStrokeFrame(points, count, emitted);
    chunks.push(...frame.chunks, frame.tail);
    const stitched = chunks.map((path, index) => index === 0 ? path : path.replace(/^M[^QL]*(?=[QL])/, '')).join('');
    assert.equal(stitched, strokePath(points), `path with ${count} samples`);
  }
});
test('predicted points stay in the replaceable tail and are never frozen', () => {
  const points = [];
  for (let i = 0; i < 120; i++) points.push(i, Math.cos(i / 8));
  const frame = plainStrokeFrame(points, 100, 1);
  const frozenControls = frame.chunks.reduce((sum, path) => sum + (path.match(/Q/g) ?? []).length, 0);
  assert.ok(frozenControls <= 98);
  assert.ok(frame.tail.includes(`Q${points[198]} ${points[199]}`));
});
test('a separate predicted tail matches the combined path without copying real stroke samples', async () => {
  const realPoints = [];
  for (let i = 0; i < 90; i++) realPoints.push(i * 1.3, Math.sin(i / 6));
  const predictedTail = [117, 0.3, 118.5, 0.5, 120, 0.6];
  const count = realPoints.length / 2;
  assert.deepEqual(
    plainStrokeFrame(realPoints, count, 1, predictedTail),
    plainStrokeFrame([...realPoints, ...predictedTail], count, 1),
  );

  const { penOutlineRange, variableStrokeCapCircles } = await import('./live-stroke.ts');
  const widths = Array.from({ length: count }, (_, index) => 0.6 + (index % 5) * 0.1);
  const predictedWidths = [widths.at(-1), widths.at(-1), widths.at(-1)];
  const combinedPoints = [...realPoints, ...predictedTail];
  const combinedWidths = [...widths, ...predictedWidths];
  const end = combinedPoints.length / 2 - 1;
  assert.equal(
    penOutlineRange(realPoints, widths, 4, 0, end, end + 1, predictedTail, predictedWidths),
    penOutlineRange(combinedPoints, combinedWidths, 4, 0, end, end + 1),
  );
  const stroke = { ...base, points: realPoints, widths };
  assert.deepEqual(
    variableStrokeCapCircles(stroke, false, predictedTail, predictedWidths),
    variableStrokeCapCircles({ ...stroke, points: combinedPoints, widths: combinedWidths }, false),
  );
});
test('live renderer incrementally chunks uniform pen strokes and pressure strokes', () => {
  const src = readFileSync(new URL('./live-stroke.ts', import.meta.url), 'utf8');
  assert.match(src, /plainStrokeFrame\(stroke\.points, realCount, emittedPlainControls, visualTailPoints\)/);
  assert.match(src, /canInc = !!ws && !\(stroke\.breaks && stroke\.breaks\.length\)/);
  assert.doesNotMatch(src, /stroke\.points\.slice\(0, realCount \* 2\)/);
  assert.match(src, /dotPathLength \+= Math\.hypot/);
  assert.match(src, /if \(canInc && notDot\)/);
  assert.match(src, /const parts = liveStrokeParts\(strokeWithPreview\)/);
});
