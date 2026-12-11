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

test('the divider can collapse either pane fully and restore it without closing its document', async () => {
  const source = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(source, /data-testid="split-ratio-25"/);
  assert.match(source, /data-testid="split-ratio-33"/);
  assert.match(source, /data-testid="split-ratio-50"/);
  assert.match(source, /data-testid="input-split-ratio" type="range" min="0" max="100"/);
  assert.match(source, /inset-y-0 -left-\[21px\] -right-\[21px\] cursor-col-resize/);
  assert.match(source, /inset-x-0 -top-\[21px\] -bottom-\[21px\] cursor-row-resize/);
  assert.match(source, /dividerDragOffset\.current = .* - trackCenter/);
  assert.match(source, /const pointerAxis = geometry\.orientation === 'vertical' \? event\.clientX : event\.clientY/);
  assert.match(source, /dividerFrameRef\.current = requestAnimationFrame/);
  assert.match(source, /dividerLatestAxisRef\.current/);
  assert.match(source, /primarySplitPaneRef\.current\.style\.flex/);
  assert.match(source, /secondarySplitPaneRef\.current\.style\.flex/);
  assert.match(source, /window\.addEventListener\('pointermove', moveListener, \{ capture: true, passive: false \}\)/);
  assert.match(source, /window\.addEventListener\('pointerup', endListener, true\)/);
  assert.match(source, /window\.addEventListener\('pointercancel', endListener, true\)/);
  assert.match(source, /pointerEvent\.pointerId === pointerId/);
  assert.doesNotMatch(source, /onPointerMove=\{moveDivider\}/);
  assert.match(source, /workspace-split-divider-controls" onPointerDownCapture=\{startDividerDrag\}/);
  assert.match(source, /const startedOnButton = \(event\.target as Element\)\.closest\('button'\) !== null/);
  assert.match(source, /if \(!startedOnButton\) event\.preventDefault\(\)/);
  const moveHandler = source.slice(source.indexOf('const moveDivider ='), source.indexOf('const startDividerDrag ='));
  assert.doesNotMatch(moveHandler, /patchLayout|setLayout/, 'drag frames update only pane flex styles, not workspace React state');
  const endHandler = source.slice(source.indexOf('const endDividerDrag ='), source.indexOf('const moveDivider ='));
  assert.match(endHandler, /setLayout\(\(current\) => \(\{ \.\.\.current, ratio: dividerRatioRef\.current \}\)\)/,
    'the final ratio is committed once when the pointer is released');
  assert.match(endHandler, /applyDividerPointerAxis\(finalAxis\)/, 'the release position is applied even if the last frame has not run');
  assert.match(source, /layout\.ratio > 0\.06 && layout\.ratio < 0\.94 && <div data-testid="workspace-split-divider-controls"/);
  assert.match(source, /aria-valuemin=\{0\} aria-valuemax=\{100\}/);
  assert.match(source, /Math\.max\(0, Math\.min\(1, nextRatio\)\)/);
  assert.match(source, /style=\{\{ flex: `0 0 calc\(\$\{layout\.ratio \* 100\}% - \$\{layout\.ratio \* 6\}px\)` \}\}/);
  assert.match(source, /workspace-split-divider-track/);
  assert.doesNotMatch(source, /closePane\(.*divider|setLayout\(.*secondaryId: null.*divider/);
  assert.match(source, /if \(moved && layout\.secondaryId\) \{[\s\S]{0,180}setSplitResizeRevision/);
  assert.match(source, /splitResizeRevision=\{splitResizeRevision\}/);
  assert.match(source, /splitPaneShare < 0\.02/);
  assert.match(source, /splitFitMode=\{\(layout\.mode === 'split' \|\| layout\.mode === 'compare'\) && layout\.orientation === 'horizontal' \? 'page' : 'width'\}/);
  assert.match(source, /splitDividerDragging=\{draggingDivider && \(layout\.mode === 'split' \|\| layout\.mode === 'compare'\)\}/);
  assert.match(source, /if \(splitDividerDragging\) return/);
  assert.match(source, /setFit\(splitFitMode\)/);
  assert.match(source, /event\.key === 'Home'\) nextRatio = 0/);
  assert.match(source, /event\.key === 'End'\) nextRatio = 1/);
});
