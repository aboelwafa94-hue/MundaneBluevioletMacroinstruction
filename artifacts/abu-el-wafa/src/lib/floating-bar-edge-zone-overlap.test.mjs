import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const tb = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
test('a side-docked Floating Bar keeps the workspace edge-swipe zone beneath it', () => {
  assert.match(tb, /root\.dataset\.floatingBarSide = dockedSideForEdgeZone/);
  assert.match(tb, /compactScroll && !p\.state\.hidden && !p\.state\.collapsed && \(dock === 'left' \|\| dock === 'right'\)/);
  assert.match(css, /html\[data-floating-bar-side="left"\] \[data-testid="workspace-edge-swipe-left"\][^}]*z-index: 25/s);
  assert.match(css, /html\[data-floating-bar-side="right"\] \[data-testid="workspace-edge-swipe-right"\]/);
});
test('top-docked bar: touch/pen swipes starting on a color swatch scroll the bar, and RTL pan follows the finger', () => {
  assert.match(tb, /event\.pointerType === 'mouse' && element\?\.closest\('\[data-floating-bar-color-index\]'\)\) return;/);
  const lib = readFileSync(new URL('./toolbar-scroll.ts', import.meta.url), 'utf8');
  assert.match(lib, /const proposed = input\.direction === 'rtl'\s*\?\s*input\.startScrollLeft \+ delta\s*:\s*input\.startScrollLeft - delta/);
});
