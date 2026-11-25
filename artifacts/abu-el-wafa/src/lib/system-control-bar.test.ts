import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, normalizeSystemControlBarSettings,
  systemControlBarWindowSize,
} from './system-control-bar';

test('System Control Bar settings clamp visual preferences and preserve optional drag position', () => {
  assert.deepEqual(normalizeSystemControlBarSettings({
    enabled: false, edge: 'right', size: 100, opacity: 5, draggable: false,
    autoHide: false, alwaysOnTop: false, x: 140, y: 260,
  }), {
    enabled: false, edge: 'right', size: 72, opacity: 25, draggable: false,
    autoHide: false, alwaysOnTop: false, x: 140, y: 260,
  });
  assert.deepEqual(normalizeSystemControlBarSettings({ size: -2, x: -1, y: 'bad' }), {
    ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS,
    size: 42,
    x: 0,
  });
});

test('collapsed System Control Bar remains a compact arrow, while its expanded window fits the tools', () => {
  const collapsed = systemControlBarWindowSize(DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, false);
  const expanded = systemControlBarWindowSize(DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS, true);
  assert.deepEqual(collapsed, { width: 74, height: 74 });
  assert.equal(expanded.width, 167.4);
  assert.equal(expanded.height, 380);
  assert.ok(expanded.height > collapsed.height);
});

test('Windows System Control Bar uses a separate transparent native window and real OS shortcuts', async () => {
  const native = await readFile(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
  const window = await readFile(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
  assert.match(native, /WebviewUrl::App\("system-control-bar\.html"\.into\(\)\)/);
  assert.match(native, /\.transparent\(true\)[\s\S]*?\.always_on_top\(true\)[\s\S]*?\.skip_taskbar\(true\)/);
  for (const action of ['desktop', 'start-menu', 'recent-apps', 'switch-app', 'minimize', 'restore']) {
    assert.match(window, new RegExp(`action: '${action}'`));
    assert.match(native, new RegExp(`"${action}"`));
  }
  assert.match(native, /SendInput/);
});
