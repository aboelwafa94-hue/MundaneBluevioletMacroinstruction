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
  const body = hook.slice(start, start + 2600);
  assert.doesNotMatch(body.split('hold.timer = window.setTimeout')[0], /preventDefault|setPointerCapture/);
  assert.match(body, /new PointerEvent\('pointercancel'/);
  assert.match(body, /hold\.pointerType/);
  assert.ok(body.indexOf("'pointercancel'") < body.indexOf('longPress.action, true'));
  assert.match(hook, /penHold\.restoreTemporaryTool\?\.\(\)/);
  assert.match(hook, /beginPassiveWriteHold\(e\)/);
});

test('Windows WRITE long press leaves ordinary pen events unbuffered', () => {
  assert.match(hook, /const passiveWriteShortcut = pointerMode === 'write'[\s\S]*?\(androidAutoRouting \|\| windowsDesktopInput\)/);
  assert.match(hook, /if \(passiveWriteShortcut\) \{\s*beginPassiveWriteHold\(e\);/);
  assert.match(hook, /passiveWriteHold\.current\?\.id !== e\.pointerId/);
  assert.match(hook, /if \(penHold\.fired\) \{[\s\S]*?e\.preventDefault\(\);[\s\S]*?dispatchTactGestureMoveReplay/);
});
