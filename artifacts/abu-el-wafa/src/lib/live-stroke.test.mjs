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
  assert.match(layer, /paintLiveStroke\(preview\)/);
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
