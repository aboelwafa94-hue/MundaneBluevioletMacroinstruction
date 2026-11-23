import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { shouldUpdateWhiteboardFitZoom } from './whiteboard-fit-stability.mjs';

test('keeps a whiteboard fit stable when scrollbar changes cause tiny zoom oscillations', () => {
  assert.equal(shouldUpdateWhiteboardFitZoom(1.35, 1.33, true, false), false);
  assert.equal(shouldUpdateWhiteboardFitZoom(1.33, 1.35, true, false), false);
});

test('applies a new or explicitly requested whiteboard fit immediately', () => {
  assert.equal(shouldUpdateWhiteboardFitZoom(1.35, 1.33, false, false), true);
  assert.equal(shouldUpdateWhiteboardFitZoom(1.35, 1.33, true, true), true);
});

test('still updates whiteboard fit after a meaningful viewport change', () => {
  assert.equal(shouldUpdateWhiteboardFitZoom(1.35, 1.30, true, false), true);
  assert.equal(shouldUpdateWhiteboardFitZoom(0.5, 0.48, true, false), true);
});

test('workspace reserves a stable scrollbar gutter for the whiteboard', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /scrollbarGutter: layer === 'board' \? 'stable' : 'auto'/);
  assert.match(workspace, /shouldUpdateWhiteboardFitZoom\(current, target, fitApplied\.current, explicitlyRequested\)/);
});
