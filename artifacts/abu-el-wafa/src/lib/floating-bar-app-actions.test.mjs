import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const floatingToolbar = read('../components/floating-toolbar.tsx');
const toolbarSettings = read('../components/toolbar-settings-dialog.tsx');
const mainToolbarCatalog = read('../components/main-toolbar-customizer.tsx');
const settingsCenter = read('../pages/settings-center.tsx');
const workspace = read('../pages/workspace.tsx');
const styles = read('../index.css');

test('Floating Bar can add or remove every main toolbar action, including Whiteboard and Calculator', () => {
  assert.match(floatingToolbar, /export type FloatingBarTool = ToolbarItem \| 'undo' \| 'redo' \| 'ruler' \| 'delete' \| 'viewControls' \| 'my-brushes' \| 'sticker-library' \| MainToolbarItem/);
  assert.match(floatingToolbar, /\.\.\.MAIN_TOOLBAR_CATALOG\.map\(\(\{ id \}\) => id\)/);
  assert.match(floatingToolbar, /MAIN_TOOLBAR_CATALOG\.map\(\(action\) =>/);
  assert.match(floatingToolbar, /floatingBarIcon\('whiteboard'/);
  assert.match(floatingToolbar, /p\.onMainToolbarAction\(action\.id\)/);
  assert.match(toolbarSettings, /\.\.\.MAIN_TOOLBAR_CATALOG\.map\(\(item\) => \(\{/);
  assert.match(toolbarSettings, /presentation\.barTools\.includes\(option\.tool\)/);
  assert.match(mainToolbarCatalog, /id: 'whiteboard'/);
  assert.match(mainToolbarCatalog, /id: 'calculator'/);
  assert.match(mainToolbarCatalog, /id: 'inspiration'/);
  assert.match(mainToolbarCatalog, /id: 'insert-image'/);
  assert.match(floatingToolbar, /barTools: \['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'insert-image', 'sticker-library', 'inspiration', 'my-brushes', 'pen-settings', 'scroll-settings'\]/);
  assert.match(floatingToolbar, /value\?\.barToolsRevision === 5[\s\S]*?'pencil' as FloatingBarTool/);
  assert.match(floatingToolbar, /barToolsRevision \?\? 0\) < 5 \? \['my-brushes', 'pen-settings', 'scroll-settings'\]/);
  assert.match(floatingToolbar, /radialTools: \['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text', 'laser', 'insert-image'\]/);
  assert.match(floatingToolbar, /'scroll-settings', 'pen-settings', 'shortcuts', 'toolbar-settings', 'insert-image'/);
  assert.match(toolbarSettings, /presentation\.barTools\.includes\(option\.tool\)/);
  assert.match(toolbarSettings, /toolbar-bar-tool-\$\{option\.tool\}/);
  assert.match(toolbarSettings, /tool: 'my-brushes', icon: BrushIcon, ar: 'أقلامي وخطوطي'/);
  assert.match(settingsCenter, /MAIN_TOOLBAR_CATALOG\.map\(\(item\) => \[item\.id, item\.labelAr\]\)/);
  assert.match(workspace, /whiteboardOpen=\{layer === 'board'\}/);
  assert.match(workspace, /onMainToolbarAction=\{invokeMainToolbarAction\}/);
  assert.match(workspace, /onOpenStickerLibrary=\{\(\) => setStickerLibraryOpen\(true\)\}/);
  assert.match(floatingToolbar, /testId="floating-bar-open-sticker-library"[\s\S]*?p\.onOpenStickerLibrary\(\)/);
  assert.match(settingsCenter, /'sticker-library': 'مكتبة الملصقات'/);
  assert.match(settingsCenter, /data-testid="button-settings-open-sticker-library"[\s\S]*?setStickerLibraryOpen\(true\)/);
  assert.match(settingsCenter, /<StickerLibraryDialog open=\{stickerLibraryOpen\} onOpenChange=\{setStickerLibraryOpen\}/);
  assert.match(workspace, /case 'inspiration': void chooseAdvice\(\); break/);
  assert.match(workspace, /case 'insert-image':[\s\S]*?imageImportInputRef\.current\?\.click\(\)/);
  assert.match(workspace, /onSelectItem=\{selectAdvice\}/);
});

test('My brushes and settings can be hidden and reordered in the Floating Bar', () => {
  assert.match(floatingToolbar, /barTools: \[[\s\S]*?'my-brushes', 'pen-settings', 'scroll-settings'\]/);
  assert.match(floatingToolbar, /floatingBarToolVisible = \(item: FloatingBarTool\) => p\.state\.style !== 'compact' \|\| barToolVisible\(item\)/);
  assert.match(floatingToolbar, /!floatingBarToolVisible\('my-brushes'\) && 'hidden'/);
  assert.match(floatingToolbar, /barOrder\.indexOf\('my-brushes'\) \+ 1/);
  assert.match(floatingToolbar, /MAIN_TOOLBAR_CATALOG\.map\(\(action\) =>/);
  assert.match(floatingToolbar, /barOrder\.indexOf\(action\.id\) \+ 1/);
  assert.match(settingsCenter, /'my-brushes': 'أقلامي وخطوطي'/);
  assert.match(settingsCenter, /'pen-settings': 'إعدادات القلم'/);
  assert.match(settingsCenter, /'scroll-settings': 'إعدادات سرعة التمرير'/);
});

test('page navigation, zoom, and quick controls remain functional as optional Floating Bar groups', () => {
  for (const testId of [
    'floating-bar-app-page-nav',
    'floating-app-page-prev',
    'floating-app-page-next',
    'floating-bar-app-zoom-controls',
    'floating-app-zoom-in',
    'floating-app-zoom-out',
  ]) {
    assert.ok(floatingToolbar.includes(testId), `${testId} should be available when its action is selected`);
  }
  assert.match(floatingToolbar, /<QuickControlCenter \{\.\.\.p\.quickControlCenterProps\}/);
  assert.match(floatingToolbar, /triggerTestId="floating-bar-quick-control-center"/);
  assert.match(workspace, /quickControlCenterProps=\{\{/);
});

test('installed brush samples open in a named chooser instead of crowding out the main tools', () => {
  assert.match(floatingToolbar, /testId="tool-my-brushes"[\s\S]*?label=\{t\('أقلامي وخطوطي'/);
  assert.match(floatingToolbar, /fly === 'brushes' && \([\s\S]*?data-testid="toolbar-core-drawing-tools"[\s\S]*?data-testid="toolbar-installed-brushes"[\s\S]*?installedStudioPresets\.map/);
  assert.match(floatingToolbar, /tool-brush-studio-\$\{preset\.id\}[\s\S]*?p\.onUseBrushStudioPreset\(preset\); setFly\(null\)/);
  assert.match(floatingToolbar, /t\(preset\.nameAr, preset\.nameEn\)/);
  assert.match(floatingToolbar, /data-testid="brush-quick-tool-marker"[\s\S]*?highlightVariant: 'marker'/);
  assert.match(floatingToolbar, /data-testid="brush-quick-tool-highlighter"[\s\S]*?highlightVariant: 'highlighter'/);
  assert.match(floatingToolbar, /testId="tool-pencil"/);
  assert.match(floatingToolbar, /testId="tool-highlight"/);
});

test('normal-mode fullscreen stays beside workspace modes while PowerPoint actions keep their own control', () => {
  const pptxButton = workspace.match(/data-testid="button-pptx-actions"[\s\S]*?className="([^"]+)"/);
  const fullscreenButton = workspace.match(/data-testid="button-workspace-fullscreen-toggle"[\s\S]*?className="([^"]+)"/);
  assert.ok(pptxButton, 'PowerPoint actions button should exist');
  assert.ok(fullscreenButton, 'Normal-mode fullscreen button should sit in the workspace header');
  assert.match(workspace, /\{workspaceOpenModeMenu\}\s*\{showWorkspaceFullscreenToggle && workspaceFullscreenToggle\}/);
  assert.match(pptxButton[1], /\bright-16\b/);
  assert.match(fullscreenButton[1], /size-10 shrink-0 touch-manipulation/);
  assert.doesNotMatch(fullscreenButton[1], /absolute|right-/);
});

test('file-tools toggle stays available in radial mode and clear of the top-docked Floating Bar', () => {
  assert.match(workspace, /const \[mainToolbarExpanded, setMainToolbarExpanded\] = useState\(\(\) =>\s*!hideMainToolbarInline && readJSON<Partial<ToolbarState>>\(TB_KEY, \{\}\)\.style !== 'compact'/);
  assert.match(workspace, /const \[mainToolbarDrawerStage, setMainToolbarDrawerStage\] = useState\(\(\) =>\s*!hideMainToolbarInline && readJSON<Partial<ToolbarState>>\(TB_KEY, \{\}\)\.style !== 'compact' \? 2 : 0/);
  assert.match(workspace, /const mainToolbarToggleAvailable = !isFs && !sharedPaneLayout && !tb\.hidden/);
  assert.match(workspace, /data-file-tools-drawer=\{mainToolbarToggleAvailable \? 'true' : undefined\}/);
  assert.match(workspace, /data-file-tools-stage=\{mainToolbarToggleAvailable \? mainToolbarDrawerStage : undefined\}/);
  assert.match(workspace, /mainToolbarDrawerStage === 0 \? 1 : mainToolbarDrawerStage === 1 \? 2 : 0/);
  assert.match(workspace, /top: fileToolsToggleTop/);
  assert.match(workspace, /floatingRect\.bottom > baseTop[\s\S]*floatingRect\.top < baseTop \+ 44/);
  assert.match(workspace, /data-testid="button-toggle-main-toolbar"[\s\S]*left: 'env\(safe-area-inset-left, 0px\)'[\s\S]*'fixed z-\[80\] grid size-11/);
  assert.match(workspace, /mainToolbarDrawerStage > 0\s*\?\s*'rounded-none border-0 bg-transparent shadow-none hover:bg-transparent'/);
  assert.match(workspace, /mainToolbarDrawerStage === 2 \? <ChevronLeft className="size-4" \/> : <ChevronRight className="size-4" \/>/);
  assert.match(workspace, /startX: event\.clientX/);
  assert.match(workspace, /const distance = event\.clientX - pull\.startX/);
  assert.match(workspace, /onPointerMove=\{\(event\) => \{[\s\S]*pull\.startStage === 0[\s\S]*distance >= 28/);
  assert.match(floatingToolbar, /const mainToolbarToggle = !p\.fullscreen\s*\?\s*document\.querySelector<HTMLElement>\('\[data-testid="button-toggle-main-toolbar"\]'\)/);
  assert.match(floatingToolbar, /mainToolbarToggle\?\.getAttribute\('aria-expanded'\) === 'false'/);
  assert.match(floatingToolbar, /toggleStateMutations\.observe\(mainToolbarToggle, \{ attributes: true, attributeFilter: \['aria-expanded'\] \}\)/);
  assert.match(styles, /\.main-document-toolbar\[data-file-tools-drawer="true"\]\[data-file-tools-stage="1"\]\s*\{[^}]*width:\s*max-content;[^}]*max-width:\s*var\(--file-tools-drawer-max-width\);[^}]*padding-left:\s*56px;/s);
  assert.match(styles, /\.main-document-toolbar\[data-file-tools-drawer="true"\]\[data-file-tools-stage="2"\]\s*\{[^}]*width:\s*max-content;[^}]*max-width:\s*var\(--file-tools-drawer-max-width\);[^}]*padding-left:\s*56px;/s);
  assert.match(styles, /\.main-document-toolbar\[data-file-tools-drawer="true"\] > #main-toolbar-controls\s*\{[^}]*width:\s*max-content;[^}]*max-width:\s*calc\(var\(--file-tools-drawer-max-width\) - 58px\);[^}]*overflow-x:\s*auto;[^}]*direction:\s*ltr;/s);
  assert.match(styles, /\.main-document-toolbar\[data-file-tools-drawer="true"\]:is\(\[data-file-tools-stage="1"\], \[data-file-tools-stage="2"\]\) \.main-toolbar-control-group\s*\{[^}]*background:\s*transparent !important;/s);
  assert.match(styles, /\.main-document-toolbar\[data-file-tools-drawer="true"\]:is\(\[data-file-tools-stage="1"\], \[data-file-tools-stage="2"\]\)[\s\S]*button\[data-testid\]:not\(:disabled\):not\(\[aria-pressed="true"\]\):not\(\[class~="bg-primary\/90"\]\)\s*\{[^}]*color:\s*hsl\(var\(--muted-foreground\)\) !important;/s);
  assert.match(styles, /\[data-testid="button-toggle-main-toolbar"\]\[data-file-tools-stage="1"\][\s\S]*border:\s*0 !important;[^}]*border-radius:\s*0 !important;[^}]*background:\s*transparent !important;[^}]*box-shadow:\s*none !important/s);
  assert.doesNotMatch(styles, /:root:has\(\[data-testid="button-toggle-main-toolbar"\]\[aria-expanded="false"\]\)[\s\S]*--fullscreen-toolbar-left-reserve:\s*56px/);
  assert.doesNotMatch(floatingToolbar, /<[^>]+data-testid="button-toggle-main-toolbar"/,
    'the toggle must not move with the Floating Bar');
  assert.doesNotMatch(floatingToolbar, /mainToolbarToggleStyle/);
  assert.match(workspace, /aria-controls="main-toolbar-controls" aria-expanded=\{mainToolbarDrawerStage > 0\}/);
  assert.match(workspace, /id="main-toolbar-controls" className="contents"/);
});
