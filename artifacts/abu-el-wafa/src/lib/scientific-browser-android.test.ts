import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const base = new URL('../../src-tauri/gen/android/app/src/main/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, base), 'utf8');
const activity = read('java/com/abuelwafa/studio/SciBrowserActivity.kt');
const bridge = read('java/com/abuelwafa/studio/SciBrowserBridge.kt');
const assistantActivity = read('java/com/abuelwafa/studio/AssistantBrowserActivity.kt');
const main = read('java/com/abuelwafa/studio/MainActivity.kt');
const manifest = read('AndroidManifest.xml');
const theme = read('res/values/themes.xml');

test('scientific and assistant browsers use isolated non-exported processes', () => {
  assert.match(manifest, /android:name="\.SciBrowserActivity"\s+android:exported="false"\s+android:process=":scientificBrowser"/);
  assert.match(manifest, /android:name="\.AssistantBrowserActivity"\s+android:exported="false"\s+android:process=":assistantBrowser"\s+android:launchMode="singleTask"/);
  assert.match(assistantActivity, /class AssistantBrowserActivity : SciBrowserActivity/);
});

test('assistant websites use a non-dimming floating panel and return to the PDF bubble on minimize', () => {
  assert.match(bridge, /fun openAssistant\(url: String\?, focusedPanel: Boolean, width: Int, height: Int, x: Int, y: Int\): Boolean/);
  assert.match(bridge, /EXTRA_ASSISTANT_PANEL, true/);
  assert.match(bridge, /uri\.scheme\?\.lowercase\(\) != "https"/);
  assert.match(activity, /setTheme\(R\.style\.FloatingWebPanelTheme\)/);
  assert.match(activity, /setFinishOnTouchOutside\(false\)/);
  assert.match(activity, /MotionEvent\.ACTION_OUTSIDE/);
  assert.match(activity, /panelResizeTouchListener/);
  assert.match(activity, /panelMoveTouchListener/);
  assert.match(activity, /dispatchPanelState\("minimized"\)[\s\S]*finish\(\)/);
  assert.match(activity, /ACTION_ASSISTANT_MINIMIZED/);
  assert.match(main, /aew:assistant-panel-minimized/);
  assert.match(theme, /name="FloatingWebPanelTheme"[\s\S]*windowIsFloating[\s\S]*backgroundDimEnabled">false/);
  assert.match(theme, /backgroundDimAmount">0/);
  assert.match(activity, /window\.setDimAmount\(0f\)/);
});

test('focused Android assistant and translation panels share titled two-corner resizing', () => {
  assert.match(activity, /text = if \(assistantPanel\) "مساعد الذكاء الاصطناعي" else "موقع الترجمة"/);
  assert.match(activity, /panelResizeTouchListener\(anchorRight = true\)/);
  assert.match(activity, /panelResizeTouchListener\(anchorRight = false\)/);
  assert.match(activity, /Gravity\.BOTTOM or Gravity\.RIGHT/);
  assert.match(activity, /Gravity\.BOTTOM or Gravity\.LEFT/);
  assert.match(activity, /startWidth \+ \(event\.rawX - startX\)\.toInt\(\)/);
  assert.match(activity, /startWidth - \(event\.rawX - startX\)\.toInt\(\)/);
  assert.match(activity, /panelX = if \(anchorRight\) startXPosition else \(fixedRight - panelWidth\)/);
});

test('Windows focused translation and assistant windows are both natively resizable', () => {
  const rust = readFileSync(new URL('../../src-tauri/src/scientific_browser.rs', import.meta.url), 'utf8');
  assert.match(rust, /\.title\(if focused_panel \{ "موقع الترجمة/);
  assert.match(rust, /fn open_assistant_panel[\s\S]*?\.resizable\(true\)/);
  assert.match(rust, /\.title\(if focused_panel[\s\S]*?\.resizable\(true\)/);
  assert.match(rust, /pub async fn browser_minimize[\s\S]*?assistant-panel-minimized[\s\S]*?browser-panel-minimized/);
});

test('focused website panels hide the address field and remain closable and resizable', () => {
  assert.match(bridge, /fun open\(url: String\?, focusedPanel: Boolean, width: Int, height: Int, x: Int, y: Int\)/);
  assert.match(bridge, /EXTRA_FOCUSED_PANEL, focusedPanel/);
  assert.match(activity, /if \(!focusedPanel\) \{\s*bar\.addView\(home\)/);
  assert.match(activity, /urlField\.visibility = View\.GONE/);
  assert.match(activity, /if \(focusedPanel\) configureFocusedPanelWindow\(\)/);
  assert.match(activity, /val close = barButton\("✕", "رجوع للتطبيق"\) \{ closePanelAndFinish\(\) \}/);
  assert.match(activity, /if \(!focusedPanel\) return@OnTouchListener false/);
  assert.match(activity, /ACTION_BROWSER_MINIMIZED/);
  assert.match(main, /aew:browser-panel-minimized/);
  assert.match(bridge, /fun open\(url: String\?, focusedPanel: Boolean, width: Int, height: Int, x: Int, y: Int\)/);
});

test('browser pages have no JavaScript bridge and keep login data only in the assistant profile', () => {
  assert.ok(!activity.includes('addJavascriptInterface'));
  assert.match(activity, /allowFileAccess = false/);
  assert.match(activity, /allowContentAccess = false/);
  assert.match(activity, /savePassword = false/);
  assert.match(activity, /MIXED_CONTENT_NEVER_ALLOW/);
  assert.match(activity, /if \(this !is AssistantBrowserActivity\) \{[\s\S]*removeAllCookies\(null\)[\s\S]*deleteAllData\(\)/);
  assert.match(activity, /setDataDirectorySuffix\(suffix\)/);
  assert.match(activity, /"assistant-sites"/);
  assert.match(activity, /"scientific-browser"/);
  assert.match(bridge, /fun assistantWebsiteStorageSupported\(\): Boolean/);
  assert.match(activity, /clearAssistantWebsiteDataAndFinish/);
});

test('downloads are asked first, https only, glb/gltf only, size capped', () => {
  assert.match(activity, /AlertDialog\.Builder/);
  assert.match(activity, /uri\.scheme != "https"/);
  assert.match(activity, /MAX_DOWNLOAD_BYTES = 100L \* 1024 \* 1024/);
  assert.match(activity, /\.glb/);
  assert.match(activity, /\.gltf/);
});

test('the bridge is attached only to the app WebView and keeps assistant access guarded', () => {
  assert.match(main, /addJavascriptInterface\(SciBrowserBridge\(this, webView\), "AewSciBrowser"\)/);
  const methods = [...bridge.matchAll(/@JavascriptInterface\s+fun (\w+)/g)].map((match) => match[1]);
  assert.deepEqual(methods, ['open', 'openAssistant', 'assistantWebsiteStorageSupported', 'clearAssistantWebsiteData', 'listStaged', 'readStagedChunk', 'discardStaged']);
  assert.match(bridge, /canonicalFile/);
});

test('the base64 decoder used for chunked reads round trips', async () => {
  const { decodeBase64 } = await import('./staged-downloads');
  assert.deepEqual([...decodeBase64(Buffer.from([0, 1, 2, 250, 255]).toString('base64'))], [0, 1, 2, 250, 255]);
});

test('every bridge method checks the app WebView is on the app origin first', () => {
  assert.equal([...bridge.matchAll(/if \(!trusted\(\)\)/g)].length, 6);
  assert.match(bridge, /host == "tauri\.localhost"/);
});

test('an incoming VIEW intent brings the existing task to the front without changing launch mode', () => {
  assert.match(main, /override fun onNewIntent\(intent: Intent\)/);
  assert.match(main, /super\.onNewIntent\(intent\)/);
  assert.match(main, /appTasks\?\.firstOrNull\(\)\?\.moveToFront\(\)/);
  assert.match(manifest, /android:launchMode="singleTask"/);
  assert.match(manifest, /android:mimeType="application\/pdf"/);
});
