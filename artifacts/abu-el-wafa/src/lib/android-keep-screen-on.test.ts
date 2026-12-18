import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT,
  readAndroidKeepScreenOnPreference,
  saveAndroidKeepScreenOnPreference,
} from './android-keep-screen-on';

const activity = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/MainActivity.kt', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const edgeZones = readFileSync(new URL('../components/workspace-edge-zones.tsx', import.meta.url), 'utf8');
const manifest = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');

test('screen-awake preference defaults off, persists, and publishes a setting change', () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)); },
    removeItem: (key: string) => { values.delete(key); },
    clear: () => values.clear(),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
  const events = new EventTarget();
  let eventCount = 0;
  events.addEventListener(ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT, () => { eventCount++; });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: events });
  try {
    assert.equal(readAndroidKeepScreenOnPreference(), false);
    saveAndroidKeepScreenOnPreference(true);
    assert.equal(readAndroidKeepScreenOnPreference(), true);
    saveAndroidKeepScreenOnPreference(false);
    assert.equal(readAndroidKeepScreenOnPreference(), false);
    assert.equal(eventCount, 2);
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('the Android setting is visible only on Android and syncs at app start and resume', () => {
  assert.match(settings, /isAndroidTauri && \(\s*<SettingCard id="keep-screen-on"/);
  assert.match(settings, /label=\{t\('إبقاء الشاشة نشطة', 'Keep screen on'\)\}/);
  assert.match(settings, /description=\{t\('منع الشاشة من السكون أثناء استخدام التطبيق'/);
  assert.match(settings, /checked=\{keepScreenOn\}/);
  assert.match(settings, /saveAndroidKeepScreenOnPreference\(enabled\)/);
  assert.match(app, /AndroidKeepScreenOnSync/);
  assert.match(app, /ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT/);
  assert.match(app, /document\.addEventListener\('visibilitychange', synchronize\)/);
});

test('Android persists the preference, restores the window flag, and clears it outside the app', () => {
  assert.match(activity, /WindowManager\.LayoutParams\.FLAG_KEEP_SCREEN_ON/);
  assert.match(activity, /getSharedPreferences\(KEEP_SCREEN_ON_PREFERENCES, MODE_PRIVATE\)/);
  assert.match(activity, /putBoolean\(KEEP_SCREEN_ON_ENABLED, enabled\)/);
  assert.match(activity, /override fun onCreate[\s\S]*?restoreKeepScreenOnPreference\(\)/);
  assert.match(activity, /override fun onStart\(\)[\s\S]*?restoreKeepScreenOnPreference\(\)/);
  assert.match(activity, /override fun onStop\(\)[\s\S]*?clearFlags\(WindowManager\.LayoutParams\.FLAG_KEEP_SCREEN_ON\)/);
  assert.match(activity, /@JavascriptInterface\s+fun setEnabled\(enabled: Boolean\)/);
  assert.match(manifest, /<uses-permission android:name="android\.permission\.INTERNET"/);
  assert.doesNotMatch(manifest, /WAKE_LOCK/,
    'the window flag needs no persistent wake-lock permission');
  assert.doesNotMatch(activity, /PowerManager\.WakeLock|newWakeLock/,
    'the implementation must not hold a permanent wake lock');
});

test('the workspace sidebar exposes a large screen-awake shortcut and remains reachable', () => {
  assert.match(workspace, /filesPanelSide[\s\S]*?androidAutoInputRouting \? 'right' : 'end'/);
  assert.match(workspace, /data-testid="sidebar-toggle-keep-screen-on"/);
  assert.match(workspace, /aria-pressed=\{keepScreenOnEnabled\}/);
  assert.match(workspace, /saveAndroidKeepScreenOnPreference\(enabled\)/);
  assert.match(workspace, /data-testid="button-close-files-sidebar"[\s\S]*?size-11/);
  assert.match(workspace, /data-testid="workspace-floating-toolbar-host"[\s\S]*?z-\[60\]/);
  assert.match(workspace, /filesOpen \? 'z-\[90\]'/);
  assert.match(edgeZones, /z-\[50\]/,
    'edge hit areas must remain below the toolbar toggle and open drawer');
});
