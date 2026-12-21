import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  canUseAnnotationPointer, detectRuntimeInputEnvironment, getPlatformInputAdapter, inputDeviceProfilesForRuntime, normalizeInputDeviceProfile,
  resolvePointerInteractionMode, shouldAllowPointerPanning, shouldBlockTouchDuringStylusContact,
  shouldMoveSelectedAnnotationInScrollMode, shouldYieldWorkspacePointerToTeacherSelection,
} from './input-adapters';
import {
  applyPointerPan, canStartPointerPan, dampPointerPanVelocity, MAX_POINTER_FLING_SPEED, POINTER_FLING_DECAY_MS, POINTER_FLING_MAX_FRAME_MS, pointerFlingStep,
  pushPointerPanSample, pointerPanVelocityFromSamples, isPointerFlingActive, POINTER_FLING_MAX_MS,
  shouldStartPointerFling, shouldUsePointerMomentum, updatePointerPanVelocity,
} from './pointer-pan';
import { carryGestureBurst, DEFAULT_SCROLL_SETTINGS, gestureBoost, gestureBurst, scrollGain } from './scroll-settings';
import {
  ANDROID_PEN_MOVE_BUFFER_LIMIT,
  ANDROID_STYLUS_CAPTURE_RECOVERY_MS,
  ANDROID_INPUT_PREFERENCES_KEY, DEFAULT_ANDROID_INPUT_PREFERENCES,
  DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES, WINDOWS_SCREEN_TOUCH_GESTURES_KEY,
  advanceAndroidMultiTouchTapSequence, androidInputModeFromPreferences, getAndroidMultiTouchGestureAction, nextAndroidInputMode, normalizeAndroidInputPreferences, readAndroidInputPreferences,
  normalizeWindowsScreenTouchGestures, readWindowsScreenTouchGestures, writeWindowsScreenTouchGestures,
  replayBufferedAndroidPenMoves, shouldAllowAndroidSingleFingerShortcut, shouldDeferAndroidStylusGuardRelease, shouldRecognizeAndroidPenDoubleTap, shouldStartAndroidPenStroke, writeAndroidInputPreferences,
  shouldRecognizeAndroidFingerLongPress,
  shouldJoinAndroidMultiTouchTapSequence, shouldJoinAndroidTwoFingerTapSequence, shouldRecognizeAndroidMultiTouchTap,
  settleAndroidMultiTouchTapSequence,
} from './android-input-preferences';

const useInputModeSource = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');

