import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('fullscreen change mirrors onto the native Windows window', () => {
  const helper = read('./native-window-fullscreen.ts');
  assert.match(helper, /isWindowsDesktopRuntime\(\)/);
  assert.match(helper, /getCurrentWindow\(\)\.setFullscreen\(on\)/);
  assert.match(helper, /if \(!isAndroidTauriRuntime\(\)\) return/);
  assert.match(helper, /setWorkspaceFullscreen\?\.\(on\)/);
  const workspace = read('../pages/workspace.tsx');
  assert.match(workspace, /syncNativeWindowFullscreen\(on\)/);
  assert.match(workspace, /import \{ syncNativeWindowFullscreen \}/);
  assert.match(workspace, /if \(isAndroidAppRuntime\(isTauri\(\)\)\) \{\s*setSoftFullscreen\(true\);\s*syncNativeWindowFullscreen\(true\);/);
});

test('main window capability grants set-fullscreen', () => {
  const cap = JSON.parse(read('../../src-tauri/capabilities/default.json'));
  assert.ok(cap.permissions.includes('core:window:allow-set-fullscreen'));
  assert.ok(cap.windows.includes('main'));
});

test('Android fullscreen hides both system bars and lets Android show them transiently by swipe', () => {
  const activity = read('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/MainActivity.kt');
  const bridge = read('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfTransferBridge.kt');
  assert.match(bridge, /@JavascriptInterface\s+fun setWorkspaceFullscreen\(fullscreen: Boolean\)/);
  assert.match(bridge, /setNativeWorkspaceFullscreen\(fullscreen\)/);
  assert.match(activity, /if \(nativeWorkspaceFullscreen\)\s*\{\s*hide\(WindowInsetsCompat\.Type\.systemBars\(\)\)/);
  assert.match(activity, /BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/);
  assert.match(activity, /show\(WindowInsetsCompat\.Type\.navigationBars\(\)\)/);
});
