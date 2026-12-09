import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const tb = read('../components/floating-toolbar.tsx');
const sz = read('../components/tool-size-control.tsx');
const st = read('../pages/settings-center.tsx');
test('every thickness chooser uses stroke samples and the wedge slider', () => {
  assert.match(sz, /export function StrokeSample/);
  assert.match(sz, /export function EraserCircle/);
  assert.match(sz, /<WedgeSizeSlider value=\{safeValue\}/);
  assert.ok((tb.match(/<StrokeSample/g) ?? []).length >= 4, 'presets in classic, radial, dock, drawing settings');
  assert.ok(!/Math\.min\(22, 3 \+ width\)/.test(tb), 'old dot removed from radial');
});
test('eraser size uses a growing circle', () => {
  assert.match(tb, /<EraserCircle value=\{value\}/);
  assert.match(tb, /testId="eraser-precise-size"[^>]*kind="eraser"/);
  assert.match(st, /testId="document-eraser-size"[^>]*kind="eraser"/);
});