test('detects Android and Windows from runtime independently from device profile', () => {
  assert.deepEqual(
    detectRuntimeInputEnvironment('Mozilla/5.0 (Linux; Android 15; MatePad) AppleWebKit/537.36', true),
    { platform: 'android', runtime: 'tauri' },
  );
  assert.deepEqual(
    detectRuntimeInputEnvironment('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false),
    { platform: 'windows', runtime: 'web' },
  );
  assert.equal(normalizeInputDeviceProfile('huawei-m-pencil'), 'huawei-m-pencil');
  assert.equal(normalizeInputDeviceProfile('android'), 'auto');
  const androidProfiles = inputDeviceProfilesForRuntime({ platform: 'android', runtime: 'tauri' }).map(({ value }) => value);
  assert.deepEqual(androidProfiles, ['auto', 'huawei-m-pencil', 'mouse-touch', 'other']);
  const windowsProfiles = inputDeviceProfilesForRuntime({ platform: 'windows', runtime: 'tauri' }).map(({ value }) => value);
  assert.equal(windowsProfiles.includes('wacom'), true);
  assert.equal(windowsProfiles.includes('tact'), true);
});

test('reports only pointer capabilities actually present in a pen event', () => {
  const adapter = getPlatformInputAdapter('android');
  assert.deepEqual(adapter.read({
    pointerType: 'pen', pressure: 0.73, tiltX: 24, tiltY: -8, type: 'pointermove', buttons: 1,
  }), {
    platform: 'android', pointerType: 'pen', pressure: 0.73,
    tiltX: 24, tiltY: -8, tiltObserved: true, nibRotation: Math.atan2(-8, 24) * 180 / Math.PI,
    tiltFactor: Math.hypot(24, 8) / 90, twistObserved: false, hovering: false,
  });
});

test('does not infer stylus pressure or tilt for mouse, touch, or an unreported pen tilt', () => {
  const adapter = getPlatformInputAdapter('windows');
  assert.deepEqual(
    adapter.read({ pointerType: 'mouse', pressure: 0.5, tiltX: 40, tiltY: 10, type: 'pointermove', buttons: 0 }),
    { platform: 'windows', pointerType: 'mouse', pressure: null, tiltX: null, tiltY: null, tiltObserved: false, nibRotation: null, tiltFactor: null, twistObserved: false, hovering: false },
  );
  assert.deepEqual(
    adapter.read({ pointerType: 'pen', pressure: 0, tiltX: 0, tiltY: 0, type: 'pointermove', buttons: 0 }),
    { platform: 'windows', pointerType: 'pen', pressure: 0, tiltX: 0, tiltY: 0, tiltObserved: false, nibRotation: null, tiltFactor: null, twistObserved: false, hovering: true },
  );
  assert.deepEqual(
    adapter.read({ pointerType: 'touch', pressure: 0.9, type: 'pointerdown', buttons: 1 }),
    { platform: 'windows', pointerType: 'touch', pressure: null, tiltX: null, tiltY: null, tiltObserved: false, nibRotation: null, tiltFactor: null, twistObserved: false, hovering: false },
  );
});

test('uses reported pen twist only when non-zero and never promotes mouse fields to stylus data', () => {
  const adapter = getPlatformInputAdapter('android');
  const twisted = adapter.read({ pointerType: 'pen', pressure: 0.5, tiltX: 0, tiltY: 0, twist: 72, type: 'pointermove', buttons: 1 });
  assert.equal(twisted.nibRotation, 72);
  assert.equal(twisted.twistObserved, true);
  assert.equal(twisted.tiltFactor, null);
  const defaultTwist = adapter.read({ pointerType: 'pen', tiltX: 0, tiltY: 0, twist: 0, type: 'pointermove', buttons: 1 });
  assert.equal(defaultTwist.nibRotation, null);
  assert.equal(defaultTwist.twistObserved, false);
  assert.equal(adapter.read({ pointerType: 'mouse', twist: 72, type: 'pointermove', buttons: 1 }).nibRotation, null);
});

test('Android automatic routing sends stylus to ink and touch to scrolling only when enabled', () => {
  assert.equal(resolvePointerInteractionMode('scroll', 'pen', true), 'write');
  assert.equal(resolvePointerInteractionMode('write', 'touch', true), 'scroll');
  assert.equal(resolvePointerInteractionMode('write', 'mouse', true), 'write');
  assert.equal(resolvePointerInteractionMode('scroll', 'pen', false), 'scroll');
  assert.equal(resolvePointerInteractionMode('write', 'touch', false), 'write');
});

test('Android pen-only and pen-plus-touch modes are independent from mouse and Windows routing', () => {
  assert.equal(resolvePointerInteractionMode('write', 'touch', true), 'scroll');
  assert.equal(resolvePointerInteractionMode('write', 'touch', true, true), 'write');
  assert.equal(resolvePointerInteractionMode('scroll', 'touch', true, true), 'write');
  assert.equal(resolvePointerInteractionMode('write', 'touch', false, true), 'write');
  assert.equal(resolvePointerInteractionMode('scroll', 'touch', false, false), 'scroll');
  assert.equal(resolvePointerInteractionMode('scroll', 'pen', true, true), 'write');
  assert.equal(resolvePointerInteractionMode('scroll', 'mouse', true, true), 'scroll');
});

test('Pen + Finger two-finger drags track 1:1 and fling after a fast page pan', () => {
  assert.match(useInputModeSource, /shouldUseAndroidTwoFingerPanMomentum\(\{[\s\S]*pointerMode,[\s\S]*fingerWritingEnabled:[\s\S]*fingerOnlyEnabled:[\s\S]*contactCount: pair\.length/);
  assert.match(useInputModeSource, /applyPointerPan\(surface, dx, dy, 1, lockHorizontal, bounds\)/);
  assert.match(useInputModeSource, /shouldStartAndroidTwoFingerReleaseFling\(\{[\s\S]*eventType,[\s\S]*contactCount: touches\.current\.size,[\s\S]*panStarted: active\.panStarted/);
  assert.match(useInputModeSource, /startMomentumPan\([\s\S]*?active\.snapType,\s*true/);
  assert.match(useInputModeSource, /finishAndroidTwoFingerPan\(e\.pointerId, e\.type, e\.clientX, e\.clientY/);
});

test('Windows WRITE and SCROLL pointer modes ignore Android finger preferences', () => {
  for (const pointerType of ['pen', 'touch', 'mouse']) {
    assert.equal(resolvePointerInteractionMode('write', pointerType, false, true, true), 'write');
    assert.equal(resolvePointerInteractionMode('scroll', pointerType, false, true, true), 'scroll');
  }
});

test('Finger Only enables touch writing without allowing stylus ink', () => {
  const legacyDual = normalizeAndroidInputPreferences({ fingerWritingEnabled: true });
  assert.equal(legacyDual.fingerOnlyEnabled, false);
  assert.equal(androidInputModeFromPreferences(legacyDual), 'pen-and-finger');
  assert.equal(nextAndroidInputMode('pen-only'), 'pen-and-finger');
  assert.equal(nextAndroidInputMode('pen-and-finger'), 'finger-only');
  assert.equal(nextAndroidInputMode('finger-only'), 'pen-only');
  assert.equal(resolvePointerInteractionMode('write', 'pen', true, true, true), 'scroll');
  assert.equal(resolvePointerInteractionMode('scroll', 'touch', true, true, true), 'write');
  assert.equal(canUseAnnotationPointer('pen', true, true, false, true), false);
  assert.equal(canUseAnnotationPointer('touch', true, true, false, true), true);
});

test('scroll-mode pointer dragging moves the page horizontally and vertically together', () => {
  const surface = { scrollLeft: 100, scrollTop: 250 };
  applyPointerPan(surface, -24, 36, 1.5);
  assert.deepEqual(surface, { scrollLeft: 64, scrollTop: 304 });
});

test('horizontal pan lock blocks sideways movement but keeps vertical pan', () => {
  const surface = { scrollLeft: 100, scrollTop: 250 };
  assert.deepEqual(applyPointerPan(surface, -24, 36, 1.5, true), { movedX: false, movedY: true });
  assert.deepEqual(surface, { scrollLeft: 100, scrollTop: 304 });
});

test('touch fling advances quickly, decelerates, and bounds frame gaps', () => {
  const first = pointerFlingStep(1.2, -0.4, 16);
  const delayed = pointerFlingStep(1.2, -0.4, 200);
  const firstDecay = Math.exp(-16 / POINTER_FLING_DECAY_MS);
  const delayedDecay = Math.exp(-POINTER_FLING_MAX_FRAME_MS / POINTER_FLING_DECAY_MS);
  assert.deepEqual(first, {
    deltaX: 1.2 * POINTER_FLING_DECAY_MS * (1 - firstDecay),
    deltaY: -0.4 * POINTER_FLING_DECAY_MS * (1 - firstDecay),
    velocityX: 1.2 * firstDecay,
    velocityY: -0.4 * firstDecay,
  });
  assert.equal(delayed.deltaX, 1.2 * POINTER_FLING_DECAY_MS * (1 - delayedDecay));
  assert.equal(shouldStartPointerFling(0.4, 0), true);
  assert.equal(shouldStartPointerFling(0.1, 0.1), false);
  assert.equal(shouldStartPointerFling(Number.NaN, 1), false);
});

test('slow drag stays precise while fast drag momentum is filtered, capped, and damped', () => {
  const slow = updatePointerPanVelocity(0, 0, 4, 0, 80, 1);
  assert.ok(Math.hypot(slow.velocityX, slow.velocityY) < 0.3);
  assert.equal(shouldStartPointerFling(slow.velocityX, slow.velocityY), false);

  const fast = updatePointerPanVelocity(0, 0, 60, -40, 16, 1.5);
  assert.ok(Math.hypot(fast.velocityX, fast.velocityY) <= MAX_POINTER_FLING_SPEED + 1e-9);
  assert.equal(shouldStartPointerFling(fast.velocityX, fast.velocityY), true);

  const released = dampPointerPanVelocity(fast.velocityX, fast.velocityY, 120);
  assert.ok(Math.hypot(released.velocityX, released.velocityY) < Math.hypot(fast.velocityX, fast.velocityY));
  const paused = dampPointerPanVelocity(fast.velocityX, fast.velocityY, 500);
  assert.equal(shouldStartPointerFling(paused.velocityX, paused.velocityY), false);
  const cappedStep = pointerFlingStep(100, 100, 16);
  assert.ok(Math.hypot(cappedStep.deltaX, cappedStep.deltaY) <= MAX_POINTER_FLING_SPEED * 16 + 1e-9);
});

test('slow swipes stay precise while long fast swipes and quick bursts gain several pages of travel', () => {
  const slowBoost = gestureBoost(4, 80, true);
  assert.ok(slowBoost <= 1.1);

  let burst = gestureBurst(0, 90, 16);
  const firstBurst = burst;
  const firstSwipeBoost = gestureBoost(90, 16, true, burst);
  burst = gestureBurst(carryGestureBurst(burst, 100), 90, 16);
  assert.ok(burst > firstBurst);
  assert.ok(gestureBoost(90, 16, true, burst) > firstSwipeBoost);
  for (let index = 0; index < 12; index += 1) {
    burst = gestureBurst(carryGestureBurst(burst, 50), 160, 16);
  }
  assert.ok(burst <= 720);
  assert.ok(gestureBoost(160, 16, true, burst) <= 2.8);
  assert.ok(gestureBoost(900, 16, true, 720) >= 2.7);
  const fastScreenSwipe = 850 * scrollGain(DEFAULT_SCROLL_SETTINGS) * gestureBoost(24, 16, true, 300);
  assert.ok(fastScreenSwipe >= 3 * 850);
  assert.ok(fastScreenSwipe <= 4.5 * 850);
  assert.ok(gestureBoost(160, 16, true, burst, 1.45) <= 1.45);
  assert.equal(carryGestureBurst(burst, 261), 0);
  assert.equal(gestureBoost(160, 16, false, burst), 1);
});

test('panning reports reached edges and remains unavailable to write gestures', () => {
  let left = 0;
  let top = 50;
  const boundedSurface = {
    get scrollLeft() { return left; },
    set scrollLeft(value: number) { left = Math.max(0, Math.min(100, value)); },
    get scrollTop() { return top; },
    set scrollTop(value: number) { top = Math.max(0, Math.min(100, value)); },
  };
  assert.deepEqual(applyPointerPan(boundedSurface, -20, 20, 1), { movedX: false, movedY: true });
  assert.deepEqual([left, top], [0, 70]);
  assert.deepEqual(applyPointerPan(boundedSurface, -20, 0, 1), { movedX: false, movedY: false });
  assert.equal(resolvePointerInteractionMode('write', 'pen', false), 'write');
  assert.equal(shouldAllowPointerPanning('pen', false, false, false), false);
  assert.equal(shouldMoveSelectedAnnotationInScrollMode('write', 'pen', true), false);
});

test('tablet touch and Windows pen or mouse drags can use release momentum', () => {
  assert.equal(shouldUsePointerMomentum('touch', false), true);
  assert.equal(shouldUsePointerMomentum('pen', true), true);
  assert.equal(shouldUsePointerMomentum('mouse', true), true);
  assert.equal(shouldUsePointerMomentum('pen', false), false);
  assert.equal(shouldUsePointerMomentum('unknown', true), false);
});

test('Windows Wacom pen-tip contact can start a drag without weakening touch checks', () => {
  assert.equal(canStartPointerPan({
    pointerType: 'pen', button: -1, buttons: 1, isPrimary: false, windowsDesktopInput: true,
  }), true);
  assert.equal(canStartPointerPan({
    pointerType: 'pen', button: -1, buttons: 0, isPrimary: false, windowsDesktopInput: true,
  }), false);
  assert.equal(canStartPointerPan({
    pointerType: 'pen', button: -1, buttons: 1, isPrimary: false, windowsDesktopInput: false,
  }), false);
  assert.equal(canStartPointerPan({
    pointerType: 'touch', button: 0, buttons: 1, isPrimary: false, windowsDesktopInput: true,
  }), false);
});

test('Android input preferences persist safely and clamp the pen shortcut settings', () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const selected = normalizeAndroidInputPreferences({
    fingerWritingEnabled: true,
    penDoubleTap: { enabled: true, action: 'undo', windowMs: 1000 },
  });
  assert.equal(selected.fingerOnlyEnabled, false);
  assert.equal(selected.penDoubleTap.windowMs, 500);
  assert.deepEqual(selected.fingerLongPress, DEFAULT_ANDROID_INPUT_PREFERENCES.fingerLongPress);
  assert.deepEqual(
    normalizeAndroidInputPreferences({ fingerLongPress: { enabled: true, action: 'undo' } }).fingerLongPress,
    { enabled: true, action: 'togglePenEraser' },
  );
  writeAndroidInputPreferences(storage, selected);
  assert.equal(values.has(ANDROID_INPUT_PREFERENCES_KEY), true);
  assert.deepEqual(readAndroidInputPreferences(storage), selected);
  assert.deepEqual(normalizeAndroidInputPreferences(null), DEFAULT_ANDROID_INPUT_PREFERENCES);
  const fingerOnly = normalizeAndroidInputPreferences({ fingerOnlyEnabled: true });
  assert.equal(fingerOnly.fingerWritingEnabled, true);
  assert.equal(androidInputModeFromPreferences(fingerOnly), 'finger-only');
});

test('finger long press requires one eligible, still touch in Android write mode', () => {
  const contact = {
    enabled: true,
    fingerWritingEnabled: true,
    fingerOnlyEnabled: false,
    mode: 'write' as const,
    pointerType: 'touch',
    isPrimary: true,
    stylusContactActive: false,
    contactCount: 1,
    rejectedByInputGuard: false,
    elapsedMs: 650,
    durationMs: 650,
    movementPx: 8,
  };
  assert.equal(shouldRecognizeAndroidFingerLongPress(contact), true);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, enabled: false }), false);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, fingerWritingEnabled: false, fingerOnlyEnabled: true }), true);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, pointerType: 'pen' }), false);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, isPrimary: false }), false);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, stylusContactActive: true }), false);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, contactCount: 2 }), false);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, rejectedByInputGuard: true }), false);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, elapsedMs: 649 }), false);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, movementPx: 8.1 }), false);
  assert.equal(shouldRecognizeAndroidFingerLongPress({ ...contact, mode: 'scroll' }), false);
});

