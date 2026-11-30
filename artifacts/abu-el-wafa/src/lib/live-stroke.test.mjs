import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { createElement } from 'react';
globalThis.React = React;
import { renderToStaticMarkup } from 'react-dom/server';
import { canUseLiveStroke, liveStrokeParts } from './live-stroke.ts';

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
  assert.match(layer, /paintLiveStroke\(preview, nd\.points\.length \/ 2\)/);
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
test('live renderer uses chunked tail and falls back to the full outline without pressure widths or with breaks', () => {
  const src = readFileSync(new URL('./live-stroke.ts', import.meta.url), 'utf8');
  assert.match(src, /canInc = !!ws && !\(stroke\.breaks && stroke\.breaks\.length\)/);
  assert.match(src, /isDotSegment\(real, stroke\.width\)/);
});
