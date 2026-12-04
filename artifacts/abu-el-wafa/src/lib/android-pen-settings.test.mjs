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

test('TACT-only controls stay out of Android settings; the long-press card is shown on Android', () => {
  assert.match(settings, /<TactInputShortcutsSettings onSettingsChange/);
  assert.doesNotMatch(settings, /!isAndroidTauri && <TactInputShortcutsSettings/);
  const optimizedPreset = settings.indexOf('data-testid="button-tact-optimized"');
  assert.notEqual(optimizedPreset, -1);
  assert.match(settings.slice(Math.max(0, optimizedPreset - 180), optimizedPreset), /!isAndroidTauri/);
});
