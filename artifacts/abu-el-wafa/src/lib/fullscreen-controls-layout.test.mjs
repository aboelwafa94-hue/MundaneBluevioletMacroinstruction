import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const workspaceSource = readFileSync(
  fileURLToPath(new URL('../pages/workspace.tsx', import.meta.url)),
  'utf8',
);

test('fullscreen file, back, teacher, and geometry controls share one responsive row', () => {
  const groupStart = workspaceSource.indexOf('<div data-testid="fullscreen-top-utility-controls"');
  const groupEnd = workspaceSource.indexOf('\n          </div>\n        )}', groupStart);
  const controlGroup = groupStart >= 0 && groupEnd >= 0
    ? workspaceSource.slice(groupStart, groupEnd)
    : null;

  assert.ok(controlGroup, 'expected a shared fullscreen utility-control group');
  for (const testId of [
    'button-fullscreen-files',
    'button-fullscreen-back-library',
    'button-open-teacher-tools-fullscreen',
    'button-geometry-tools-fullscreen',
  ]) {
    assert.ok(controlGroup.includes(`data-testid="${testId}"`), `${testId} must be in the shared group`);
  }
  assert.match(controlGroup, /absolute left-3 top-3[\s\S]*flex-wrap/);
  assert.match(controlGroup, /max-w-\[calc\(100vw-8rem\)\][\s\S]*gap-2/);
  assert.match(controlGroup, /File navigation[\s\S]*items-center gap-1\.5/);
  assert.match(workspaceSource, /data-testid="fullscreen-floating-actions"[^]*absolute right-3 z-\[90\][\s\S]*isFullscreen \? 'top-3' : 'top-14'/);
  assert.equal(
    (workspaceSource.match(/data-testid="button-open-teacher-tools-fullscreen"/g) ?? []).length,
    1,
    'teacher tools must not be rendered as a second overlapping fullscreen button',
  );
  assert.equal(
    (workspaceSource.match(/data-testid="button-geometry-tools-fullscreen"/g) ?? []).length,
    1,
    'geometry tools must not be rendered as a second overlapping fullscreen button',
  );
});

test('fullscreen toggle stays at the upper-right to enter and exit', () => {
  const control = workspaceSource.match(
    /<button type="button" data-testid="button-fullscreen-toggle-pinned"[\s\S]*?<\/button>/,
  )?.[0];

  assert.ok(control, 'expected a persistent fullscreen exit button');
  assert.match(control, /absolute right-3 top-3/);
  assert.match(control, /z-\[90\]/, 'fullscreen toggle must sit above edge-swipe hit regions');
  assert.match(control, /right: 'max\(1\.5rem, env\(safe-area-inset-right, 0px\)\)'/);
  assert.match(control, /androidAutoInputRouting\s*\?\s*'max\(2\.75rem, env\(safe-area-inset-top, 0px\)\)'/);
  assert.match(control, /size-10 touch-manipulation/);
  assert.match(control, /data-testid="fullscreen-exit-expanded-hit-area" className="absolute -inset-2/);
  assert.match(control, /onClick=\{toggleFullscreen\}/);
  assert.match(control, /isFs \? <Minimize2 className="relative z-10 size-4" \/> : <Maximize2 className="relative z-10 size-4" \/>/);
  assert.match(workspaceSource, /\{shortcutOwner && !hidePinnedFullscreenExit && \(\s*<button type="button" data-testid="button-fullscreen-toggle-pinned"/);
  assert.match(workspaceSource, /data-testid="workspace-floating-toolbar-host"[\s\S]*?style=\{\{ top: 0 \}\}/);
});

test('floating hidden mode keeps one fullscreen toggle available in normal and fullscreen states', () => {
  assert.match(
    workspaceSource,
    /layout\.mode === 'floating' && layout\.secondaryId && layout\.floating\.hidden && \(\s*<div data-testid="fullscreen-floating-actions"/,
  );
  assert.match(workspaceSource, /data-testid="button-primary-pdf-fullscreen"[\s\S]*?onClick=\{\(\) => window\.dispatchEvent\(new Event\('aew:toggle-primary-pdf-fullscreen'\)\)\}/);
  assert.match(workspaceSource, /hidePinnedFullscreenExit=\{layout\.mode === 'floating' && !!layout\.secondaryId && layout\.floating\.hidden && pane === 'primary'\}/);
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
  assert.match(workspaceSource, /button-primary-pdf-fullscreen-from-floating[\s\S]*?aria-pressed=\{isFullscreen\}[\s\S]*?aew:toggle-primary-pdf-fullscreen/);
  assert.match(workspaceSource, /button-primary-pdf-fullscreen[\s\S]*?aria-pressed=\{isFullscreen\}/);
  assert.match(workspaceSource, /document\.exitFullscreen\(\)\.catch\(\(\) => undefined\)/);
});
