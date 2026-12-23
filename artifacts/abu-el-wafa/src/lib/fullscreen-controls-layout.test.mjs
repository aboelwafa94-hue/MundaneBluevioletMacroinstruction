import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const workspaceSource = readFileSync(
  fileURLToPath(new URL('../pages/workspace.tsx', import.meta.url)),
  'utf8',
);
const toolbarCustomizerSource = readFileSync(
  fileURLToPath(new URL('../components/main-toolbar-customizer.tsx', import.meta.url)),
  'utf8',
);

test('fullscreen keeps display mode and fullscreen fixed beside a secondary-tools menu', () => {
  const groupStart = workspaceSource.indexOf('<div data-testid="fullscreen-top-utility-controls"');
  const groupEnd = workspaceSource.indexOf('\n          </div>\n        )}', groupStart);
  const controlGroup = groupStart >= 0 && groupEnd >= 0
    ? workspaceSource.slice(groupStart, groupEnd)
    : null;

  assert.ok(controlGroup, 'expected a shared fullscreen utility-control group');
  assert.match(workspaceSource, /const workspaceOpenModeMenu = \([\s\S]*workspace-open-mode-single[\s\S]*workspace-open-mode-split[\s\S]*workspace-open-mode-floating[\s\S]*workspace-open-mode-compare/);
  assert.match(controlGroup, /\{fullscreenModeMenu\}/);
  assert.match(controlGroup, /\{!hidePinnedFullscreenExit && fullscreenToggleButton\}/);
  assert.match(controlGroup, /\{fullscreenUtilityMenu\}/);
  assert.match(controlGroup, /absolute left-3 top-3[\s\S]*max-w-\[calc\(100vw-8rem\)\][\s\S]*gap-2/);

  for (const testId of [
    'button-fullscreen-files',
    'button-open-teacher-tools-fullscreen',
    'button-geometry-tools-fullscreen',
  ]) {
    assert.ok(workspaceSource.includes(`data-testid="${testId}"`), `${testId} must remain available in the tools menu`);
  }
  const backStart = workspaceSource.indexOf('<div data-testid="fullscreen-right-utility-controls"');
  const backEnd = workspaceSource.indexOf('</div>', backStart);
  const backGroup = workspaceSource.slice(backStart, backEnd);
  assert.match(backGroup, /absolute right-3/);
  assert.match(backGroup, /button-fullscreen-back-library/);
  assert.match(workspaceSource, /data-testid="button-fullscreen-utility-menu"[\s\S]*MoreHorizontal/);
  assert.match(workspaceSource, /data-testid="fullscreen-floating-actions"[^]*absolute right-3 top-3 z-\[90\]/);
  assert.equal(
    (workspaceSource.match(/data-testid="button-open-teacher-tools-fullscreen"/g) ?? []).length,
    1,
    'teacher tools must appear once in the overflow menu',
  );
  assert.equal(
    (workspaceSource.match(/data-testid="button-geometry-tools-fullscreen"/g) ?? []).length,
    1,
    'geometry tools must appear once in the overflow menu',
  );
});

test('fullscreen stays fixed on the left and back navigation stays fixed on the right', () => {
  const control = workspaceSource.match(
    /const fullscreenToggleButton = \([\s\S]*?<\/button>/,
  )?.[0];

  assert.ok(control, 'expected a reusable fullscreen toggle button');
  assert.match(control, /data-testid="button-fullscreen-toggle-pinned"/);
  assert.doesNotMatch(control, /absolute right-3 top-3/);
  assert.match(control, /isFs \? <Minimize2 className="size-4" \/> : <Maximize2 className="size-4" \/>/);
  assert.match(workspaceSource, /!hidePinnedFullscreenExit && fullscreenToggleButton/);
  assert.doesNotMatch(workspaceSource, /\{!isFs && shortcutOwner && !hidePinnedFullscreenExit && fullscreenToggleButton\}/);
  assert.match(workspaceSource, /fullscreenBackOffset[\s\S]*calc\(max\(0\.75rem, env\(safe-area-inset-top, 0px\)\) \+ 3rem\)/);
  assert.match(workspaceSource, /fullscreenBackOffset=\{layout\.mode === 'floating' && !!layout\.secondaryId && layout\.floating\.hidden && pane === 'primary'\}/);
  assert.match(control, /onClick=\{toggleFullscreen\}/);
  assert.match(workspaceSource, /data-testid="fullscreen-right-utility-controls"/);
  assert.match(workspaceSource, /data-testid="workspace-floating-toolbar-host"[\s\S]*?style=\{\{ top: 0 \}\}/);
});

test('normal-mode fullscreen button sits beside the workspace mode menu and targets the active pane', () => {
  assert.match(workspaceSource, /data-testid="button-workspace-fullscreen-toggle"/);
  assert.match(workspaceSource, /\{workspaceOpenModeMenu\}\s*\{showWorkspaceFullscreenToggle && workspaceFullscreenToggle\}/);
  assert.doesNotMatch(toolbarCustomizerSource, /id: 'fullscreen'/);
  assert.doesNotMatch(toolbarCustomizerSource, /'fullscreen',\s*'quick-controls'/);
  assert.match(workspaceSource, /new Event\('aew:toggle-workspace-fullscreen'\)/);
  assert.match(workspaceSource, /window\.addEventListener\('aew:toggle-workspace-fullscreen', onToggleWorkspaceFullscreen\)/);
});

test('the redundant standalone fullscreen bubble is removed while the other fullscreen controls remain', () => {
  assert.match(
    workspaceSource,
    /!sharedWhiteboardPane && isFullscreen && layout\.mode === 'floating' && layout\.secondaryId && layout\.floating\.hidden && \(\s*<div data-testid="fullscreen-floating-actions"/,
  );
  assert.doesNotMatch(workspaceSource, /data-testid="button-primary-pdf-fullscreen"/);
  assert.match(workspaceSource, /data-testid="button-workspace-fullscreen-toggle"/);
  assert.match(workspaceSource, /data-testid="button-primary-pdf-fullscreen-from-floating"[\s\S]*?onClick=\{\(\) => window\.dispatchEvent\(new Event\('aew:toggle-primary-pdf-fullscreen'\)\)\}/);
  assert.match(workspaceSource, /data-testid="button-fullscreen-floating-toggle"/);
  assert.match(workspaceSource, /hidePinnedFullscreenExit=\{\(layout\.mode === 'floating' && !!layout\.secondaryId && layout\.floating\.hidden && pane === 'primary'\) \|\| !!workspacePickerMode\}/);
});

test('every workspace reader reflects the route-level fullscreen state', () => {
  assert.match(workspaceSource, /const \[domFullscreen, setIsFullscreen\] = useState\(\(\) => !!document\.fullscreenElement\)/);
  assert.match(workspaceSource, /document\.addEventListener\('fullscreenchange', onFullscreenChange\)/);
  assert.match(workspaceSource, /const onFullscreenEscape = \(event: KeyboardEvent\) => \{[\s\S]*?event\.key !== 'Escape'[\s\S]*?document\.exitFullscreen\(\)\.catch\(\(\) => undefined\)/);
  assert.match(workspaceSource, /\[role="dialog"\]\[data-state="open"\][\s\S]*?\[data-testid="workspace-scroll"\]\[data-zoom-pick-mode\]/);
  assert.match(workspaceSource, /isFullscreen=\{isFullscreen\}/);
  assert.match(workspaceSource, /data-workspace-fullscreen=\{isFs \? 'true' : 'false'\}/);
  assert.match(workspaceSource, /onClick=\{toggleFullscreen\}/);
  assert.match(workspaceSource, /if \(item === 'fullscreen'\) return ordered\(<IconBtn testId="button-header-fullscreen"[\s\S]*?onClick=\{\(\) => invokeMainToolbarAction\(item\)\}/);
  assert.match(workspaceSource, /case 'fullscreen': toggleFullscreen\(\); break/);
  assert.match(workspaceSource, /data-testid="button-primary-pdf-fullscreen-from-floating"[\s\S]*?aria-pressed=\{isFullscreen\}[\s\S]*?aew:toggle-primary-pdf-fullscreen/);
  assert.match(workspaceSource, /document\.exitFullscreen\(\)\.catch\(\(\) => undefined\)/);
});

test('the page-controls drawer adds rotation tools to zoom tools, then closes', () => {
  assert.match(
    workspaceSource,
    /const fullscreenPageControlsShowZoom = hasPageRotationControls\s*\?\s*fullscreenPageControlsLevel >= 1\s*:\s*fullscreenPageControlsLevel !== 0;/,
    'zoom and fit remain visible in both open PDF stages',
  );
  assert.match(
    workspaceSource,
    /const showFullscreenPageZoomControls = fullscreenPageControlsShowZoom;/,
    'the zoom group must follow the stage, not a compact-only override',
  );
  assert.match(
    workspaceSource,
    /const fullscreenPageControlsShowRotation = hasPageRotationControls && fullscreenPageControlsLevel === 2;/,
    'rotation tools are added in the second PDF stage',
  );
  assert.match(
    workspaceSource,
    /const next = nextFullscreenPageControlsLevel\(fullscreenPageControlsLevel, !hasPageRotationControls\);[\s\S]*?if \(next !== 1\) setZoomPickMode\(null\);/,
    'leaving the zoom stage must cancel point-pick mode',
  );
  const zoomInIndex = workspaceSource.indexOf('data-testid="button-fullscreen-zoom-in"');
  const zoomOutIndex = workspaceSource.indexOf('data-testid="button-fullscreen-zoom-out"');
  const rotateIndex = workspaceSource.indexOf('data-testid="button-page-rotate-left"');
  const fitIndex = workspaceSource.indexOf('data-testid="button-fullscreen-fit-page"');
  assert.ok(zoomInIndex >= 0 && zoomOutIndex > zoomInIndex, 'zoom in and zoom out lead the zoom group');
  assert.ok(fitIndex > zoomOutIndex && fitIndex < rotateIndex, 'fit belongs to zoom, before the separate rotation group');
   assert.match(workspaceSource, /\{fullscreenPageControlsShowRotation && mainToolbarItems\.includes\('zoom-controls'\) && visibleReaderDrawerItems\(readerDrawerSettings, 'rightRotation'\)\.length > 0 && \(\s*<div role="group" aria-label=\{t\('تدوير الصفحة', 'Page rotation controls'\)/);
});

test('zoom lock lives in the right fullscreen zoom strip next to zoom in/out, not in the left reader bar', () => {
  const lock = workspaceSource.indexOf('data-testid="button-fullscreen-zoom-lock"');
  assert.ok(lock > workspaceSource.indexOf('data-testid="button-fullscreen-zoom-out"'));
  assert.ok(lock < workspaceSource.indexOf('data-testid="button-page-rotate-left"'));
  assert.match(workspaceSource, /data-testid="button-fullscreen-zoom-lock" aria-pressed=\{zoomLocked\}[\s\S]*?onClick=\{toggleZoomLock\}/);
  assert.doesNotMatch(workspaceSource, /button-reader-controls-zoom-lock/);
});

test('reader bar shortcuts and full-stage groups are independently configurable', () => {
  assert.match(workspaceSource, /readerControls\.collapseLevel >= 1 && visibleReaderDrawerItems\(readerDrawerSettings, 'leftQuick'\)/);
  for (const id of ['whiteboard', 'mini-whiteboard', 'calculator', 'stickers']) {
    assert.match(workspaceSource, new RegExp(`case '${id}'`));
  }
  for (const id of ['mini-whiteboard-tools', 'scientific-library', 'document-tools', 'board-add-page',
    'insert-image', 'page-navigation', 'zoom-controls', 'page-settings', 'board-tools', 'workspace-tools', 'workspace-status']) {
    assert.match(workspaceSource, new RegExp(`section="leftFull" item="${id}"`), `${id} belongs to the configurable second opening`);
  }
  assert.match(workspaceSource, /readerControls\.collapseLevel === 2 && \(/);
  for (const id of ['button-open-scientific-library-bottom-left', 'button-add-whiteboard-page-quick', 'button-reader-controls-pan-lock',
    'button-reader-controls-magnifier', 'button-toggle-student-mode', 'button-fit-width', 'button-fit-page']) {
    assert.ok(workspaceSource.includes(id), id);
  }
  // Fit modes sit inside one page-settings menu.
  const menu = workspaceSource.slice(workspaceSource.indexOf('button-reader-page-settings'));
  for (const id of ['button-fit-width', 'button-fit-page', 'button-fit-fill', 'button-fit-stretch', 'button-fullscreen-recenter']) assert.ok(menu.includes(id), id);
});

test('bottom drawer preferences persist locally without making handles reorderable', () => {
  assert.match(workspaceSource, /const READER_DRAWER_SETTINGS_KEY = 'aew:reader-drawer-settings'/);
  assert.match(workspaceSource, /writeJSON\(READER_DRAWER_SETTINGS_KEY, readerDrawerSettings\)/);
  assert.match(toolbarCustomizerSource, /'leftQuick', 'leftFull', 'rightZoom', 'rightRotation'\] as const\)\.map\(renderDrawerSection\)/);
  assert.match(toolbarCustomizerSource, /moveReaderDrawerItem\(readerDrawerSettings, section, id, -1\)/);
  assert.match(toolbarCustomizerSource, /moveReaderDrawerItem\(readerDrawerSettings, section, id, 1\)/);
  assert.match(toolbarCustomizerSource, /switch-drawer-right-page-number/);
  assert.match(workspaceSource, /const showFullscreenPageCounter = readerDrawerSettings\.showPageNumber &&/);
  assert.match(workspaceSource, /testId="button-reader-controls-toggle"/);
  assert.match(workspaceSource, /data-testid="button-fullscreen-page-controls-toggle"/);
});
