import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_WHITEBOARD_DISPLAY,
  normalizeWhiteboardDisplayOverrides,
  normalizeWhiteboardFileSettingsOverrides,
  patchWhiteboardDisplayOverrides,
  patchWhiteboardFileSettingsOverrides,
  resolveWhiteboardDisplaySettings,
  whiteboardDisplaySettingsKey,
} from './whiteboard-state';
import {
  DEFAULT_SCROLL_SETTINGS,
  DEFAULT_WHITEBOARD_SCROLL_SETTINGS,
  SCROLL_SETTINGS_KEY,
  WHITEBOARD_SCROLL_SETTINGS_KEY,
  normalizeScrollSettings,
  scrollGain,
  scrollSettingsForLayer,
} from './scroll-settings';

test('whiteboard defaults are fullscreen and file overrides inherit app defaults', () => {
  assert.equal(DEFAULT_WHITEBOARD_DISPLAY.displayMode, 'full-screen');
  const appDefaults = { ...DEFAULT_WHITEBOARD_DISPLAY, orientation: 'landscape' as const };
  const fileOverrides = normalizeWhiteboardDisplayOverrides({
    version: 2,
    overrides: { displayMode: 'stretch' },
  });
  assert.deepEqual(resolveWhiteboardDisplaySettings(appDefaults, fileOverrides), {
    orientation: 'landscape',
    displayMode: 'stretch',
    scrollAxis: 'vertical',
  });
  assert.deepEqual(
    patchWhiteboardDisplayOverrides(fileOverrides, { displayMode: 'full-screen' }, appDefaults),
    {},
    'choosing the app default removes that file-specific override',
  );
  assert.deepEqual(
    normalizeWhiteboardDisplayOverrides({ orientation: 'landscape', displayMode: 'fit-page', scrollAxis: 'vertical' }),
    { orientation: 'landscape' },
    'legacy automatically persisted defaults inherit the new app defaults',
  );
  assert.equal(whiteboardDisplaySettingsKey('doc-a'), 'aew:whiteboard-display:doc-a');
});

test('whiteboard file overrides cover background, ruled lines, and scroll preferences', () => {
  const defaults = {
    ...DEFAULT_WHITEBOARD_DISPLAY,
    background: 'light' as const,
    customColor: '#ffffff',
    ruled: false,
    lineSpacing: 32,
    lineColor: '#c4d5df',
    scroll: { preset: 'normal' as const, sensitivity: 100 },
  };
  const saved = normalizeWhiteboardFileSettingsOverrides({
    version: 2,
    overrides: {
      background: 'dark',
      ruled: true,
      lineSpacing: 48,
      scroll: { preset: 'fast', sensitivity: 145 },
    },
  });
  assert.deepEqual(saved, {
    background: 'dark',
    ruled: true,
    lineSpacing: 48,
    scroll: { preset: 'fast', sensitivity: 145 },
  });
  assert.deepEqual(
    patchWhiteboardFileSettingsOverrides(saved, {
      background: 'light',
      ruled: false,
      lineSpacing: 32,
      scroll: { preset: 'normal', sensitivity: 100 },
    }, defaults),
    {},
    'returning every changed setting to its app default clears the file override',
  );
});

test('whiteboard scrolling has independent local settings and does not alter PDF scroll gain', () => {
  assert.notEqual(WHITEBOARD_SCROLL_SETTINGS_KEY, SCROLL_SETTINGS_KEY);
  assert.deepEqual(normalizeScrollSettings({}, DEFAULT_WHITEBOARD_SCROLL_SETTINGS), DEFAULT_WHITEBOARD_SCROLL_SETTINGS);

  const pdf = { ...DEFAULT_SCROLL_SETTINGS, preset: 'turbo' as const, sensitivity: 170 };
  const board = { ...DEFAULT_WHITEBOARD_SCROLL_SETTINGS, preset: 'slow' as const, sensitivity: 75 };
  assert.equal(scrollSettingsForLayer('page', pdf, board), pdf);
  assert.equal(scrollSettingsForLayer('board', pdf, board), board);
  assert.notEqual(scrollGain(scrollSettingsForLayer('page', pdf, board)), scrollGain(scrollSettingsForLayer('board', pdf, board)));
});

