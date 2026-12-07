import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('Mini Whiteboard is in the first bottom-left quick-action opening beside the whiteboard', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const whiteboard = workspace.indexOf('data-testid="button-toggle-whiteboard"');
  const mini = workspace.indexOf('<MiniWhiteboardControls');
  const calculator = workspace.indexOf('testId="button-open-calculator"', mini);
  assert.ok(whiteboard >= 0 && mini > whiteboard && calculator > mini);
  assert.match(workspace, /miniPlacementActive=\{miniWhiteboardPlacementActive && layer === 'page' && meta!\.kind === 'pdf'\}/);
  assert.match(workspace, /onMiniWhiteboardCreate=\{createMiniWhiteboard\}/);
});

test('PDF pages retain the last completed raster until the extended page is composed', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const \[extendedCanvasReady, setExtendedCanvasReady\] = useState\(false\)/);
  assert.match(workspace, /opacity: extendedCanvasReady \? 0 : 1/);
  assert.match(workspace, /setExtendedCanvasReady\(true\)/);
  assert.match(workspace, /miniFlow\.segments\.map/);
  assert.match(workspace, /miniFlow\.extensions\.map/);
  assert.match(workspace, /onCanvasRendered=\{onPdfCanvasRendered\}/);
});

test('Mini Whiteboard controls expose local templates, placement, undo, and a separate PDF copy', async () => {
  const controls = await readFile(new URL('../components/mini-whiteboard-controls.tsx', import.meta.url), 'utf8');
  assert.match(controls, /readMiniWhiteboardTemplateLibrary/);
  assert.match(controls, /writeMiniWhiteboardTemplateLibrary/);
  assert.match(controls, /data-testid="button-mini-whiteboard-place"/);
  assert.match(controls, /Undo delete/);
  assert.match(controls, /data-testid="button-mini-whiteboard-export"/);
  assert.match(controls, /background image/i);
});
