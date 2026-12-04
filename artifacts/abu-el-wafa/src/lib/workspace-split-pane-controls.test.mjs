import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('split view keeps one reader bar and one drawer handle pair that follow the focused pane', () => {
  assert.match(source, /\{shortcutOwner && \(\s*<div data-testid="fullscreen-reader-controls"/);
  assert.doesNotMatch(source, /\(shortcutOwner \|\| sharedPaneLayout\)/);
  assert.doesNotMatch(source, /renderEdgeHandles\(pane\)/);
  assert.match(source, /onPointerDownCapture=\{\(\) => paneFocus\(pane\)\}/);
});
