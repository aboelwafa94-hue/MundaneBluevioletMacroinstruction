import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rust = readFileSync(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
const win = readFileSync(new URL('../components/desktop-drawing-overlay-window.tsx', import.meta.url), 'utf8');
const bar = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');

test('Rust captures the display with GDI, no extra crate, and hides overlay windows from the capture', () => {
  assert.match(rust, /async fn desktop_overlay_capture_screen/);
  assert.match(rust, /BitBlt/);
  assert.match(rust, /WDA_EXCLUDEFROMCAPTURE: u32 = 0x11/);
  assert.match(rust, /"overlay-save-screen" => send_overlay_command\(&app, &runtime, "export-screen-png", false\)/);
  assert.match(rust, /desktop_overlay_capture_screen,\n/);
});

test('overlay window composes the screenshot with the drawing only when the overlay was excluded', () => {
  assert.match(win, /command === 'export-screen-png'/);
  assert.match(win, /shot\.drawingExcluded && drawingVisible/);
  assert.match(win, /-screen\.png/);
});

test('system bar overflow menu has screen+drawing, drawing-only and JSON', () => {
  for (const id of ['overlay-save-screen', 'overlay-export', 'overlay-save', 'overlay-more']) assert.ok(bar.includes(id), id);
});

test('system bar follows the app theme', async () => {
  const { readSystemBarTheme } = await import('./system-bar-theme.ts');
  const store = (value) => ({ getItem: () => value });
  assert.equal(readSystemBarTheme(store(JSON.stringify({ themePreference: 'light' }))), 'light');
  assert.equal(readSystemBarTheme(store(JSON.stringify({ themePreference: 'dark', theme: 'light' }))), 'dark');
  assert.equal(readSystemBarTheme(store(JSON.stringify({ themePreference: 'system' })), () => true), 'light');
  assert.equal(readSystemBarTheme(store(JSON.stringify({ themePreference: 'system' })), () => false), 'dark');
  assert.equal(readSystemBarTheme(store('not json')), 'dark');
  assert.match(bar, /data-bar-theme=\{theme\}/);
});
