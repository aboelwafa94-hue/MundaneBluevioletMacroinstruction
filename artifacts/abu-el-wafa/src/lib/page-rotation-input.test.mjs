import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const annotation = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');

test('pen input mapping uses the screen CTM so rotated pages keep pen and ink aligned', () => {
  const toPageStart = annotation.indexOf('const toPage = (e: { clientX: number; clientY: number }) => {');
  assert.ok(toPageStart >= 0, 'expected the shared toPage mapper');
  const toPageBody = annotation.slice(toPageStart, toPageStart + 1200);
  assert.match(toPageBody, /getScreenCTM\(\)/, 'toPage must map through the SVG screen CTM (includes CSS page rotation)');
  assert.match(toPageBody, /ctm\.inverse\(\)/, 'toPage must invert the screen CTM');
  assert.match(toPageBody, /DOMPoint\(e\.clientX, e\.clientY\)/, 'toPage must transform the client point');
  assert.match(toPageBody, /getBoundingClientRect\(\)/, 'toPage must keep the unrotated bounding-rect fallback');
});

test('the interactive annotation surface keeps a 1:1 viewBox mapping for exact inverse transforms', () => {
  assert.match(annotation, /viewBox=\{`0 0 \$\{pageW\} \$\{pageH\}`\}/);
  assert.match(annotation, /preserveAspectRatio="none"/);
});