test('Android multi-finger shortcuts default to undo, redo, and fit page and persist independently', () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const selected = normalizeAndroidInputPreferences({
    multiTouchGestures: {
      oneFingerDoubleTap: { enabled: true, action: 'calculator' },
      oneFingerTripleTap: { enabled: true, action: 'togglePreviousTool' },
      twoFingerTap: { enabled: true, action: 'fitWidth' },
      twoFingerDoubleTap: { enabled: false, action: 'calculator' },
      twoFingerTripleTap: { enabled: true, action: 'togglePreviousTool' },
      threeFingerTap: { enabled: true, action: 'fitPage' },
      threeFingerDoubleTap: { enabled: true, action: 'undo' },
      threeFingerTripleTap: { enabled: true, action: 'redo' },
      tapIntervalMs: 420,
    },
  });
  assert.deepEqual(selected.multiTouchGestures, {
    oneFingerDoubleTap: { enabled: true, action: 'calculator' },
    oneFingerTripleTap: { enabled: true, action: 'togglePreviousTool' },
    twoFingerTap: { enabled: true, action: 'fitWidth' },
    twoFingerDoubleTap: { enabled: false, action: 'calculator' },
    twoFingerTripleTap: { enabled: true, action: 'togglePreviousTool' },
    threeFingerTap: { enabled: true, action: 'fitPage' },
    threeFingerDoubleTap: { enabled: true, action: 'undo' },
    threeFingerTripleTap: { enabled: true, action: 'redo' },
    tapIntervalMs: 420,
  });
  writeAndroidInputPreferences(storage, selected);
  assert.deepEqual(readAndroidInputPreferences(storage), selected);
  const legacy = normalizeAndroidInputPreferences({
    multiTouchGestures: {
      twoFingerDoubleTap: { enabled: false, action: 'calculator' },
      twoFingerTripleTap: { enabled: true, action: 'redo' },
      twoFingerTap: { enabled: true, action: 'nextPage' },
      threeFingerTap: { enabled: true, action: 'fitPage' },
    },
  });
  assert.equal(legacy.multiTouchGestures.twoFingerDoubleTap.enabled, false);
  assert.equal(legacy.multiTouchGestures.twoFingerTap.action, 'nextPage');
  assert.equal(legacy.multiTouchGestures.twoFingerTripleTap.enabled, true);
  assert.equal(legacy.multiTouchGestures.oneFingerDoubleTap.enabled, false);
  assert.equal(legacy.multiTouchGestures.oneFingerTripleTap.enabled, false);
  assert.equal(legacy.multiTouchGestures.threeFingerDoubleTap.enabled, false);
  assert.equal(legacy.multiTouchGestures.threeFingerTripleTap.enabled, false);
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.oneFingerDoubleTap.enabled, false);
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.oneFingerTripleTap.enabled, false);
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.twoFingerTap.enabled, false);
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.twoFingerDoubleTap.action, 'undo');
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.twoFingerTripleTap.action, 'redo');
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.threeFingerTap.action, 'fitPage');
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.threeFingerDoubleTap.enabled, false);
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.threeFingerTripleTap.enabled, false);
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 1, 2), 'calculator');
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 1, 3), 'togglePreviousTool');
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 2, 1), 'fitWidth');
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 2, 2), null);
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 2, 3), 'togglePreviousTool');
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 3, 1), 'fitPage');
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 3, 2), 'undo');
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 3, 3), 'redo');
});

