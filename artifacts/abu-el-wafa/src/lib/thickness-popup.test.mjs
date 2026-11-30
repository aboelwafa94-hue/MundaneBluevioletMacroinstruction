import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const tb = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const sz = readFileSync(new URL('../components/tool-size-control.tsx', import.meta.url), 'utf8');
test('only one thickness popup opens and the compact one is a wedge slider', () => {
  assert.match(tb, /fly === 'width' && compactScroll && <Flyout/);
  assert.match(tb, /fly === 'width' && !compactScroll && \(/);
  assert.match(tb, /<WedgeSizeSlider[^>]*\n?[^>]*testId="compact-precise-tool-width"/);
  assert.match(sz, /export function WedgeSizeSlider/);
  assert.match(sz, /clipPath: 'polygon\(0 44%, 100% 0, 100% 100%, 0 56%\)'/);
});
