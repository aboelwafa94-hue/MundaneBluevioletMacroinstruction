import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const base = new URL('../../src-tauri/gen/android/app/src/main/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, base), 'utf8');
const activity = read('java/com/abuelwafa/studio/SciBrowserActivity.kt');
const bridge = read('java/com/abuelwafa/studio/SciBrowserBridge.kt');
const main = read('java/com/abuelwafa/studio/MainActivity.kt');
const manifest = read('AndroidManifest.xml');
const theme = read('res/values/themes.xml');

test('the Android browser is its own non-exported activity', () => {
  assert.match(manifest, /android:name="\.SciBrowserActivity"\s+android:exported="false"/);
});

test('ChatGPT opens as a resizable in-app panel with outside dismissal and a restore bubble', () => {
  assert.match(bridge, /uri\.host\.equals\("chatgpt\.com", ignoreCase = true\)/);
  assert.match(bridge, /EXTRA_CHATGPT_PANEL, true/);
  assert.match(activity, /setTheme\(R\.style\.ChatGPTPanelTheme\)/);
  assert.match(activity, /setFinishOnTouchOutside\(true\)/);
  assert.match(activity, /MotionEvent\.ACTION_OUTSIDE/);
  assert.match(activity, /panelResizeTouchListener/);
  assert.match(activity, /minimizeChatGPTPanel/);
  assert.match(activity, /restoreChatGPTPanel/);
  assert.match(theme, /name="ChatGPTPanelTheme"[\s\S]*windowIsFloating[\s\S]*windowDimEnabled/);
});

test('focused website panels hide the address field and remain closable and resizable', () => {
  assert.match(bridge, /fun open\(url: String\?, focusedPanel: Boolean\)/);
  assert.match(bridge, /EXTRA_FOCUSED_PANEL, focusedPanel/);
  assert.match(activity, /if \(!focusedPanel\) \{\s*bar\.addView\(home\)/);
  assert.match(activity, /urlField\.visibility = View\.GONE/);
  assert.match(activity, /if \(focusedPanel\) configureFocusedPanelWindow\(\)/);
  assert.match(activity, /val close = barButton\("✕", "رجوع للتطبيق"\) \{ finish\(\) \}/);
  assert.match(activity, /if \(!focusedPanel \|\| chatgptMinimized\)/);
  assert.match(activity, /else finish\(\)/);
});

test('the browser WebView has no JavaScript bridge and no file or password access', () => {
  assert.ok(!activity.includes('addJavascriptInterface'));
  assert.match(activity, /allowFileAccess = false/);
  assert.match(activity, /allowContentAccess = false/);
  assert.match(activity, /savePassword = false/);
  assert.match(activity, /MIXED_CONTENT_NEVER_ALLOW/);
  assert.match(activity, /removeAllCookies/);
  assert.match(activity, /deleteAllData/);
});

test('downloads are asked first, https only, glb/gltf only, size capped', () => {
  assert.match(activity, /AlertDialog\.Builder/);
  assert.match(activity, /uri\.scheme != "https"/);
  assert.match(activity, /MAX_DOWNLOAD_BYTES = 100L \* 1024 \* 1024/);
  assert.match(activity, /\.glb/);
  assert.match(activity, /\.gltf/);
});

test('the bridge is attached only to the app WebView and only exposes staging operations', () => {
  assert.match(main, /addJavascriptInterface\(SciBrowserBridge\(this, webView\), "AewSciBrowser"\)/);
  const methods = [...bridge.matchAll(/@JavascriptInterface\s+fun (\w+)/g)].map((match) => match[1]);
  assert.deepEqual(methods, ['open', 'listStaged', 'readStagedChunk', 'discardStaged']);
  assert.match(bridge, /canonicalFile/);
});

test('the base64 decoder used for chunked reads round trips', async () => {
  const { decodeBase64 } = await import('./staged-downloads');
  assert.deepEqual([...decodeBase64(Buffer.from([0, 1, 2, 250, 255]).toString('base64'))], [0, 1, 2, 250, 255]);
});

test('every bridge method checks the app WebView is on the app origin first', () => {
  assert.equal([...bridge.matchAll(/if \(!trusted\(\)\)/g)].length, 4);
  assert.match(bridge, /host == "tauri\.localhost"/);
});

test('an incoming VIEW intent brings the existing task to the front without changing launch mode', () => {
  assert.match(main, /override fun onNewIntent\(intent: Intent\)/);
  assert.match(main, /super\.onNewIntent\(intent\)/);
  assert.match(main, /appTasks\?\.firstOrNull\(\)\?\.moveToFront\(\)/);
  assert.match(manifest, /android:launchMode="singleTask"/);
  assert.match(manifest, /android:mimeType="application\/pdf"/);
});