test('Windows touchscreen shortcuts have separate storage and are disabled by default', () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const defaults = readWindowsScreenTouchGestures(storage);
  for (const id of [
    'oneFingerDoubleTap', 'oneFingerTripleTap', 'twoFingerDoubleTap',
    'twoFingerTap', 'twoFingerTripleTap', 'threeFingerTap', 'threeFingerDoubleTap', 'threeFingerTripleTap',
  ] as const) {
    assert.equal(defaults[id].enabled, false);
  }

  const selected = normalizeWindowsScreenTouchGestures({
    oneFingerDoubleTap: { enabled: true, action: 'fitPage' },
    twoFingerTripleTap: { enabled: true, action: 'redo' },
    tapIntervalMs: 700,
  });
  assert.equal(selected.tapIntervalMs, 500);
  writeWindowsScreenTouchGestures(storage, selected);
  assert.equal(values.has(WINDOWS_SCREEN_TOUCH_GESTURES_KEY), true);
  assert.equal(values.has(ANDROID_INPUT_PREFERENCES_KEY), false);
  assert.deepEqual(readWindowsScreenTouchGestures(storage), selected);
  assert.deepEqual(DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES, defaults);
});

test('Android preferences survive reload without overwriting Windows preference keys', () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const windows = normalizeWindowsScreenTouchGestures({
    twoFingerTap: { enabled: true, action: 'undo' },
    tapIntervalMs: 420,
  });
  writeWindowsScreenTouchGestures(storage, windows);
  const windowsStoredValue = values.get(WINDOWS_SCREEN_TOUCH_GESTURES_KEY);

  const android = normalizeAndroidInputPreferences({
    fingerWritingEnabled: true,
    fingerOnlyEnabled: true,
    penDoubleTap: { enabled: true, action: 'redo', windowMs: 280 },
  });
  writeAndroidInputPreferences(storage, android);

  assert.deepEqual(readAndroidInputPreferences(storage), android);
  assert.deepEqual(readWindowsScreenTouchGestures(storage), windows);
  assert.equal(values.get(WINDOWS_SCREEN_TOUCH_GESTURES_KEY), windowsStoredValue);
  assert.deepEqual(
    [...values.keys()].sort(),
    [ANDROID_INPUT_PREFERENCES_KEY, WINDOWS_SCREEN_TOUCH_GESTURES_KEY].sort(),
  );
});

