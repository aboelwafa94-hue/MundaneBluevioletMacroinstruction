import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const settingsPath = fileURLToPath(new URL('../pages/settings-center.tsx', import.meta.url));
const toolbarPath = fileURLToPath(new URL('../components/floating-toolbar.tsx', import.meta.url));
const [settings, toolbar] = await Promise.all([
  readFile(settingsPath, 'utf8'),
  readFile(toolbarPath, 'utf8'),
]);

test('Android pen settings use platform-neutral names and descriptions', () => {
  // The pen page keeps the Android name through the translation layer too.
  assert.match(settings, /settingsPenSectionTitle\(settingsPlatformKind\)/);
  assert.match(settings, /item\.id === 'tact' && settingsPlatformKind === 'android'/);
  assert.match(settings, /isAndroidTauri\s*\?\s*'إعداد موحد لتمرير القلم واللمس/);
  assert.match(settings, /isAndroidTauri\s*\?\s*'لا يستطيع التطبيق معرفة الشركة المصنّعة/);
  assert.match(settings, /isAndroidTauri\s*\?\s*'يظهر هنا قلم Huawei وملفات اللمس فقط/);
  assert.match(toolbar, /p\.androidRuntime[\s\S]*?إعدادات القلم واختباره/);
  assert.match(toolbar, /p\.androidRuntime[\s\S]*?لم يُرصد ضغط متغير بعد؛ نوع الإدخال/);
});

test('Android settings show finger and pen-tip controls without Windows TACT shortcuts', () => {
  const fingerCard = settings.indexOf('<SettingCard id="android-finger-writing"');
  const fingerGate = settings.lastIndexOf('{isAndroidTauri && (', fingerCard);
  assert.notEqual(fingerCard, -1);
  assert.notEqual(fingerGate, -1);
  assert.ok(fingerGate < fingerCard);
  assert.match(settings, /testId="toggle-android-finger-writing"/);

  const penTipCard = settings.indexOf('<SettingCard id="android-pen-shortcut"');
  const penTipGate = settings.lastIndexOf('{isAndroidTauri && (', penTipCard);
  assert.notEqual(penTipCard, -1);
  assert.notEqual(penTipGate, -1);
  assert.ok(penTipGate < penTipCard);
  assert.match(settings, /testId="toggle-android-pen-double-tap"/);

  assert.match(settings, /\{!isAndroidTauri && <TactInputShortcutsSettings onSettingsChange=\{markSaved\} \/>}/);
  const optimizedPreset = settings.indexOf('data-testid="button-tact-optimized"');
  assert.notEqual(optimizedPreset, -1);
  assert.match(settings.slice(Math.max(0, optimizedPreset - 180), optimizedPreset), /!isAndroidTauri/);
});
