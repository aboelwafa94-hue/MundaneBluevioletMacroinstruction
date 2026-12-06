import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampSystemBarPosition, constrainSystemBarSize, resolveSystemBarScreenBounds, snapSystemBarToEdge,
  systemBarCompactSize, systemBarMonitorBounds, systemBarMonitorAtPoint, SYSTEM_BAR_BAR_WIDTH_PX,
} from './system-bar-compact';

test('collapsed forms are small and the expanded bar grows with its buttons', () => {
  assert.deepEqual(systemBarCompactSize('logo', 9, true), { width: 56, height: 56 });
  assert.ok(systemBarCompactSize('tab', 9, true).width <= 20);
  const short = systemBarCompactSize('bar', 5, false);
  const long = systemBarCompactSize('bar', 10, true);
  assert.ok(long.height > short.height);
  assert.ok(long.height < 720, 'full bar fits a 720px-tall screen');
});

test('snap pins to the nearest edge and clamps vertically', () => {
  const bounds = { x: 0, y: 0, width: 1920, height: 1040, scaleFactor: 1 };
  const size = { width: 56, height: 56 };
  assert.deepEqual(snapSystemBarToEdge('left', 300, size, bounds), { x: 0, y: 300 });
  assert.deepEqual(snapSystemBarToEdge('right', 300, size, bounds), { x: 1864, y: 300 });
  assert.equal(snapSystemBarToEdge('right', 5000, size, bounds).y, 984);
  assert.equal(snapSystemBarToEdge('left', -50, size, bounds).y, 0);
});

test('monitor physical bounds convert to the logical coordinates used by Tauri windows', () => {
  const bounds = systemBarMonitorBounds({
    position: { x: 1280, y: -180 }, size: { width: 2560, height: 2160 }, scaleFactor: 2,
  });
  assert.deepEqual(bounds, { x: 640, y: -90, width: 1280, height: 1080, scaleFactor: 2 });
  assert.deepEqual(snapSystemBarToEdge('right', 220, { width: 52, height: 300 }, bounds), { x: 1868, y: 220 });
});

import { readFileSync } from 'node:fs';

test('the collapsed Windows button stays fully visible and flush against either edge', () => {
  const bounds = { x: 0, y: 0, width: 1920, height: 1040, scaleFactor: 1 };
  const size = { width: 56, height: 56 };
  assert.deepEqual(snapSystemBarToEdge('left', 300, size, bounds), { x: 0, y: 300 });
  assert.deepEqual(snapSystemBarToEdge('right', 300, size, bounds), { x: 1864, y: 300 });
  assert.deepEqual(snapSystemBarToEdge('right', 300, { width: 56, height: 400 }, bounds), { x: 1864, y: 300 });
});

test('saved coordinates that are no longer on a display fall back to the native current monitor', () => {
  const current = { position: { x: 0, y: 0 }, size: { width: 1920, height: 1080 }, scaleFactor: 1 };
  const other = { position: { x: 1920, y: 0 }, size: { width: 2560, height: 1440 }, scaleFactor: 1.25 };
  const displays = [current, other];
  assert.deepEqual(
    resolveSystemBarScreenBounds(displays, current, { x: 1700, y: 300 }),
    systemBarMonitorBounds(current),
  );
  assert.deepEqual(
    resolveSystemBarScreenBounds(displays, current, { x: 2200, y: 300 }),
    systemBarMonitorBounds(other),
  );
  assert.deepEqual(snapSystemBarToEdge('left', 300, { width: 56, height: 56 }, systemBarMonitorBounds(current)), { x: 0, y: 300 });
});

test('small displays constrain both the whole window and stale drag coordinates', () => {
  const bounds = { x: -480, y: -120, width: 360, height: 240, scaleFactor: 1.25 };
  assert.deepEqual(constrainSystemBarSize({ width: 600, height: 700 }, bounds), { width: 360, height: 240 });
  assert.deepEqual(snapSystemBarToEdge('right', 900, { width: 600, height: 700 }, bounds), { x: -480, y: -120 });
  assert.deepEqual(clampSystemBarPosition({ x: 5000, y: -500 }, { width: 56, height: 80 }, bounds), { x: -176, y: -120 });
  assert.deepEqual(systemBarMonitorAtPoint([bounds], { x: -300, y: -40 }), bounds);
  assert.equal(systemBarMonitorAtPoint([bounds], { x: -500, y: -40 }), null);
});

test('the open system bar folds back after idle time and its monitor-aware layout stays wired', () => {
  const src = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(src, /BAR_IDLE_COLLAPSE_MS/);
  assert.match(src, /if \(!expanded \|\| menuOpen\) return;/);
  assert.match(src, /availableMonitors\(\)/);
  assert.match(src, /currentMonitor\(\)/);
  assert.match(src, /onScaleChanged\(relayoutForDisplay\)/);
  assert.doesNotMatch(src, /window\.screen\.(?:width|availHeight)/);
  const native = readFileSync(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
  assert.match(native, /clamp_system_bar_window_to_monitor/);
  assert.match(native, /Position::Physical\(PhysicalPosition/);
});

test('touching the main window or leaving the bar folds the open bar back', () => {
  const bar = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(bar, /listen\('system-bar-collapse', \(\) => \{ setExpanded\(false\); setMenuOpen\(false\); \}\)/);
  assert.match(bar, /const onBlur = \(\) => \{ setExpanded\(false\); setMenuOpen\(false\); \};/);
  assert.match(app, /emit\('system-bar-collapse'\)/);
  assert.match(app, /<SystemControlBarAutoFold \/>/);
});

test('the open bar drags vertically only', () => {
  const bar = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(bar, /x: mode === 'bar' \? start\.windowX : start\.windowX \+ dx/);
});

test('the open bar is only as wide as its icon column, so it sits flush on the screen edge', () => {
  assert.equal(SYSTEM_BAR_BAR_WIDTH_PX, 52);
  assert.equal(systemBarCompactSize('bar', 7, false).width, SYSTEM_BAR_BAR_WIDTH_PX);
  assert.equal(systemBarCompactSize('bar', 7, true).width, SYSTEM_BAR_BAR_WIDTH_PX);
  const src = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(src, /w-\[52px\] shrink-0 cursor-grab/);
});

test('the bar window never shows a scrollbar', () => {
  const src = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(src, /document\.documentElement\.style\.overflow = 'hidden'/);
  assert.match(src, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(src, /document\.body\.style\.overflow = ''/);
});

test('the Windows system bar overlays the reader without reserving blank space', () => {
  const ws = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(ws, /const insets: ToolbarReaderInsets = floatingBarInsets/);
  assert.doesNotMatch(ws, /withSystemBarInset/);
});