test('Android screen tap recognition accepts one to three stationary fingers and rejects movement', () => {
  const firstTap = {
    fingerCount: 2, x: 120, y: 150, startedAt: 1000, endedAt: 1100, moved: false,
  };
  assert.equal(shouldRecognizeAndroidMultiTouchTap(firstTap), true);
  assert.equal(shouldRecognizeAndroidMultiTouchTap({ ...firstTap, moved: true }), false);
  assert.equal(shouldRecognizeAndroidMultiTouchTap({ ...firstTap, endedAt: 1300 }), false);
  assert.equal(shouldRecognizeAndroidMultiTouchTap({ ...firstTap, fingerCount: 1 }), true);
  assert.equal(shouldRecognizeAndroidMultiTouchTap({ ...firstTap, fingerCount: 4 }), false);
  assert.equal(shouldJoinAndroidTwoFingerTapSequence(
    { taps: 1, x: 120, y: 150, endedAt: 1100 },
    { ...firstTap, startedAt: 1400 },
    340,
  ), true);
  assert.equal(shouldJoinAndroidTwoFingerTapSequence(
    { taps: 1, x: 120, y: 150, endedAt: 1100 },
    { ...firstTap, fingerCount: 3, startedAt: 1200 },
    340,
  ), false);
  assert.equal(shouldJoinAndroidTwoFingerTapSequence(
    { taps: 1, x: 120, y: 150, endedAt: 1100 },
    { ...firstTap, x: 300, startedAt: 1200 },
    340,
  ), false);
  assert.equal(shouldJoinAndroidMultiTouchTapSequence(
    { fingerCount: 1, taps: 1, x: 120, y: 150, endedAt: 1100 },
    { ...firstTap, fingerCount: 1, startedAt: 1400 },
    340,
  ), true);
  assert.equal(shouldJoinAndroidMultiTouchTapSequence(
    { fingerCount: 3, taps: 1, x: 120, y: 150, endedAt: 1100 },
    { ...firstTap, fingerCount: 2, startedAt: 1200 },
    340,
  ), false);
});

