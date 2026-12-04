import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
(globalThis as { React?: unknown }).React = React;
import { fountainOutline, isDotSegment } from './annotations';
import { pressureWidthFactor } from './drawing-tool-settings';

const W = 2.2;
function maxCircleRadius(svg: string) {
  return Math.max(0, ...[...svg.matchAll(/<circle [^>]*r="([-\d.]+)"/g)].map((m) => Number(m[1])));
}
async function render(points: number[], pressures: number[]) {
  const { PenStroke } = await import('../components/annotation-pen-stroke');
  const o = { id: 'a', type: 'pen', color: '#13213a', width: W, brush: 'pen', points, widths: pressures.map((p) => pressureWidthFactor(p, 100)) } as never;
  return renderToStaticMarkup(React.createElement(PenStroke, { o }));
}

test('dots are detected by path length versus pen width', () => {
  assert.equal(isDotSegment([0, 0, 0.5, 0.3], W), true);
  assert.equal(isDotSegment([0, 0], W), true);
  assert.equal(isDotSegment([0, 0, 10, 0], W), false);
});

test('light short taps render at least the nominal pen width (cap radius >= width/2)', async () => {
  for (const [points, pr] of [
    [[0, 0, 0.6, 0.3], [0.2, 0.25]],
    [[0, 0, 0.4, 0.3, 0.8, 0.6], [0.25, 0.4, 0.3]],
    [[0, 0, 0.4, 0.3, 0.8, 0.6, 1, 0.9, 1.2, 1.1], [0.3, 0.5, 0.55, 0.45, 0.3]],
  ] as Array<[number[], number[]]>) {
    assert.ok(maxCircleRadius(await render(points, pr)) >= W / 2 - 1e-6, JSON.stringify(points));
  }
});

test('normal strokes keep their exact outline (floor is off for long strokes)', () => {
  const pts = Array.from({ length: 20 }, (_, i) => [i * 1.5, Math.sin(i / 3) * 2]).flat();
  const ws = Array.from({ length: 20 }, (_, i) => pressureWidthFactor(0.4 + 0.3 * Math.sin(i / 4), 100));
  assert.equal(fountainOutline(pts, ws, W, [], true), fountainOutline(pts, ws, W, []));
});

test('dot floor is opt-in per call so highlight and other brushes are unchanged', () => {
  const dot = [0, 0, 0.6, 0.3];
  const ws = [0.57, 0.6];
  assert.notEqual(fountainOutline(dot, ws, W, [], true), fountainOutline(dot, ws, W));
});
