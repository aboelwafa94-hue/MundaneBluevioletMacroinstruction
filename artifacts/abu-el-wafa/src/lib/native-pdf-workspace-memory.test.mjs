import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const androidRoot = new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/', import.meta.url);
const overlay = await readFile(new URL('NativePdfWorkspaceOverlay.kt', androidRoot), 'utf8');
const reader = await readFile(new URL('NativePdfReaderView.kt', androidRoot), 'utf8');
const budget = await readFile(new URL('NativePdfViewportMemoryBudget.kt', androidRoot), 'utf8');

test('native workspace recalculates per-pane cache targets when panes open or close', () => {
  assert.match(overlay, /viewports\[viewportId\]\s*=\s*viewport[\s\S]*?updateViewportCacheBudgets\(\)/);
  assert.match(overlay, /viewports\.remove\(viewportId\)[\s\S]*?updateViewportCacheBudgets\(\)/);
  assert.match(overlay, /val viewportCount = viewports\.values\.sumOf \{ 1 \+ it\.miniWhiteboards\.size \}\s*val budget = nativePdfViewportMemoryBudget\(viewportCount\.coerceAtLeast\(1\)\)/);
  assert.match(overlay, /setViewportCacheBudget\(\s*budget\.pageBitmapsBytes,\s*budget\.annotationBitmapsBytes/);
});

test('native reader applies its assigned page and annotation bitmap budgets', () => {
  assert.match(reader, /fun setViewportCacheBudget\(pageBytes: Long, annotationBytes: Long\)/);
  assert.match(reader, /bitmapBytes > pageBitmapCacheBudgetBytes/);
  assert.match(reader, /annotationBitmapBytes > annotationBitmapCacheBudgetBytes/);
});

test('workspace cache target has a fixed aggregate cap and preserves one-pane defaults', () => {
  assert.match(budget, /PER_VIEWPORT_BYTES\s*=\s*120L\s*\*\s*MIB/);
  assert.match(budget, /WORKSPACE_BYTES\s*=\s*512L\s*\*\s*MIB/);
  assert.match(budget, /PAGE_BITMAP_SHARE\s*=\s*0\.8/);
});