test('one-finger shortcuts are suppressed whenever Android finger writing is enabled', () => {
  assert.equal(shouldAllowAndroidSingleFingerShortcut(false), true);
  assert.equal(shouldAllowAndroidSingleFingerShortcut(true), false);
});

test('Android multi-tap sequences arbitrate double, triple, and three-finger single actions', () => {
  const settings = normalizeAndroidInputPreferences({
    multiTouchGestures: {
      oneFingerDoubleTap: { enabled: true, action: 'undo' },
      oneFingerTripleTap: { enabled: true, action: 'redo' },
      threeFingerTap: { enabled: true, action: 'fitPage' },
      threeFingerDoubleTap: { enabled: true, action: 'calculator' },
      threeFingerTripleTap: { enabled: true, action: 'redo' },
    },
  }).multiTouchGestures;
  const firstOneFingerTap = { fingerCount: 1, x: 120, y: 150, startedAt: 1000, endedAt: 1080, moved: false };
  const secondOneFingerTap = { ...firstOneFingerTap, startedAt: 1200, endedAt: 1280 };
  const thirdOneFingerTap = { ...firstOneFingerTap, startedAt: 1400, endedAt: 1480 };
  const first = advanceAndroidMultiTouchTapSequence(settings, null, firstOneFingerTap, 340);
  assert.equal(first.sequence?.taps, 1);
  assert.deepEqual(first.actions, []);
  const second = advanceAndroidMultiTouchTapSequence(settings, first.sequence, secondOneFingerTap, 340);
  assert.equal(second.sequence?.taps, 2);
  assert.deepEqual(second.actions, []);
  const third = advanceAndroidMultiTouchTapSequence(settings, second.sequence, thirdOneFingerTap, 340);
  assert.equal(third.sequence, null);
  assert.deepEqual(third.actions, ['redo']);

  const firstThreeFingerTap = { ...firstOneFingerTap, fingerCount: 3 };
  const pendingSingle = advanceAndroidMultiTouchTapSequence(settings, null, firstThreeFingerTap, 340);
  assert.equal(pendingSingle.sequence?.taps, 1);
  assert.deepEqual(settleAndroidMultiTouchTapSequence(settings, pendingSingle.sequence!), ['fitPage']);
  const secondThreeFingerTap = { ...firstThreeFingerTap, startedAt: 1200, endedAt: 1280 };
  const pendingDouble = advanceAndroidMultiTouchTapSequence(settings, pendingSingle.sequence, secondThreeFingerTap, 340);
  assert.equal(pendingDouble.sequence?.taps, 2);
  assert.deepEqual(pendingDouble.actions, []);
  assert.deepEqual(settleAndroidMultiTouchTapSequence(settings, pendingDouble.sequence!), ['calculator']);

  const threeFingerSinglesOnly = normalizeAndroidInputPreferences({
    multiTouchGestures: {
      threeFingerTap: { enabled: true, action: 'fitPage' },
      threeFingerTripleTap: { enabled: true, action: 'redo' },
    },
  }).multiTouchGestures;
  const pendingIncompleteTriple = advanceAndroidMultiTouchTapSequence(threeFingerSinglesOnly, null, firstThreeFingerTap, 340);
  const secondIncompleteTriple = advanceAndroidMultiTouchTapSequence(threeFingerSinglesOnly, pendingIncompleteTriple.sequence, secondThreeFingerTap, 340);
  assert.deepEqual(settleAndroidMultiTouchTapSequence(threeFingerSinglesOnly, secondIncompleteTriple.sequence!), ['fitPage', 'fitPage']);
});

