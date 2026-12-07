import assert from 'node:assert/strict';
import test from 'node:test';
import { setAppScrollRenderHold } from './app-render-holds';
import { schedulePdfRenderContinuation, shouldPausePdfRender } from './pdf-render-scheduling';

test('Android scroll holds stop neighbor work but retain the active page', () => {
  setAppScrollRenderHold(true);
  try {
    assert.equal(shouldPausePdfRender(0, true), false);
    assert.equal(shouldPausePdfRender(-1, true), true);
    assert.equal(shouldPausePdfRender(1, true), true);
    assert.equal(shouldPausePdfRender(2, true), true);
    assert.equal(shouldPausePdfRender(1, false), true);
  } finally {
    setAppScrollRenderHold(false);
  }
});

test('Android render continuation yields through a frame and task only during motion', () => {
  const calls: string[] = [];
  const continueRendering = () => calls.push('continue');
  schedulePdfRenderContinuation(continueRendering, {
    androidRuntime: true,
    motionActive: true,
    isAborted: () => false,
    requestFrame: (callback) => { calls.push('frame'); callback(); },
    scheduleTask: (callback) => { calls.push('task'); callback(); },
  });
  assert.deepEqual(calls, ['frame', 'task', 'continue']);
});

test('render continuation does not schedule more work after cancellation', () => {
  let continued = false;
  let frame: (() => void) | undefined;
  schedulePdfRenderContinuation(() => { continued = true; }, {
    androidRuntime: true,
    motionActive: true,
    isAborted: () => false,
    requestFrame: (callback) => { frame = callback; },
    scheduleTask: (callback) => callback(),
  });
  assert.ok(frame);
  frame!();
  // Cancellation between the frame callback and the next task must stop the render.
  // scheduleTask is synchronous here, so also cover an already-aborted request.
  let abortedContinuation = false;
  schedulePdfRenderContinuation(() => { abortedContinuation = true; }, {
    androidRuntime: true,
    motionActive: true,
    isAborted: () => true,
    requestFrame: () => assert.fail('aborted work must not request a frame'),
    scheduleTask: (callback) => callback(),
  });
  assert.equal(continued, false);
  assert.equal(abortedContinuation, false);
});
