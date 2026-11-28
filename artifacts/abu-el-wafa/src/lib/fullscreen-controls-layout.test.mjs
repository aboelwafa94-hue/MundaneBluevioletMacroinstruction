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
  assert.match(workspaceSource, /const \[isFullscreen, setIsFullscreen\] = useState\(\(\) => !!document\.fullscreenElement\)/);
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
