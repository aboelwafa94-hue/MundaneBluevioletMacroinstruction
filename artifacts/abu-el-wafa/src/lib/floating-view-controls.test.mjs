import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const floatingToolbar = read('../components/floating-toolbar.tsx');
const workspace = read('../pages/workspace.tsx');
const settings = read('../pages/settings-center.tsx');
const styles = read('../index.css');
const mainToolbarCustomizer = read('../components/main-toolbar-customizer.tsx');

test('view and navigation controls live inside the Floating Bar scroll area as an optional item', () => {
  assert.match(floatingToolbar, /export type FloatingBarTool = ToolbarItem \| 'undo' \| 'redo' \| 'ruler' \| 'delete' \| 'viewControls' \| 'my-brushes' \| 'sticker-library' \| MainToolbarItem/);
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
  ]) {
    assert.ok(floatingToolbar.includes(`testId="${id}"`), `${id} must be available in the scroll group`);
  }
  assert.match(floatingToolbar, /barTools: \['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'insert-image', 'sticker-library', 'inspiration', 'my-brushes', 'pen-settings', 'scroll-settings'\]/);
});

test('removes the classic right-side fullscreen icon without shifting Floating Bar controls', () => {
  assert.match(floatingToolbar, /data-testid="toolbar-fullscreen-slot" aria-hidden="true"\s+className="toolbar-classic-only toolbar-classic-essential size-8 shrink-0"/);
  assert.doesNotMatch(floatingToolbar, /testId="button-toolbar-fullscreen"/);
  assert.doesNotMatch(mainToolbarCustomizer, /id: 'fullscreen'/);
  assert.doesNotMatch(mainToolbarCustomizer, /'fullscreen',\s*'quick-controls'/);
  assert.match(floatingToolbar, /<span data-testid="floating-view-fullscreen-slot" aria-hidden="true" className="size-8 shrink-0" \/>/);
  assert.doesNotMatch(floatingToolbar, /testId="floating-view-fullscreen"/);
  assert.match(workspace, /data-testid="button-workspace-fullscreen-toggle"/);
});

test('moving view controls hides duplicate controls while preserving the workspace fullscreen button', () => {
  assert.match(workspace, /const floatingViewControlsEnabled = tb\.style === 'compact' && !tb\.hidden && !tb\.collapsed/);
  assert.match(workspace, /visibleMainToolbarItems\.includes\('page-nav'\) && !floatingViewControlsEnabled/);
  assert.match(workspace, /visibleMainToolbarItems\.includes\('zoom-controls'\) && !floatingViewControlsEnabled/);
  assert.match(workspace, /item !== 'fullscreen'/);
  assert.match(workspace, /data-testid="button-workspace-fullscreen-toggle"/);
  assert.doesNotMatch(workspace, /\{!isFs && shortcutOwner && !hidePinnedFullscreenExit && fullscreenToggleButton\}/);
  assert.match(workspace, /data-testid="button-fullscreen-toggle-pinned"/);
  assert.match(workspace, /zoomLabel=\{zoomLabel\}[\s\S]*?onFitWidth=\{toolbarEvents\.onFitWidth\}/);
});

test('expanded Floating Bar actions replace duplicate normal toolbar controls', () => {
  assert.match(workspace, /floatingBarExpandedForToolbar = !isFs && tb\.style === 'compact' && !tb\.hidden && !tb\.collapsed/);
  assert.match(workspace, /visibleMainToolbarItems = mainToolbarItems\.filter/);
  assert.match(workspace, /!floatingBarContainsMainAction\(item\)/);
  assert.match(workspace, /!floatingBarContainsTeacherTools/);
  assert.match(workspace, /!floatingBarContainsRuler/);
  assert.match(workspace, /WorkspaceToolbarPortal host=\{mainToolbarPortalHost\} enabled=\{mainToolbarPortalEnabled\} renderInline=\{!hideMainToolbarInline\}>\s*<>[\s\S]*?data-testid="main-document-toolbar"/);
  assert.match(workspace, /ref=\{workspaceTabsRef\}[\s\S]*overflow-x-auto[\s\S]*touch-pan-x/);
  assert.match(workspace, /selectedTab\?\.scrollIntoView\(\{ block: 'nearest', inline: 'nearest', behavior: 'smooth' \}\)/);
  assert.match(workspace, /event\.currentTarget\.scrollBy\(\{ left: event\.deltaY \* direction, behavior: 'auto' \}\)/);
});

test('floating windows share one fixed main toolbar owned by the active visible file', () => {
  assert.match(workspace, /const floatingMainToolbarOwnerId = visibleFloatingWindows\.find\(\(item\) => item\.id === layout\.activeFloatingWindowId\)\?\.id/);
  assert.match(workspace, /mainToolbarPortalEnabled=\{floatingMainToolbarOwner\}/);
  assert.match(workspace, /hideMainToolbarInline=\{layout\.mode === 'floating'\}/);
  assert.match(workspace, /data-testid="workspace-shared-floating-main-toolbar-host"/);
  assert.match(workspace, /mainToolbarPortalEnabled, hideMainToolbarInline/);
});

test('floating file tools start collapsed and open only through the shared handle', () => {
  assert.match(workspace, /const \[mainToolbarExpanded, setMainToolbarExpanded\] = useState\(\(\) =>\s*!hideMainToolbarInline && readJSON<Partial<ToolbarState>>\(TB_KEY, \{\}\)\.style !== 'compact'/);
  assert.match(workspace, /const \[mainToolbarDrawerStage, setMainToolbarDrawerStage\] = useState\(\(\) =>\s*!hideMainToolbarInline && readJSON<Partial<ToolbarState>>\(TB_KEY, \{\}\)\.style !== 'compact' \? 2 : 0/);
  assert.match(workspace, /onClick=\{\(\) => \{\s*if \(suppressFileToolsToggleClickRef\.current\)[\s\S]*?applyMainToolbarDrawerStage\(mainToolbarDrawerStage === 0 \? 1 : mainToolbarDrawerStage === 1 \? 2 : 0\)/);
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
