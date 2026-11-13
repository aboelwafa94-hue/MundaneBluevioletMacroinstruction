import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canUseAnnotationPointer, detectRuntimeInputEnvironment, getPlatformInputAdapter, inputDeviceProfilesForRuntime, normalizeInputDeviceProfile,
  resolvePointerInteractionMode, shouldAllowPointerPanning, shouldBlockTouchDuringStylusContact, shouldYieldWorkspacePointerToTeacherSelection,
} from './input-adapters';
import {
  ANDROID_PEN_MOVE_BUFFER_LIMIT,
  ANDROID_INPUT_PREFERENCES_KEY, DEFAULT_ANDROID_INPUT_PREFERENCES,
  getAndroidMultiTouchGestureAction, normalizeAndroidInputPreferences, readAndroidInputPreferences,
  replayBufferedAndroidPenMoves, shouldRecognizeAndroidPenDoubleTap, shouldStartAndroidPenStroke, writeAndroidInputPreferences,
  shouldJoinAndroidTwoFingerTapSequence, shouldRecognizeAndroidMultiTouchTap,
} from './android-input-preferences';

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
  assert.equal(inputDeviceProfilesForRuntime({ platform: 'windows', runtime: 'tauri' }).some(({ value }) => value === 'tact'), true);
});

test('reports only pointer capabilities actually present in a pen event', () => {
  const adapter = getPlatformInputAdapter('android');
  assert.deepEqual(adapter.read({
    pointerType: 'pen', pressure: 0.73, tiltX: 24, tiltY: -8, type: 'pointermove', buttons: 1,
  }), {
    platform: 'android', pointerType: 'pen', pressure: 0.73,
    tiltX: 24, tiltY: -8, tiltObserved: true, hovering: false,
  });
});

test('does not infer stylus pressure or tilt for mouse, touch, or an unreported pen tilt', () => {
  const adapter = getPlatformInputAdapter('windows');
  assert.deepEqual(
    adapter.read({ pointerType: 'mouse', pressure: 0.5, tiltX: 40, tiltY: 10, type: 'pointermove', buttons: 0 }),
    { platform: 'windows', pointerType: 'mouse', pressure: null, tiltX: null, tiltY: null, tiltObserved: false, hovering: false },
  );
  assert.deepEqual(
    adapter.read({ pointerType: 'pen', pressure: 0, tiltX: 0, tiltY: 0, type: 'pointermove', buttons: 0 }),
    { platform: 'windows', pointerType: 'pen', pressure: 0, tiltX: 0, tiltY: 0, tiltObserved: false, hovering: true },
  );
  assert.deepEqual(
    adapter.read({ pointerType: 'touch', pressure: 0.9, type: 'pointerdown', buttons: 1 }),
    { platform: 'windows', pointerType: 'touch', pressure: null, tiltX: null, tiltY: null, tiltObserved: false, hovering: false },
  );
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
  assert.equal(selected.penDoubleTap.windowMs, 500);
  writeAndroidInputPreferences(storage, selected);
  assert.equal(values.has(ANDROID_INPUT_PREFERENCES_KEY), true);
  assert.deepEqual(readAndroidInputPreferences(storage), selected);
  assert.deepEqual(normalizeAndroidInputPreferences(null), DEFAULT_ANDROID_INPUT_PREFERENCES);
});

test('Android multi-finger shortcuts default to undo, redo, and fit page and persist independently', () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const selected = normalizeAndroidInputPreferences({
    multiTouchGestures: {
      twoFingerDoubleTap: { enabled: false, action: 'calculator' },
      twoFingerTripleTap: { enabled: true, action: 'togglePreviousTool' },
      threeFingerTap: { enabled: true, action: 'fitPage' },
      tapIntervalMs: 420,
    },
  });
  assert.deepEqual(selected.multiTouchGestures, {
    twoFingerDoubleTap: { enabled: false, action: 'calculator' },
    twoFingerTripleTap: { enabled: true, action: 'togglePreviousTool' },
    threeFingerTap: { enabled: true, action: 'fitPage' },
    tapIntervalMs: 420,
  });
  writeAndroidInputPreferences(storage, selected);
  assert.deepEqual(readAndroidInputPreferences(storage), selected);
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.twoFingerDoubleTap.action, 'undo');
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.twoFingerTripleTap.action, 'redo');
  assert.equal(DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.threeFingerTap.action, 'fitPage');
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 2, 2), null);
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 2, 3), 'togglePreviousTool');
  assert.equal(getAndroidMultiTouchGestureAction(selected.multiTouchGestures, 3, 1), 'fitPage');
});

test('Android multi-finger tap recognition rejects movement, long presses, and unrelated sequences', () => {
  const firstTap = {
    fingerCount: 2, x: 120, y: 150, startedAt: 1000, endedAt: 1100, moved: false,
  };
  assert.equal(shouldRecognizeAndroidMultiTouchTap(firstTap), true);
  assert.equal(shouldRecognizeAndroidMultiTouchTap({ ...firstTap, moved: true }), false);
  assert.equal(shouldRecognizeAndroidMultiTouchTap({ ...firstTap, endedAt: 1300 }), false);
  assert.equal(shouldRecognizeAndroidMultiTouchTap({ ...firstTap, fingerCount: 1 }), false);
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
});

test('Android pen double tap accepts only short nearby stylus taps within the chosen interval', () => {
  const first = { x: 100, y: 80, startedAt: 1000, endedAt: 1050 };
  assert.equal(shouldRecognizeAndroidPenDoubleTap(true, 300, first, {
    x: 110, y: 84, startedAt: 1200, endedAt: 1250,
  }), true);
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

test('teacher selection receives workspace pointer events only on the Windows desktop app', () => {
  assert.equal(shouldYieldWorkspacePointerToTeacherSelection(true, { platform: 'windows', runtime: 'tauri' }), true);
  assert.equal(shouldYieldWorkspacePointerToTeacherSelection(false, { platform: 'windows', runtime: 'tauri' }), false);
  assert.equal(shouldYieldWorkspacePointerToTeacherSelection(true, { platform: 'android', runtime: 'tauri' }), false);
  assert.equal(shouldYieldWorkspacePointerToTeacherSelection(true, { platform: 'windows', runtime: 'web' }), false);
});
