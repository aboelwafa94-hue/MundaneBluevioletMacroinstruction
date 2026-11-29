import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('every split pane renders its own reader controls, page counter and edge handles', () => {
  assert.match(source, /\(shortcutOwner \|\| sharedPaneLayout\) && \(\s*<div data-testid="fullscreen-reader-controls"/);
  assert.match(source, /\(shortcutOwner \|\| sharedPaneLayout\) && \(layer === 'board'[^\n]*\n\s*<div data-testid="fullscreen-page-counter"/);
  assert.match(source, /isSplitLayoutActive && renderEdgeHandles\(pane\)/);
  assert.match(source, /workspace-edge-handle-\$\{handlePane\}-\$\{edge\}/);
});

test('reader controls stay inside their own pane instead of the shared toolbar host', () => {
  const portals = source.match(/enabled=\{toolbarPortalEnabled && !sharedPaneLayout\}/g) ?? [];
  assert.equal(portals.length, 2);
});
