import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_TACT_INPUT_SHORTCUTS,
  INPUT_MODE_BUTTON_POSITION_KEY,
  canStartTactGesture,
  clampInputModeButtonPosition,
  isEligibleTactPointerContact,
  isTactGestureExcludedTarget,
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

test('a configured tool long press can start in Windows WRITE mode without enabling other actions or touch', () => {
  const eraser = normalizeTactInputShortcutSettings({
    longPress: { enabled: true, action: 'eraser' },
  });
  const command = normalizeTactInputShortcutSettings({
    longPress: { enabled: true, action: 'undo' },
  });
  assert.equal(canStartTactGesture('write', 'pen', true, eraser), true);
  assert.equal(canStartTactGesture('write', 'mouse', true, eraser), true);
  assert.equal(canStartTactGesture('write', 'pen', true, command), false);
  assert.equal(canStartTactGesture('write', 'touch', true, eraser), false);
});

test('pointer eligibility uses reported contact state and only allows the Windows pen fallback', () => {
  assert.equal(isEligibleTactPointerContact({
    pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true,
  }), true);
  assert.equal(isEligibleTactPointerContact({
    pointerType: 'pen', button: -1, buttons: 1, isPrimary: false, windowsDesktopInput: true,
  }), true);
  assert.equal(isEligibleTactPointerContact({
    pointerType: 'pen', button: -1, buttons: 1, isPrimary: false,
  }), false);
  assert.equal(isEligibleTactPointerContact({
    pointerType: 'touch', button: 0, buttons: 1, isPrimary: true, windowsDesktopInput: true,
  }), false);
  assert.equal(isEligibleTactPointerContact({
    pointerType: 'pen', button: 0, buttons: 0, isPrimary: true,
  }), false);
});

test('TACT gestures ignore interactive UI controls rather than treating them as document presses', () => {
  assert.equal(isTactGestureExcludedTarget({ closest: (selector) => selector.includes('button') ? {} : null }), true);
  assert.equal(isTactGestureExcludedTarget({ closest: () => null }), false);
  assert.equal(isTactGestureExcludedTarget(null), false);
});

test('long press checks duration and movement, allowing WRITE only for temporary tool actions', () => {
  const settings = normalizeTactInputShortcutSettings({
    longPress: { enabled: true, action: 'toggleMode' },
    longPressMs: 800,
  });
  assert.equal(shouldRecognizeLongPress(settings, 'scroll', 'pen', 799, 0), false);
  assert.equal(shouldRecognizeLongPress(settings, 'scroll', 'pen', 800, 8), true);
  assert.equal(shouldRecognizeLongPress(settings, 'scroll', 'pen', 800, 8.1), false);
  assert.equal(shouldRecognizeLongPress(settings, 'write', 'pen', 2000, 0), false);
  assert.equal(shouldRecognizeLongPress(settings, 'scroll', 'touch', 2000, 0), false);
  const temporaryTool = normalizeTactInputShortcutSettings({
    longPress: { enabled: true, action: 'eraser' },
    longPressMs: 800,
  });
  assert.equal(shouldRecognizeLongPress(temporaryTool, 'write', 'pen', 800, 0), true);
  assert.equal(shouldRecognizeLongPress(temporaryTool, 'write', 'pen', 800, 8.1), false);
  assert.equal(shouldRecognizeLongPress(
    normalizeTactInputShortcutSettings({ longPress: { enabled: true, action: 'undo' } }),
    'write', 'pen', 800, 0,
  ), false);
});

test('WRITE-mode long press buffers a tap, starts the original tool on movement, and restores after cancellation', async () => {
  const [inputMode, workspace, settings] = await Promise.all([
    readFile(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8'),
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/tact-input-shortcuts-settings.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(inputMode, /writeBuffer:\s*boolean/);
  assert.match(inputMode, /e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*try \{ e\.currentTarget\.setPointerCapture\(e\.pointerId\)/);
  assert.match(inputMode, /TACT_GESTURE_MOVE_TOLERANCE_PX\) \{[\s\S]*?startTactGestureReplay\(tactWrite, 'original'\)/);
  assert.match(inputMode, /startTactGestureReplay\(active, replayMode\)/);
  assert.match(inputMode, /dispatchTactGestureMoveReplay\(tactWrite, pointerMoveSnapshots\(e\.nativeEvent\)\)/);
  assert.match(inputMode, /cancelled \? 'pointercancel' : 'pointerup'/);
  assert.match(inputMode, /tactWrite\.restoreTemporaryTool\?\.\(\)/);
  assert.match(inputMode, /isTactGestureExcludedTarget\(e\.target\)/);
  assert.match(inputMode, /const keepPenContact = pendingWritePen\.writeBuffer[\s\S]*?e\.pointerType !== 'pen'/);
  assert.match(workspace, /if \(temporary\) \{[\s\S]*?const originalTool = prefs\.tool;[\s\S]*?return \(\) => \{[\s\S]*?tool: originalTool/);
  assert.match(workspace, /temporaryTactToolRef\.current = \{\s*tool: originalTool,\s*shape: originalShape,\s*pair: pairBeforeTemporaryOverride/);
  assert.match(workspace, /pairBeforeTemporaryOverride = \{ \.\.\.toolSelectionPairRef\.current \}/);
  assert.match(workspace, /toolSelectionPairRef\.current = temporaryOverride\?\.pair \?\? pairBeforeTemporaryOverride/);
  assert.match(workspace, /temporaryTool\s*\?\s*\{ \.\.\.prefs, tool: temporaryTool\.tool, shape: temporaryTool\.shape \}/);
  assert.match(workspace, /prefs:\s*temporaryTool\s*\? \{ \.\.\.viewDataRef\.current\.prefs, tool: temporaryTool\.tool, shape: temporaryTool\.shape \}/);
  assert.match(settings, /إذا تحرك القلم أكثر من 8 بكسل يبدأ الرسم فورًا بالأداة الحالية/);
});

test('temporary tool long press in SCROLL mode restores the selected tool after release or cancellation', async () => {
  const inputMode = await readFile(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');
  const longPressAction = inputMode.slice(
    inputMode.indexOf("const action = gestureSettingsRef.current.longPress.action;"),
    inputMode.indexOf('}, settings.longPressMs);'),
  );
  assert.match(longPressAction, /isTemporaryTactToolAction\(action\)[\s\S]*?gestureActionRef\.current\?\.\(\s*action,\s*true,/);
  const finishPointer = inputMode.indexOf('const finishPointer =');
  const finishCandidateStart = inputMode.indexOf(
    'const candidate = gestureCandidate.current;\n    if (candidate?.id === e.pointerId)',
    finishPointer,
  );
  const finishCandidate = inputMode.slice(finishCandidateStart, inputMode.indexOf('} else if (e.type ===', finishCandidateStart));
  assert.match(finishCandidate, /candidate\.restoreTemporaryTool\?\.\(\)/);
  assert.match(finishCandidate, /candidate\.restoreTemporaryTool = null;\s*gestureCandidate\.current = null/);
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
    longPressMs: 300,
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
