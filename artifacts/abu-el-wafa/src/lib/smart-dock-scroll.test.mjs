import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('Smart Dock children scroll horizontally without changing vertical dock layout', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/smart-dock-frame.tsx'), 'utf8');
  assert.match(source, /className=\{`smart-dock-children\$\{!isVertical \? ' is-horizontal-scroll' : ''\}/);
  assert.match(source, /data-horizontal-scroll=\{!isVertical \? 'true' : 'false'\}/);
  assert.match(source, /--dock-tools-window': `\$\{Math\.ceil\(\(Math\.max\(12, iconSize\) \+ Math\.max\(0, spacing\)\) \* 8 \+ 12\)\}px`/);
  assert.match(source, /max-width:\s*min\(var\(--dock-tools-window\), calc\(100vw - 112px\)\)/);
  assert.match(source, /data-overflowing=\{hasHorizontalOverflow \? 'true' : 'false'\}/);
  assert.match(source, /!isVertical && hasHorizontalOverflow && \([\s\S]*?ArrowLeftRight/);
  assert.match(source, /scrollbar-width:\s*auto/);
  assert.match(source, /\.smart-dock-children\.is-horizontal-scroll\s*\{[^}]*flex-wrap:\s*nowrap;[^}]*overflow-x:\s*auto;[^}]*touch-action:\s*none;/s);
  assert.match(source, /\.smart-dock-frame\.is-vertical \.smart-dock-children \{ flex-flow: column wrap; \}/);
});

test('Android fullscreen Smart Dock keeps its top edge below the edge-to-edge status bar', async () => {
  const frame = await readFile(resolve(appRoot, 'src/components/smart-dock-frame.tsx'), 'utf8');
  const toolbar = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(frame, /topInset\?: number/);
  assert.match(frame, /top: safeTop/);
  assert.match(frame, /clamp\(event\.clientY - drag\.offsetY, safeTop,/);
  assert.match(toolbar, /topInset=\{p\.androidRuntime && p\.fullscreen \? 32 : 0\}/);
  assert.match(workspace, /androidRuntime=\{androidAutoInputRouting\}/);
});

test('fullscreen bottom Smart Dock avoids page controls without persisting the temporary offset', async () => {
  const frame = await readFile(resolve(appRoot, 'src/components/smart-dock-frame.tsx'), 'utf8');
  const toolbar = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const workspace = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(frame, /avoidBottomControls\?: boolean/);
  assert.match(frame, /document\.querySelector<HTMLElement>\('\[data-testid="fullscreen-reader-controls"\]'\)/);
  assert.match(frame, /toolbarBottomObstructionOffset\(\{[\s\S]*?currentOffset:\s*bottomObstructionOffsetRef\.current/);
  assert.match(frame, /setBottomObstructionOffset\(offset\)/);
  assert.match(frame, /bottomObstructionOffset > 0\s*\?\s*\{ bottom: bottomObstructionOffset \}/);
  assert.match(toolbar, /avoidBottomControls=\{p\.fullscreen\}/);
  assert.match(workspace, /data-testid="fullscreen-reader-controls"/);
});

test('Smart Dock waits for real horizontal movement and suppresses the click only after dragging', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/smart-dock-frame.tsx'), 'utf8');
  assert.match(source, /threshold:\s*6/);
  assert.match(source, /if \(!next\.dragging\) return;/);
  assert.match(source, /suppressClickRef\.current = true/);
  assert.match(source, /onClickCapture=\{onChildrenClickCapture\}/);
  assert.match(source, /event\.preventDefault\(\);\s*event\.stopPropagation\(\);/);
  assert.match(source, /allowInteractiveTargets:\s*true,\s*allowTouch:\s*true/);
  assert.match(source, /viewport\.scrollWidth <= viewport\.clientWidth \+ 1/);
});

test('Smart Dock wheel scrolls only its overflowing horizontal tool row', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/smart-dock-frame.tsx'), 'utf8');
  assert.match(source, /addEventListener\('wheel', onChildrenWheel, \{ passive: false \}\)/);
  assert.match(source, /if \(isVertical \|\| viewport\.scrollWidth <= viewport\.clientWidth \+ 1\) return/);
  assert.match(source, /toolbarWheelDelta\(\{[\s\S]*?ctrlKey: event\.ctrlKey/);
  assert.match(source, /viewport\.scrollLeft \+ \(isRtl \? -delta : delta\)/);
  assert.match(source, /if \(nextScrollLeft === viewport\.scrollLeft\) return/);
  assert.match(source, /event\.preventDefault\(\);\s*event\.stopPropagation\(\);/);
});
