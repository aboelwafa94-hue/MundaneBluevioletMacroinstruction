import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeTactInputShortcutSettings, shouldRecognizeLongPress, DEFAULT_TACT_INPUT_SHORTCUTS } from './tact-input-shortcuts.ts';

const hook = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');

test('long-press time range is 300-2000 ms and clamps', () => {
  assert.equal(normalizeTactInputShortcutSettings({ longPressMs: 100 }).longPressMs, 300);
  assert.equal(normalizeTactInputShortcutSettings({ longPressMs: 5000 }).longPressMs, 2000);
  assert.equal(normalizeTactInputShortcutSettings({ longPressMs: 900 }).longPressMs, 900);
});

test('pen long press in write mode fires only for a still, long enough, temporary-tool action', () => {
  const s = { ...DEFAULT_TACT_INPUT_SHORTCUTS, longPress: { enabled: true, action: 'eraser' } };
  const ok = shouldRecognizeLongPress(s, 'write', 'pen', 800, 3);
  const moved = shouldRecognizeLongPress(s, 'write', 'pen', 800, 20);
  assert.equal(moved, false);
  assert.equal(ok, true);
});

test('pen long press is passive and cancels the native dot before switching tool', () => {
  const start = hook.indexOf('const beginPassiveWriteHold');
  assert.ok(start > 0);
  const body = hook.slice(start, hook.indexOf('const onPointerDownCapture', start));
  assert.doesNotMatch(body.split('hold.timer = window.setTimeout')[0], /preventDefault|setPointerCapture/);
  assert.match(body, /new PointerEvent\('pointercancel'/);
  assert.match(body, /hold\.pointerType/);
  assert.ok(body.indexOf("new PointerEvent('pointercancel'") < body.indexOf('gestureActionRef.current?.(action, true, source)'));
  assert.match(hook, /penHold\.restoreTemporaryTool\?\.\(\)/);
  assert.match(hook, /beginPassiveWriteHold\(e\)/);
});

test('finger long press is Android-only, source-specific, and uses a temporary tool action', () => {
  const preferences = readFileSync(new URL('./android-input-preferences.ts', import.meta.url), 'utf8');
  const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(preferences, /fingerLongPress: \{ enabled: false, action: 'togglePenEraser' \}/);
  assert.match(preferences, /TACT_TEMPORARY_TOOL_ACTIONS\.includes\(rawFingerLongPress\.action as TactGestureAction\)/);
  assert.match(hook, /shouldRecognizeAndroidFingerLongPress\(\{/);
  assert.match(hook, /const source = isFingerHold \? 'finger' : androidAutoRouting \? 'stylus' : undefined/);
  assert.match(preferences, /input\.fingerWritingEnabled \|\| input\.fingerOnlyEnabled/);
  assert.match(settings, /id="android-finger-long-press"/);
  assert.match(workspace, /stylus: \{ current: prefs\.tool, previous: null \},\s*finger: \{ current: prefs\.tool, previous: null \}/);
  assert.match(workspace, /androidToolSelectionPairsRef\.current\[currentSource\] = \{ \.\.\.toolSelectionPairRef\.current \}/);
  assert.match(workspace, /androidToolSelectionPairsRef\.current\[restoredSource\] =/);
  assert.match(workspace, /activateAndroidInputSource\(source, true\)/);
  assert.match(hook, /gestureActionRef\.current\?\.\(preferences\.action, false, 'stylus'\)/);
});

test('Android exposes a pen-tip long-press action independent from the finger action', () => {
  const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  const penCard = settings.slice(
    settings.indexOf('id="android-pen-long-press"'),
    settings.indexOf('id="android-pen-shortcut"'),
  );
  assert.match(penCard, /tactInputShortcutSettings\.longPress\.enabled/);
  assert.match(penCard, /tactInputShortcutSettings\.longPress\.action/);
  assert.match(penCard, /setTactInputShortcutSettings\(\{/);
  assert.match(penCard, /slider-android-long-press-duration/);
  assert.match(penCard, /مدة الضغط المطوّل للقلم والإصبع/);
  assert.match(settings, /androidInputPreferences\.fingerLongPress\.action/);
  assert.match(hook, /const action = isFingerHold\s*\?\s*fingerPreferences\.fingerLongPress\.action\s*:\s*gestureSettingsRef\.current\.longPress\.action/);
});

test('Windows WRITE long press leaves ordinary pen events unbuffered', () => {
  assert.match(hook, /const passiveWriteShortcut = pointerMode === 'write'[\s\S]*?\(androidAutoRouting \|\| windowsDesktopInput\)/);
  assert.match(hook, /if \(passiveWriteShortcut\) \{\s*beginPassiveWriteHold\(e\);/);
  assert.match(hook, /passiveWriteHold\.current\?\.id !== e\.pointerId/);
  assert.match(hook, /if \(penHold\.fired\) \{[\s\S]*?e\.preventDefault\(\);[\s\S]*?dispatchTactGestureMoveReplay/);
});
