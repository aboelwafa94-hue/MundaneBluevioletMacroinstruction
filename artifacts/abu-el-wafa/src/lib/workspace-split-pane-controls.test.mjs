import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('every split pane has its own reader bar, drawer handles stay one workspace-wide pair', () => {
  assert.match(source, /\(shortcutOwner \|\| sharedPaneLayout\) && \(\s*<div data-testid="fullscreen-reader-controls"/);
  assert.match(source, /enabled=\{toolbarPortalEnabled && !sharedPaneLayout\}/);
  assert.doesNotMatch(source, /renderEdgeHandles\(pane\)/);
  assert.match(source, /\{renderEdgeHandles\(\)\}/);
  // the page counter stays with the active pane only
  assert.match(source, /\{shortcutOwner && \(layer === 'board' \|\| meta\?\.kind === 'pdf' \|\| meta\?\.kind === 'pptx'\) && \(\s*<div data-testid="fullscreen-page-counter"/);
});