test('whiteboard settings are reachable in the workspace bar and apply to the board surface only', async () => {
  const [workspace, menu, settings, scrollSettings, css] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/whiteboard-settings-menu.tsx', import.meta.url), 'utf8'),
    readFile(new URL('./settings.tsx', import.meta.url), 'utf8'),
    readFile(new URL('./scroll-settings.ts', import.meta.url), 'utf8'),
    readFile(new URL('../index.css', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /layer === 'board' && \(/);
  assert.match(workspace, /onOrientationChange=\{changeWhiteboardOrientation\}/);
  assert.match(workspace, /onDisplayModeChange=\{changeWhiteboardDisplayMode\}/);
  assert.match(workspace, /if \(nextLayer === 'board' && !document\.fullscreenElement\) toggleFullscreen\(\)/);
  assert.match(workspace, /resolveWhiteboardDisplaySettings\(globalWhiteboardDisplay, whiteboardDisplayOverrides\)/);
  assert.match(workspace, /onResetFileSettings=\{resetWhiteboardSettingsForDocument\}/);
  assert.match(workspace, /if \(layer === 'board' && !isFs\) toggleFullscreen\(\)/);
  assert.match(workspace, /whiteboardDisplay\.displayMode === 'stretch' \? null : 'page'/);
  assert.match(workspace, /if \(layer === 'board'\) \{\s*applyFitMode\('page'\)/);
  assert.match(workspace, /onSourcePageChange=\{\(sourcePage\) => updateBoardSourceReference\(page, sourcePage\)\}/);
  assert.match(workspace, /<WhiteboardExportDialog/);
  assert.match(workspace, /layerViews: nextViews/);
  assert.match(workspace, /if \(!meta \|\| layer !== 'page'\) return/);
  assert.match(menu, /data-testid=\{`whiteboard-orientation-\$\{choice\.value\}`\}/);
  assert.match(menu, /data-testid=\{`whiteboard-display-\$\{choice\.value\}`\}/);
  assert.match(menu, /data-testid="button-whiteboard-app-settings"/);
  assert.match(menu, /data-testid="whiteboard-source-page"/);
  assert.match(menu, /data-testid="button-whiteboard-export"/);
  assert.match(workspace, /useInputMode\(\s*\(factor\) => pinchZoomRef\.current\(factor\),\s*activeScrollSettings/);
  assert.match(menu, /data-testid="whiteboard-custom-color"/);
  assert.match(menu, /data-testid="whiteboard-ruled-toggle"/);
  assert.match(menu, /data-testid="whiteboard-line-spacing"/);
  assert.match(menu, /data-testid="whiteboard-line-color"/);
  assert.match(menu, /data-testid={`whiteboard-scroll-\$\{preset\.value\}`}/);
  assert.match(settings, /boardRuled: false/);
  assert.match(settings, /boardLineSpacing: 32/);
  assert.match(settings, /whiteboardDisplay: \{ \.\.\.DEFAULT_WHITEBOARD_DISPLAY \}/);
  assert.match(scrollSettings, /WHITEBOARD_SCROLL_SETTINGS_KEY/);
  assert.match(css, /\.whiteboard-surface\.is-ruled/);
});

test('fullscreen page navigation and mode controls share one persisted collapsible bar', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const BOTTOM_STATUS_KEY = 'aew:bottom-status-collapsed'/);
  assert.match(workspace, /data-testid="fullscreen-reader-controls"/);
  assert.match(workspace, /data-testid="fullscreen-page-controls" data-collapsed=\{readerControls\.collapsed \? 'true' : 'false'\}/);
  assert.match(workspace, /data-testid="fullscreen-mode-status"/);
  assert.match(workspace, /testId="button-reader-controls-toggle"/);
   assert.match(workspace, /className="size-12 min-h-12 min-w-12 touch-manipulation/);
   assert.match(workspace, /safe-area-inset-bottom/);
   assert.match(workspace, /safe-area-inset-left/);
  assert.match(workspace, /absolute bottom-3 left-3/);
   assert.match(workspace, /data-testid="fullscreen-page-counter" dir="ltr" className="pointer-events-auto absolute bottom-3 right-3/);
   assert.match(workspace, /data-testid="button-fullscreen-zoom-in"/);
   assert.match(workspace, /data-testid="button-fullscreen-zoom-out"/);
   assert.match(workspace, /data-testid="button-fullscreen-fit-page"/);
   assert.match(workspace, /<ZoomIn className="size-5" \/>/);
   assert.match(workspace, /<ZoomOut className="size-5" \/>/);
   assert.match(workspace, /grid size-12 shrink-0 touch-manipulation place-items-center rounded-full text-white/);
   assert.match(workspace, /<StretchHorizontal className="size-5" \/>/);
  assert.match(workspace, /input-fullscreen-page-counter/);
  assert.match(workspace, /button-fullscreen-page-counter-submit/);
  assert.match(workspace, /const requestedPage = Number\.parseInt\(fullscreenCounterValue, 10\)/);
  assert.match(workspace, /testId="button-toggle-whiteboard"/);
  assert.match(workspace, /testId="button-open-calculator"/);
   assert.match(workspace, /pageSettingsTestId="button-open-page-settings-fullscreen"/);
  assert.doesNotMatch(workspace, /fullscreen-collapsed-page/);
  assert.match(workspace, /!readerControls\.collapsed && \(\s*<>/);
  assert.match(workspace, /!isFs && pageSettings\.pageNumberPosition !== 'hidden' && layout/);
  assert.doesNotMatch(workspace, /bottomStatusCollapsed/);
});
