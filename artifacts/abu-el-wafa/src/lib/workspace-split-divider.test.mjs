import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

test('the divider icons keep their small faint look and only gain spacing', async () => {
  const source = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const start = source.indexOf('data-testid="workspace-split-divider-controls"');
  assert.notEqual(start, -1, 'the divider controls need a stable hook');
  const group = source.slice(start, start + 450);
  assert.match(group, /gap-12/, 'the icons sit well away from the centre drag handle');
  assert.doesNotMatch(group, /bg-\[hsl|shadow-lg|border-border|rounded-full/, 'no chip, shadow or background around the icons');
  assert.match(source, /data-testid="button-swap-panes-divider"[\s\S]{0,900}?<ArrowLeftRight className="size-4"/);
});

test('the divider keeps its presets, stays reversible near edges, and refits both panes after release', async () => {
  const source = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(source, /data-testid="split-ratio-25"/);
  assert.match(source, /data-testid="split-ratio-33"/);
  assert.match(source, /data-testid="split-ratio-50"/);
  assert.match(source, /data-testid="input-split-ratio" type="range" min="2" max="98"/);
  assert.match(source, /inset-y-0 -left-3 -right-3 cursor-col-resize/);
  assert.match(source, /inset-x-0 -top-3 -bottom-3 cursor-row-resize/);
  assert.match(source, /dividerDragOffset\.current = .* - trackCenter/);
  assert.match(source, /const pointerAxis = \(layout\.orientation === 'vertical' \? event\.clientX : event\.clientY\) - dividerDragOffset\.current/);
  assert.match(source, /layout\.ratio > 0\.06 && layout\.ratio < 0\.94 && <div data-testid="workspace-split-divider-controls"/);
  assert.doesNotMatch(source, /collapseWorkspacePane|splitPaneToCollapseFromPointer/);
  assert.match(source, /if \(moved && layout\.secondaryId\) setSplitResizeRevision/);
  assert.match(source, /splitResizeRevision=\{splitResizeRevision\}/);
  assert.match(source, /fitWidthReferencePage\.current = page;\s*setFit\('width'\)/);
});
