import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, normalizeSystemControlBarSettings,
  constrainSystemControlBarWindowSize, systemControlBarStartingPosition,
  systemControlBarWindowSize, SYSTEM_CONTROL_BAR_ACTIONS,
} from './system-control-bar';

test('System Control Bar settings clamp visual preferences and preserve optional drag position', () => {
  assert.deepEqual(normalizeSystemControlBarSettings({
    enabled: false, edge: 'right', size: 100, opacity: 5, draggable: false,
    autoHide: false, alwaysOnTop: false, x: 140, y: 260,
  }), {
    enabled: false, edge: 'right', size: 72, opacity: 25, draggable: false,
    autoHide: false, alwaysOnTop: false, x: 140, y: 260,
    actions: [...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.actions],
  });
  assert.deepEqual(normalizeSystemControlBarSettings({ size: -2, x: -1, y: 'bad' }), {
    ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS,
    size: 42,
    x: 0,
  });
});

test('the saved edge, not an old absolute x-coordinate, controls which side the Windows bar docks to', async () => {
  const bar = await readFile(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(bar, /const side: SystemBarDockSide = saved\.edge === 'left' \? 'left' : 'right'/);
  assert.match(bar, /resolveSystemBarScreenBounds\(monitors, activeMonitor, preferredPosition\)/);
  assert.match(bar, /scaleFactor: bounds\.scaleFactor/);
});

test('the Windows logo stays visible over white PDFs without a decorative glow', async () => {
  const bar = await readFile(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(bar, /function WindowsLogo[\s\S]*?<svg/);
  const logoButton = bar.match(/data-testid="button-system-bar-logo"([\s\S]*?)<\/button>/)?.[1];
  assert.ok(logoButton, 'Windows logo button should remain available');
  assert.match(logoButton, /bg-slate-950\/90/);
  assert.match(logoButton, /text-white/);
  assert.doesNotMatch(logoButton, /bg-gradient|shadow-|ring-/);
});

test('normal and fullscreen PDF use the full reader width under the separate Windows system bar', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const insets: ToolbarReaderInsets = floatingBarInsets/);
  assert.doesNotMatch(workspace, /withSystemBarInset|SYSTEM_CONTROL_BAR_KEY/);
});

test('collapsed System Control Bar remains a compact arrow, while its expanded window fits the tools', () => {
  const collapsed = systemControlBarWindowSize(DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, false);
  const expanded = systemControlBarWindowSize(DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, true);
  const overlayControls = systemControlBarWindowSize(DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, true, true);
  assert.deepEqual(collapsed, { width: 74, height: 118 });
  assert.equal(expanded.width, 175.5);
  assert.equal(expanded.height, 524);
  assert.equal(overlayControls.height, 974);
  assert.ok(expanded.height > collapsed.height);
  assert.deepEqual(systemControlBarWindowSize({ ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, edge: 'top' }, false), { width: 118, height: 74 });
  assert.deepEqual(systemControlBarWindowSize({ ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, edge: 'bottom' }, false), { width: 118, height: 74 });
  assert.deepEqual(systemControlBarWindowSize({ ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, edge: 'top' }, true), { width: 566, height: 188 });
  assert.deepEqual(constrainSystemControlBarWindowSize({ width: 566, height: 904 }, 800, 600), { width: 566, height: 584 });
  assert.deepEqual(systemControlBarStartingPosition(DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, 1200, 800), { x: 8, y: 341 });
  assert.deepEqual(systemControlBarStartingPosition({ ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, edge: 'right' }, 1200, 800), { x: 1118, y: 341 });
  assert.deepEqual(systemControlBarStartingPosition({ ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, edge: 'top' }, 1200, 800), { x: 541, y: 8 });
  assert.deepEqual(systemControlBarStartingPosition({ ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, edge: 'bottom' }, 1200, 800), { x: 541, y: 718 });
});

test('System Control Bar custom actions are deduplicated, removable, and limited to supported commands', () => {
  assert.deepEqual(normalizeSystemControlBarSettings({
    actions: ['desktop', 'desktop', 'unknown', 'restore'],
  }).actions, ['desktop', 'restore']);
  assert.deepEqual(normalizeSystemControlBarSettings({ actions: [] }).actions, []);
  for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
    assert.equal(normalizeSystemControlBarSettings({ edge }).edge, edge);
  }
});

test('Windows System Control Bar uses a separate transparent native window and real OS shortcuts', async () => {
  const native = await readFile(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
  const window = await readFile(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(native, /WebviewUrl::App\("system-control-bar\.html"\.into\(\)\)/);
  assert.match(native, /\.transparent\(true\)[\s\S]*?\.always_on_top\(true\)[\s\S]*?\.skip_taskbar\(true\)/);
  for (const { id: action } of SYSTEM_CONTROL_BAR_ACTIONS) {
    assert.match(window, /const has = \(id: SystemControlBarAction\) => settings\.actions\.includes\(id\)/);
    if (action !== 'desktop-overlay') assert.match(native, new RegExp(`"${action}"`));
  }
  assert.match(window, /desktop-overlay/);
  assert.match(native, /SendInput/);
});

test('System Control Bar settings are discoverable, locally editable, and keep a movable collapsed handle', async () => {
  const settings = await readFile(new URL('../components/system-control-bar-settings.tsx', import.meta.url), 'utf8');
  const center = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  const window = await readFile(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  for (const edge of ['left', 'right', 'top', 'bottom']) assert.match(settings, new RegExp(`<option value="${edge}">`));
  assert.match(center, /id: 'system-control-bar'/);
  assert.match(center, /id: 'system-control-bar-settings', categoryId: 'system-control-bar'/);
  assert.match(center, /button-open-system-control-bar-settings/);
  assert.match(settings, /toggle-system-bar-action-\$\{id\}/);
  assert.match(window, /const has = \(id: SystemControlBarAction\) => settings\.actions\.includes\(id\)/);
  assert.doesNotMatch(window, /button-system-bar-drag-handle|button-system-bar-collapse/);
  assert.match(window, /onPointerDown=\{beginDrag\}/);
  assert.match(settings, /if \(!supported\) return/);
  assert.doesNotMatch(settings, /disabled=\{!supported\}/);
});

test('desktop overlay uses the annotation engine and releases underlying input in interaction mode', async () => {
  const native = await readFile(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
  const overlay = await readFile(new URL('../components/desktop-drawing-overlay-window.tsx', import.meta.url), 'utf8');
  const controls = await readFile(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(native, /available_monitors/);
  assert.match(native, /set_ignore_cursor_events\(mode != "drawing" \|\| !visible\)/);
  assert.match(native, /"overlay-draw"[\s\S]*?"overlay-interact"/);
  assert.match(overlay, /<AnnotationLayer/);
  assert.match(overlay, /saveDesktopOverlayAnnotations/);
  assert.match(overlay, /exportOverlayPng/);
  assert.match(overlay, /desktop-overlay-tool-settings/);
  assert.match(controls, /id: 'overlay-mode'/);
  // Tool settings are now emitted by the overlay window from the app bar; the system bar no longer edits tools.
  assert.doesNotMatch(controls, /desktop-overlay-tool-settings/);
  assert.match(controls, /id: 'overlay-clear'/);
  assert.match(controls, /id: 'overlay-undo'/);
  assert.match(controls, /id: 'overlay-redo'/);
});
