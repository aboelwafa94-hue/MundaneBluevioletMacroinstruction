import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const kotlin = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/MainActivity.kt', import.meta.url), 'utf8');
const page = readFileSync(new URL('../pages/pen-debug.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');

test('native pen logger records keys, buttons, devices and the Huawei double-press broadcast without consuming events', () => {
  assert.match(kotlin, /override fun dispatchKeyEvent\(event: KeyEvent\): Boolean \{[\s\S]*?return super\.dispatchKeyEvent\(event\)/);
  assert.match(kotlin, /UNKNOWN_OR_VENDOR_KEY/);
  assert.match(kotlin, /buttonState=\$buttons/);
  assert.match(kotlin, /registerInputDeviceListener/);
  assert.match(kotlin, /com\.huawei\.stylus\.action\.BUTTON_DOUBLE_PRESSED/);
  assert.match(kotlin, /double_click_switch_mode/);
  assert.match(kotlin, /override fun dispatchTouchEvent\(event: MotionEvent\): Boolean \{\s+logPenMotion\(event\)/);
  assert.match(kotlin, /override fun dispatchGenericMotionEvent\(event: MotionEvent\): Boolean \{\s+logPenMotion\(event\)/);
  assert.match(kotlin, /window\.__aewPenLog/);
  assert.match(kotlin, /aew:pen-native/);
  assert.match(kotlin, /penLog\(\"PALM_DIAG\", diagnostic\)/, 'native touch diagnostics must be available from the copyable page');
  assert.match(kotlin, /canceledFlag=\$canceledFlag classification=/, 'native flags and classification must stay visible');
});

test('Pen debug page is routed, reachable from Android settings, and can copy the log', () => {
  assert.match(app, /<Route path="\/pen-debug" component=\{PenDebugPage\} \/>/);
  assert.match(settings, /data-testid="button-open-pen-debug"[\s\S]*?navigate\('\/pen-debug'\)/);
  assert.match(page, /data-testid="button-pen-debug-copy"/);
  assert.match(page, /navigator\.clipboard\.writeText/);
  assert.match(page, /aew:pen-native/);
  assert.match(page, /__aewPenLog/);
  assert.match(page, /إبقاء راحة اليد ملامسة للشاشة/, 'the test instructions should reproduce palm contact after pen-up');
  assert.match(page, /نسخة Android التشخيصية فقط/, 'native event diagnostics are debug-build-only');
});
