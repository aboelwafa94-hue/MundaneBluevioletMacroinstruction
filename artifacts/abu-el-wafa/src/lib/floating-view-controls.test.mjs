import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const floatingToolbar = read('../components/floating-toolbar.tsx');
const workspace = read('../pages/workspace.tsx');
const settings = read('../pages/settings-center.tsx');
const styles = read('../index.css');

test('view and navigation controls live inside the Floating Bar scroll area as an optional item', () => {
  assert.match(floatingToolbar, /export type FloatingBarTool = ToolbarItem \| 'undo' \| 'redo' \| 'ruler' \| 'delete' \| 'viewControls' \| MainToolbarItem/);
  assert.match(floatingToolbar, /className="toolbar-tools-content[^"]*"[\s\S]*?data-testid="floating-bar-view-controls"/);
  assert.match(floatingToolbar, /!barToolVisible\('viewControls'\) && 'hidden'/);
  assert.match(floatingToolbar, /barOrder\.indexOf\('viewControls'\)/);
  for (const id of [
    'floating-view-prev-page',
    'floating-view-next-page',
    'floating-view-zoom-out',
    'floating-view-zoom-in',
    'floating-view-fit-width',
    'floating-view-fit-page',
    'floating-view-fullscreen',
  ]) {
    assert.ok(floatingToolbar.includes(`testId="${id}"`), `${id} must be available in the scroll group`);
  }
  assert.match(floatingToolbar, /barTools: \['select', 'pen', 'highlight', 'eraser', 'shapes', 'text'\]/);
});

test('moving view controls hides their top-left copies and keeps the pinned fullscreen button', () => {
  assert.match(workspace, /const floatingViewControlsEnabled = tb\.style === 'compact' && toolbarPresentation\.barTools\.includes\('viewControls'\)/);
  assert.match(workspace, /mainToolbarItems\.includes\('page-nav'\) && !floatingViewControlsEnabled/);
  assert.match(workspace, /mainToolbarItems\.includes\('zoom-controls'\) && !floatingViewControlsEnabled/);
  assert.match(workspace, /floatingViewControlsEnabled && item === 'fullscreen'/);
  assert.match(workspace, /data-testid="button-fullscreen-toggle-pinned"/);
  assert.match(workspace, /zoomLabel=\{zoomLabel\}[\s\S]*?onFitWidth=\{\(\) => applyFitMode\('width'\)\}/);
});

test('settings expose the view-control group for adding and reordering', () => {
  assert.match(settings, /viewControls: 'أدوات العرض والتنقل'/);
  assert.match(settings, /toolbarPresentation\.barTools\.includes\(tool as FloatingBarTool\)/);
  assert.match(settings, /toggle-bar-tool-\$\{tool\}/);
  assert.match(settings, /floatingBarOrder: order as FloatingBarItem\[\]/);
});

test('Floating Bar transparency preserves view-icon color and contrast', () => {
  assert.match(floatingToolbar, /'--toolbar-surface-opacity': toolbarOpacity \/ 100/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \[data-testid="floating-bar-view-controls"\] \.toolbar-scalable-icon\s*\{[^}]*opacity:\s*1 !important;[^}]*filter:\s*drop-shadow/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-theme="dark"\] \[data-testid="floating-bar-view-controls"\] \.toolbar-scalable-icon\s*\{[^}]*filter:\s*drop-shadow/s);
  assert.match(styles, /\.toolbar-surface\[data-toolbar-theme="light"\]\s*\{[^}]*background:\s*hsl\(42 33% 98% \/ var\(--toolbar-surface-opacity/s);
});