test('two-finger single taps can be assigned and are delayed only when needed to distinguish a multi-tap', () => {
  const singleOnly = normalizeAndroidInputPreferences({
    multiTouchGestures: {
      twoFingerTap: { enabled: true, action: 'fitWidth' },
      twoFingerDoubleTap: { enabled: false, action: 'undo' },
      twoFingerTripleTap: { enabled: false, action: 'redo' },
    },
  }).multiTouchGestures;
  const tap = (startedAt: number) => ({
    fingerCount: 2, x: 120, y: 150, startedAt, endedAt: startedAt + 80, moved: false,
  });
  assert.deepEqual(
    advanceAndroidMultiTouchTapSequence(singleOnly, null, tap(1000), 340).actions,
    ['fitWidth'],
  );

  const singleAndDouble = normalizeAndroidInputPreferences({
    multiTouchGestures: {
      twoFingerTap: { enabled: true, action: 'nextPage' },
      twoFingerDoubleTap: { enabled: true, action: 'undo' },
      twoFingerTripleTap: { enabled: false, action: 'redo' },
    },
  }).multiTouchGestures;
  const first = advanceAndroidMultiTouchTapSequence(singleAndDouble, null, tap(2000), 340);
  assert.deepEqual(first.actions, []);
  assert.deepEqual(settleAndroidMultiTouchTapSequence(singleAndDouble, first.sequence!), ['nextPage']);

  const second = advanceAndroidMultiTouchTapSequence(singleAndDouble, first.sequence, tap(2200), 340);
  assert.deepEqual(second.actions, ['undo']);
});

test('three-finger single, double, and triple actions wait until the tap count is clear', () => {
  const settings = normalizeAndroidInputPreferences({
    multiTouchGestures: {
      threeFingerTap: { enabled: true, action: 'fitPage' },
      threeFingerDoubleTap: { enabled: true, action: 'undo' },
      threeFingerTripleTap: { enabled: true, action: 'redo' },
    },
  }).multiTouchGestures;
  const tap = (startedAt: number) => ({
    fingerCount: 3, x: 120, y: 150, startedAt, endedAt: startedAt + 80, moved: false,
  });

  const single = advanceAndroidMultiTouchTapSequence(settings, null, tap(1000), 340);
  assert.deepEqual(single.actions, []);
  assert.deepEqual(settleAndroidMultiTouchTapSequence(settings, single.sequence!), ['fitPage']);

  const firstDouble = advanceAndroidMultiTouchTapSequence(settings, null, tap(2000), 340);
  const secondDouble = advanceAndroidMultiTouchTapSequence(settings, firstDouble.sequence, tap(2200), 340);
  assert.deepEqual(secondDouble.actions, []);
  assert.deepEqual(settleAndroidMultiTouchTapSequence(settings, secondDouble.sequence!), ['undo']);

  const firstTriple = advanceAndroidMultiTouchTapSequence(settings, null, tap(3000), 340);
  const secondTriple = advanceAndroidMultiTouchTapSequence(settings, firstTriple.sequence, tap(3200), 340);
  assert.deepEqual(secondTriple.actions, []);
  const thirdTriple = advanceAndroidMultiTouchTapSequence(settings, secondTriple.sequence, tap(3400), 340);
  assert.deepEqual(thirdTriple.actions, ['redo']);
  assert.equal(thirdTriple.sequence, null);

  const moved = advanceAndroidMultiTouchTapSequence(settings, null, { ...tap(4000), moved: true }, 340);
  assert.deepEqual(moved.actions, []);
  assert.equal(moved.sequence, null);
});

test('Android pen double tap accepts only short nearby stylus taps within the chosen interval', () => {
  const first = { x: 100, y: 80, startedAt: 1000, endedAt: 1050 };
  assert.equal(shouldRecognizeAndroidPenDoubleTap(true, 300, first, {
    x: 103, y: 83, startedAt: 1200, endedAt: 1250,
  }), true);
  // Two Arabic dots sit about 10px apart: that must never count as a double-tap.
  assert.equal(shouldRecognizeAndroidPenDoubleTap(true, 300, first, {
    x: 110, y: 84, startedAt: 1200, endedAt: 1250,
  }), false);
  assert.equal(shouldRecognizeAndroidPenDoubleTap(false, 300, first, {
    x: 100, y: 80, startedAt: 1200, endedAt: 1250,
  }), false);
  assert.equal(shouldRecognizeAndroidPenDoubleTap(true, 300, first, {
    x: 200, y: 80, startedAt: 1200, endedAt: 1250,
  }), false);
  assert.equal(shouldRecognizeAndroidPenDoubleTap(true, 300, first, {
    x: 100, y: 80, startedAt: 1400, endedAt: 1450,
  }), false);
});

test('Android pen stroke replays all buffered movement samples in order', () => {
  const buffered = [
    { x: 100, y: 80, pressure: 0.12 },
    { x: 104, y: 83, pressure: 0.38 },
    { x: 109, y: 88, pressure: 0.72 },
  ];
  const replayed: typeof buffered = [];
  replayBufferedAndroidPenMoves(buffered, (sample) => replayed.push(sample));
  assert.deepEqual(replayed, buffered);
});

