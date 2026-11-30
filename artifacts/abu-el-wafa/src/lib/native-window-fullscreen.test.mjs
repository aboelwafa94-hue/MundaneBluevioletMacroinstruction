import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('fullscreen change mirrors onto the native Windows window', () => {
  const helper = read('./native-window-fullscreen.ts');
  assert.match(helper, /isWindowsDesktopRuntime\(\)/);
  assert.match(helper, /getCurrentWindow\(\)\.setFullscreen\(on\)/);
  const workspace = read('../pages/workspace.tsx');
  assert.match(workspace, /syncNativeWindowFullscreen\(on\)/);
  assert.match(workspace, /import \{ syncNativeWindowFullscreen \}/);
});

test('main window capability grants set-fullscreen', () => {
  const cap = JSON.parse(read('../../src-tauri/capabilities/default.json'));
  assert.ok(cap.permissions.includes('core:window:allow-set-fullscreen'));
  assert.ok(cap.windows.includes('main'));
});
