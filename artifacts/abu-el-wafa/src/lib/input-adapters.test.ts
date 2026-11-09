import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectRuntimeInputEnvironment, getPlatformInputAdapter, normalizeInputDeviceProfile,
  resolvePointerInteractionMode, shouldBlockTouchDuringStylusContact,
} from './input-adapters';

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

test('Android auto routing blocks touch only during active stylus contact', () => {
  assert.equal(shouldBlockTouchDuringStylusContact('touch', true, true), true);
  assert.equal(shouldBlockTouchDuringStylusContact('touch', false, true), false);
  assert.equal(shouldBlockTouchDuringStylusContact('pen', true, true), false);
  assert.equal(shouldBlockTouchDuringStylusContact('touch', true, false), false);
});