test('Android pen shortcut starts forwarding only after meaningful movement or a bounded buffer', () => {
  assert.equal(shouldStartAndroidPenStroke({ x: 0, y: 0 }, { x: 7, y: 0 }, 10), false);
  assert.equal(shouldStartAndroidPenStroke({ x: 0, y: 0 }, { x: 8.1, y: 0 }, 10), true);
  assert.equal(shouldStartAndroidPenStroke({ x: 0, y: 0 }, { x: 0, y: 0 }, ANDROID_PEN_MOVE_BUFFER_LIMIT), true);
});

test('Android auto routing blocks touch only during active stylus contact', () => {
  assert.equal(shouldBlockTouchDuringStylusContact('touch', true, true), true);
  assert.equal(shouldBlockTouchDuringStylusContact('touch', false, true), false);
  assert.equal(shouldBlockTouchDuringStylusContact('pen', true, true), false);
  assert.equal(shouldBlockTouchDuringStylusContact('touch', true, false), false);
});

test('Android stylus guard survives lost capture but releases immediately on real termination', () => {
  assert.equal(shouldDeferAndroidStylusGuardRelease('pen', 'lostpointercapture', true), true);
  assert.equal(shouldDeferAndroidStylusGuardRelease('pen', 'pointerup', true), false);
  assert.equal(shouldDeferAndroidStylusGuardRelease('pen', 'pointercancel', true), false);
  assert.equal(shouldDeferAndroidStylusGuardRelease('touch', 'lostpointercapture', true), false);
  assert.equal(shouldDeferAndroidStylusGuardRelease('pen', 'lostpointercapture', false), false);
  assert.equal(ANDROID_STYLUS_CAPTURE_RECOVERY_MS, 180);
});

test('Android finger writing is enabled only by its toggle and pen-only mode still permits finger panning', () => {
  assert.equal(canUseAnnotationPointer('touch', true, false, false), false);
  assert.equal(canUseAnnotationPointer('touch', true, true, false), true);
  assert.equal(canUseAnnotationPointer('pen', true, false, false), true);
  assert.equal(canUseAnnotationPointer('mouse', true, false, true), true);
  assert.equal(canUseAnnotationPointer('touch', false, true, false), false);
  assert.equal(shouldAllowPointerPanning('touch', false, true, false), true);
  assert.equal(shouldAllowPointerPanning('touch', false, true, true), false);
  assert.equal(shouldAllowPointerPanning('pen', false, true, false), false);
  assert.equal(shouldAllowPointerPanning('touch', false, false, false), false);
});

test('desktop mouse can draw with an active writing tool but remains scroll-only in scroll mode', () => {
  assert.equal(canUseAnnotationPointer('mouse', false, false, true), true);
  assert.equal(canUseAnnotationPointer('mouse', false, false, false), false);
});

test('teacher selection owns the workspace pointer stream on every device', () => {
  assert.equal(shouldYieldWorkspacePointerToTeacherSelection(true), true);
  assert.equal(shouldYieldWorkspacePointerToTeacherSelection(false), false);
});

test('only a selected annotation receives scroll-mode drags instead of page panning', () => {
  for (const pointerType of ['touch', 'pen', 'mouse']) {
    assert.equal(shouldMoveSelectedAnnotationInScrollMode('scroll', pointerType, true), true);
    assert.equal(shouldMoveSelectedAnnotationInScrollMode('scroll', pointerType, false), false);
    assert.equal(shouldMoveSelectedAnnotationInScrollMode('write', pointerType, true), false);
  }
  assert.equal(shouldMoveSelectedAnnotationInScrollMode('scroll', 'unknown', true), false);
});

test('fling distance scales with swipe force and runs well past 460ms', () => {
  const travel = (v: number) => {
    let vx = 0, vy = v, y = 0, t = 0;
    while (isPointerFlingActive(vx, vy) && t < POINTER_FLING_MAX_MS) {
      const step = pointerFlingStep(vx, vy, 16);
      y += step.deltaY; vy = step.velocityY; t += 16;
    }
    return { y, t };
  };
  const soft = travel(0.8), medium = travel(2.4), hard = travel(6);
  assert.ok(soft.y < medium.y && medium.y < hard.y);
  assert.ok(hard.y > medium.y * 2);
  assert.ok(hard.t > 1000 && hard.t <= POINTER_FLING_MAX_MS);
});

test('release velocity uses a 100ms sample window and ignores stale samples', () => {
  let samples = pushPointerPanSample([], 0, 0, 0);
  for (let t = 16; t <= 96; t += 16) samples = pushPointerPanSample(samples, t, 0, 40);
  const v = pointerPanVelocityFromSamples(samples, 100);
  assert.ok(v && Math.abs(v.velocityY - 2.5) < 0.01);
  assert.equal(pointerPanVelocityFromSamples(pushPointerPanSample([], 0, 0, 0), 10), null);
});
