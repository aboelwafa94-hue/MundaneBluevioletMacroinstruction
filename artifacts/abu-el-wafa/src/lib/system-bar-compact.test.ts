import assert from 'node:assert/strict';
import test from 'node:test';
import { snapSystemBarToEdge, systemBarCompactSize, SYSTEM_BAR_BAR_WIDTH_PX, systemBarScreenWidth } from './system-bar-compact';
import { SYSTEM_BAR_DOCKED_WIDTH_PX, withSystemBarInset } from './system-control-bar';

test('collapsed forms are small and the expanded bar grows with its buttons', () => {
  assert.deepEqual(systemBarCompactSize('logo', 9, true), { width: 56, height: 56 });
  assert.ok(systemBarCompactSize('tab', 9, true).width <= 20);
  const short = systemBarCompactSize('bar', 5, false);
  const long = systemBarCompactSize('bar', 10, true);
  assert.ok(long.height > short.height);
  assert.ok(long.height < 720, 'full bar fits a 720px-tall screen');
});

test('snap pins to the nearest edge and clamps vertically', () => {
  const bounds = { width: 1920, height: 1040 };
  const size = { width: 56, height: 56 };
  assert.deepEqual(snapSystemBarToEdge('left', 300, size, bounds), { x: 0, y: 300 });
  assert.deepEqual(snapSystemBarToEdge('right', 300, size, bounds), { x: 1864, y: 300 });
  assert.equal(snapSystemBarToEdge('right', 5000, size, bounds).y, 984);
  assert.equal(snapSystemBarToEdge('left', -50, size, bounds).y, 0);
});

test('right-edge docking uses the full monitor width rather than the taskbar work area', () => {
  const width = systemBarScreenWidth({ width: 1024, availWidth: 980 });
  assert.equal(width, 1024);
  assert.deepEqual(snapSystemBarToEdge('right', 220, { width: 52, height: 300 }, { width, height: 576 }), { x: 972, y: 220 });
});

import { readFileSync } from 'node:fs';
import { systemBarHiddenPixels } from './system-bar-compact';

test('the round Windows button tucks half into either edge, the open bar stays fully visible', () => {
  const bounds = { width: 1920, height: 1040 };
  const size = { width: 56, height: 56 };
  const hidden = systemBarHiddenPixels('logo');
  assert.equal(hidden, 24);
  assert.deepEqual(snapSystemBarToEdge('left', 300, size, bounds, hidden), { x: -24, y: 300 });
  assert.deepEqual(snapSystemBarToEdge('right', 300, size, bounds, hidden), { x: 1888, y: 300 });
  assert.equal(systemBarHiddenPixels('bar'), 0);
  assert.equal(systemBarHiddenPixels('tab'), 0);
  assert.deepEqual(snapSystemBarToEdge('right', 300, { width: 56, height: 400 }, bounds, 0), { x: 1864, y: 300 });
});

test('the open system bar folds back after idle time and its tuck is wired into layout and drop', () => {
  const src = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(src, /BAR_IDLE_COLLAPSE_MS/);
  assert.match(src, /if \(!expanded \|\| menuOpen\) return;/);
  assert.match(src, /systemBarHiddenPixels\(mode\)\)\.catch/);
  assert.match(src, /height: window\.screen\.availHeight \}, systemBarHiddenPixels\(mode\)\)/);
});

test('touching the main window or leaving the bar folds the open bar back', () => {
  const bar = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(bar, /listen\('system-bar-collapse'/);
  assert.match(bar, /addEventListener\('blur', onBlur\)/);
  assert.match(app, /emit\('system-bar-collapse'\)/);
  assert.match(app, /<SystemControlBarAutoFold \/>/);
});

test('the open bar drags vertically only', () => {
  const bar = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(bar, /const x = mode === 'bar' \? start\.windowX :/);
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

test('normal reader reserves the docked Windows bar while fullscreen uses the whole viewport', () => {
  assert.equal(SYSTEM_BAR_DOCKED_WIDTH_PX, SYSTEM_BAR_BAR_WIDTH_PX);
  const insets = { top: 0, right: 0, bottom: 0, left: 8 };
  // Outside the Windows desktop runtime the bar does not exist, so the reader is untouched.
  assert.deepEqual(withSystemBarInset(insets), insets);
  const ws = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(ws, /const insets: ToolbarReaderInsets = isFs \? floatingBarInsets : withSystemBarInset\(floatingBarInsets\)/);
  const bar = readFileSync(new URL('./system-control-bar.ts', import.meta.url), 'utf8');
  assert.match(bar, /right: Math\.max\(insets\.right, SYSTEM_BAR_DOCKED_WIDTH_PX\)/);
  assert.match(bar, /left: Math\.max\(insets\.left, SYSTEM_BAR_DOCKED_WIDTH_PX\)/);
});
