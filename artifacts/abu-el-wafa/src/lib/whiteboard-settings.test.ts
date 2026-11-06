import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_SCROLL_SETTINGS,
  DEFAULT_WHITEBOARD_SCROLL_SETTINGS,
  SCROLL_SETTINGS_KEY,
  WHITEBOARD_SCROLL_SETTINGS_KEY,
  normalizeScrollSettings,
  scrollGain,
  scrollSettingsForLayer,
} from './scroll-settings';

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
  assert.match(workspace, /layer === 'board' && <WhiteboardSettingsMenu \/>/);
  assert.match(workspace, /useInputMode\(\s*\(factor\) => pinchZoomRef\.current\(factor\),\s*activeScrollSettings/);
  assert.match(menu, /data-testid="whiteboard-custom-color"/);
  assert.match(menu, /data-testid="whiteboard-ruled-toggle"/);
  assert.match(menu, /data-testid="whiteboard-line-spacing"/);
  assert.match(menu, /data-testid="whiteboard-line-color"/);
  assert.match(menu, /data-testid={`whiteboard-scroll-\$\{preset\.value\}`}/);
  assert.match(settings, /boardRuled: false/);
  assert.match(settings, /boardLineSpacing: 32/);
  assert.match(scrollSettings, /WHITEBOARD_SCROLL_SETTINGS_KEY/);
  assert.match(css, /\.whiteboard-surface\.is-ruled/);
});
