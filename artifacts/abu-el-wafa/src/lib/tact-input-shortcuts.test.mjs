import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_TACT_INPUT_SHORTCUTS,
  INPUT_MODE_BUTTON_POSITION_KEY,
  canStartTactGesture,
  clampInputModeButtonPosition,
  normalizeInputModeButtonPosition,
  normalizeTactInputShortcutSettings,
  readTactInputShortcutSettings,
  readInputModeButtonPosition,
  shouldRecognizeDoubleClick,
  shouldRecognizeLongPress,
  writeTactInputShortcutSettings,
  writeInputModeButtonPosition,
} from './tact-input-shortcuts.ts';

test('TACT gestures are optional and disabled by default', () => {
  assert.equal(DEFAULT_TACT_INPUT_SHORTCUTS.longPress.enabled, false);
  assert.equal(DEFAULT_TACT_INPUT_SHORTCUTS.doubleClick.enabled, false);
  assert.equal(canStartTactGesture('scroll', 'pen', true, DEFAULT_TACT_INPUT_SHORTCUTS), false);
});

test('only primary mouse or pen PointerEvents can start configured gestures in SCROLL mode', () => {
  const enabled = normalizeTactInputShortcutSettings({
    longPress: { enabled: true, action: 'undo' },
  });
  assert.equal(canStartTactGesture('scroll', 'pen', true, enabled), true);
  assert.equal(canStartTactGesture('scroll', 'mouse', true, enabled), true);
  assert.equal(canStartTactGesture('write', 'pen', true, enabled), false);
  assert.equal(canStartTactGesture('scroll', 'touch', true, enabled), false);
  assert.equal(canStartTactGesture('scroll', 'pen', false, enabled), false);
});

test('long press requires the selected duration and a stationary pointer, never WRITE mode', () => {
  const settings = normalizeTactInputShortcutSettings({
    longPress: { enabled: true, action: 'toggleMode' },
    longPressMs: 800,
  });
  assert.equal(shouldRecognizeLongPress(settings, 'scroll', 'pen', 799, 0), false);
  assert.equal(shouldRecognizeLongPress(settings, 'scroll', 'pen', 800, 8), true);
  assert.equal(shouldRecognizeLongPress(settings, 'scroll', 'pen', 800, 8.1), false);
  assert.equal(shouldRecognizeLongPress(settings, 'write', 'pen', 2000, 0), false);
  assert.equal(shouldRecognizeLongPress(settings, 'scroll', 'touch', 2000, 0), false);
});

test('double click checks interval, proximity, pointer type, and WRITE safety', () => {
  const settings = normalizeTactInputShortcutSettings({
    doubleClick: { enabled: true, action: 'togglePenEraser' },
    doubleClickMs: 300,
  });
  const previous = { pointerType: 'mouse', x: 100, y: 100, startedAt: 100, endedAt: 140 };
  const current = { pointerType: 'mouse', x: 106, y: 103, startedAt: 400, endedAt: 430 };
  assert.equal(shouldRecognizeDoubleClick(settings, 'scroll', previous, current), true);
  assert.equal(shouldRecognizeDoubleClick(settings, 'write', previous, current), false);
  assert.equal(shouldRecognizeDoubleClick(settings, 'scroll', previous, { ...current, pointerType: 'pen' }), false);
  assert.equal(shouldRecognizeDoubleClick(settings, 'scroll', previous, { ...current, startedAt: 441, endedAt: 470 }), false);
  assert.equal(shouldRecognizeDoubleClick(settings, 'scroll', previous, { ...current, x: 109, y: 100 }), false);
});

test('stylus shortcut can be configured to toggle the current and previous tools', () => {
  const settings = normalizeTactInputShortcutSettings({
    doubleClick: { enabled: true, action: 'togglePreviousTool' },
  });
  assert.deepEqual(settings.doubleClick, { enabled: true, action: 'togglePreviousTool' });
});

test('invalid gesture values are normalized to supported ranges and actions', () => {
  const settings = normalizeTactInputShortcutSettings({
    longPress: { enabled: 1, action: 'side-button' },
    doubleClick: { enabled: true, action: 'eraser' },
    longPressMs: 10,
    doubleClickMs: 9000,
  });
  assert.deepEqual(settings, {
    longPress: { enabled: false, action: 'toggleMode' },
    doubleClick: { enabled: true, action: 'eraser' },
    longPressMs: 500,
    doubleClickMs: 400,
  });
});

test('gesture bindings and timing preferences persist locally and reload safely', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const configured = normalizeTactInputShortcutSettings({
    longPress: { enabled: true, action: 'calculator' },
    doubleClick: { enabled: true, action: 'redo' },
    longPressMs: 900,
    doubleClickMs: 250,
  });
  writeTactInputShortcutSettings(storage, configured);
  assert.deepEqual(readTactInputShortcutSettings(storage), configured);
  values.set('aew:tact-input-shortcuts', '{broken json');
  assert.deepEqual(readTactInputShortcutSettings(storage), DEFAULT_TACT_INPUT_SHORTCUTS);
});

test('floating WRITE/SCROLL position is clamped and survives local storage reload', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const saved = clampInputModeButtonPosition(
    { x: 900, y: 700 },
    { width: 1024, height: 768 },
    { width: 180, height: 42 },
  );
  assert.deepEqual(saved, { x: 836, y: 700 });
  writeInputModeButtonPosition(storage, saved);
  assert.equal(values.has(INPUT_MODE_BUTTON_POSITION_KEY), true);
  assert.deepEqual(readInputModeButtonPosition(storage), saved);
  assert.deepEqual(normalizeInputModeButtonPosition({ x: -9, y: 'bad' }), { x: 0, y: 60 });
});
