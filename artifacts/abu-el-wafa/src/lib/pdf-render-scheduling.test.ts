import assert from 'node:assert/strict';
import test from 'node:test';
import {
  setAppInteractionRenderHold, setAppPinchZoomHold, setAppScrollRenderHold,
} from './app-render-holds';
import {
  schedulePdfRenderContinuation, shouldPauseFastScrollExperimentRaster, shouldPausePdfRender,
  shouldPreemptPdfRenderForVisiblePage, shouldThrottleSettledFullRasterStart,
} from './pdf-render-scheduling';

test('preview-only experiment pauses only Android full rasters during fast scroll', () => {
  assert.equal(shouldPauseFastScrollExperimentRaster(true, true, true, true), true);
  assert.equal(shouldPauseFastScrollExperimentRaster(true, true, true, false), false);
  assert.equal(shouldPauseFastScrollExperimentRaster(true, true, false, true), false);
  assert.equal(shouldPauseFastScrollExperimentRaster(true, false, true, true), false);
  assert.equal(shouldPauseFastScrollExperimentRaster(false, true, true, true), false);
});

test('settled visible full rasters wait for the next frame only in the experiment', () => {
  const input = {
    experimentEnabled: true,
    androidRuntime: true,
    scrollHeld: false,
    fullRaster: true,
    priority: 0,
    frameGatePending: true,
  };
  assert.equal(shouldThrottleSettledFullRasterStart(input), true);
  assert.equal(shouldThrottleSettledFullRasterStart({ ...input, scrollHeld: true }), false);
  assert.equal(shouldThrottleSettledFullRasterStart({ ...input, priority: 2 }), false);
  assert.equal(shouldThrottleSettledFullRasterStart({ ...input, fullRaster: false }), false);
  assert.equal(shouldThrottleSettledFullRasterStart({ ...input, experimentEnabled: false }), false);
});

test('a visible page in either split pane preempts a lower-priority Android raster', () => {
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'full', priority: 1 },
    { kind: 'full', priority: 0 },
  ), true);
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'full', priority: 2 },
    { kind: 'full', priority: 0 },
  ), true);
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'full', priority: 0 },
    { kind: 'full', priority: 0 },
  ), false);
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'full', priority: 1 },
    { kind: 'full', priority: 1 },
  ), false);
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'preview', priority: 1 },
    { kind: 'full', priority: 0 },
  ), true, 'a current full raster should not wait behind an active preview');
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'motion-preview', priority: 0 },
    { kind: 'full', priority: 0 },
  ), true, 'settling ends motion previews when the current full raster is ready');
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'page-jump', priority: 0 },
    { kind: 'full', priority: 0 },
  ), true, 'the current full raster replaces a transient jump preview');
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'full', priority: 1 },
    { kind: 'preview', priority: 0 },
  ), false);
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'motion-preview', priority: 0.75 },
    { kind: 'motion-preview', priority: 0 },
  ), true, 'the current page preview preempts an older, lower-priority motion preview');
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'page-jump', priority: 1 },
    { kind: 'page-jump', priority: 0 },
  ), true, 'the target page jump preview preempts a lower-priority preview');
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'motion-preview', priority: 0 },
    { kind: 'motion-preview', priority: 0 },
  ), false, 'an equally important active target is allowed to finish');
  assert.equal(shouldPreemptPdfRenderForVisiblePage(
    { kind: 'motion-preview', priority: 0.75 },
    { kind: 'motion-preview', priority: 0.25 },
  ), false, 'non-current previews cannot preempt active work');
});

test('slow Android dragging allows visible motion previews but pauses full rasters', () => {
  setAppScrollRenderHold(false);
  setAppScrollRenderHold(true, false);
  try {
    assert.equal(shouldPausePdfRender(0, true), true);
    assert.equal(shouldPausePdfRender(1, true), true);
    assert.equal(shouldPausePdfRender(2, true), true);
    assert.equal(shouldPausePdfRender(0, true, 'tile'), true);
    assert.equal(shouldPausePdfRender(1, true, 'tile'), true);
    assert.equal(shouldPausePdfRender(2, true, 'tile'), true);
    assert.equal(shouldPausePdfRender(-3, true, 'preview'), true);
    assert.equal(shouldPausePdfRender(-2, true, 'preview'), true);
    assert.equal(shouldPausePdfRender(0, true, 'motion-preview'), false);
    assert.equal(shouldPausePdfRender(1, true, 'motion-preview'), false);
    assert.equal(shouldPausePdfRender(2, true, 'motion-preview'), true);
    assert.equal(shouldPausePdfRender(0, true, 'page-jump'), false);
    assert.equal(shouldPausePdfRender(1, true, 'page-jump'), true);
    setAppInteractionRenderHold('writing-page', true);
    assert.equal(shouldPausePdfRender(0, true), true);
    assert.equal(shouldPausePdfRender(1, true), true);
    assert.equal(shouldPausePdfRender(0, true, 'motion-preview'), true);
    setAppInteractionRenderHold('writing-page', false);
  } finally {
    setAppScrollRenderHold(false);
  }
  assert.equal(shouldPausePdfRender(0, true), false);
  assert.equal(shouldPausePdfRender(1, true), false);
  assert.equal(shouldPausePdfRender(2, true), false);
  assert.equal(shouldPausePdfRender(-1, true, 'preview'), false);
});

test('released Android flings keep full rasters paused and preserve visible previews and page jumps', () => {
  setAppScrollRenderHold(false);
  setAppScrollRenderHold(true, true);
  try {
    assert.equal(shouldPausePdfRender(0, true), true);
    assert.equal(shouldPausePdfRender(1, true), true);
    assert.equal(shouldPausePdfRender(2, true), true);
    assert.equal(shouldPausePdfRender(0, true, 'page-jump'), false);
    assert.equal(shouldPausePdfRender(1, true, 'page-jump'), true);
    assert.equal(shouldPausePdfRender(-3, true, 'preview'), true);
    assert.equal(shouldPausePdfRender(-2, true, 'preview'), true);
    assert.equal(shouldPausePdfRender(-1, true, 'preview'), true);
    assert.equal(shouldPausePdfRender(0, true, 'motion-preview'), false);
    assert.equal(shouldPausePdfRender(1, true, 'motion-preview'), false);
    assert.equal(shouldPausePdfRender(2, true, 'motion-preview'), true);
    assert.equal(shouldPausePdfRender(-0.25, true, 'tile'), true);
    assert.equal(shouldPausePdfRender(0.75, true, 'tile'), true);
    setAppInteractionRenderHold('writing-page', true);
    assert.equal(shouldPausePdfRender(-3, true, 'preview'), true);
    assert.equal(shouldPausePdfRender(0, true, 'motion-preview'), true);
    assert.equal(shouldPausePdfRender(-0.25, true, 'tile'), true);
    assert.equal(shouldPausePdfRender(0.75, true, 'tile'), true);
    setAppInteractionRenderHold('writing-page', false);

    setAppScrollRenderHold(true, false);
    assert.equal(shouldPausePdfRender(0, true), true);
    assert.equal(shouldPausePdfRender(1, true), true);
    assert.equal(shouldPausePdfRender(2, true), true);
    assert.equal(shouldPausePdfRender(-3, true, 'preview'), true);
  } finally {
    setAppScrollRenderHold(false);
  }
});

test('web and Windows pause full rasters during scroll but keep nearby previews available', () => {
  setAppScrollRenderHold(true);
  try {
    assert.equal(shouldPausePdfRender(0, false), true);
    assert.equal(shouldPausePdfRender(1, false), true);
    assert.equal(shouldPausePdfRender(2, false), true);
    assert.equal(shouldPausePdfRender(0, false, 'preview'), false);
    assert.equal(shouldPausePdfRender(1, false, 'preview'), false);
    assert.equal(shouldPausePdfRender(2, false, 'preview'), true);
    assert.equal(shouldPausePdfRender(0, false, 'page-jump'), false);
    assert.equal(shouldPausePdfRender(1, false, 'page-jump'), true);
  } finally {
    setAppScrollRenderHold(false);
  }
});

test('Android PDF raster work pauses during pinch zoom but other platforms do not', () => {
  setAppPinchZoomHold(true);
  try {
    assert.equal(shouldPausePdfRender(0, true), true);
    assert.equal(shouldPausePdfRender(1, true, 'preview'), true);
    assert.equal(shouldPausePdfRender(0, true, 'motion-preview'), true);
    assert.equal(shouldPausePdfRender(0, true, 'tile'), false);
    assert.equal(shouldPausePdfRender(1, true, 'tile'), false);
    assert.equal(shouldPausePdfRender(2, true, 'tile'), true);
    assert.equal(shouldPausePdfRender(0, false), false);
  } finally {
    setAppPinchZoomHold(false);
  }
});

test('Android motion yields each PDF.js continuation until a frame has been presented', () => {
  const frameCallbacks: Array<() => void> = [];
  const taskCallbacks: Array<() => void> = [];
  let continued = 0;
  let aborted = false;

  schedulePdfRenderContinuation(() => { continued++; }, {
    androidRuntime: true,
    motionActive: true,
    isAborted: () => aborted,
    requestFrame: (callback) => { frameCallbacks.push(callback); },
    scheduleTask: (callback) => { taskCallbacks.push(callback); },
  });
  assert.equal(continued, 0);
  assert.equal(frameCallbacks.length, 1);

  frameCallbacks.shift()!();
  assert.equal(continued, 0);
  assert.equal(taskCallbacks.length, 1);
  taskCallbacks.shift()!();
  assert.equal(continued, 1);

  schedulePdfRenderContinuation(() => { continued++; }, {
    androidRuntime: true,
    motionActive: true,
    isAborted: () => aborted,
    requestFrame: (callback) => { frameCallbacks.push(callback); },
    scheduleTask: (callback) => { taskCallbacks.push(callback); },
  });
  aborted = true;
  frameCallbacks.shift()!();
  taskCallbacks.shift()!();
  assert.equal(continued, 1);
});

test('visible browser previews yield each PDF.js continuation during scrolling', () => {
  const frameCallbacks: Array<() => void> = [];
  const taskCallbacks: Array<() => void> = [];
  let continued = 0;
  schedulePdfRenderContinuation(() => { continued++; }, {
    androidRuntime: false,
    motionActive: true,
    yieldDuringMotion: true,
    isAborted: () => false,
    requestFrame: (callback) => { frameCallbacks.push(callback); },
    scheduleTask: (callback) => { taskCallbacks.push(callback); },
  });
  assert.equal(continued, 0);
  frameCallbacks.shift()!();
  assert.equal(continued, 0);
  taskCallbacks.shift()!();
  assert.equal(continued, 1);
});

test('aborted work does not schedule another frame', () => {
  schedulePdfRenderContinuation(() => assert.fail('aborted work must not continue'), {
    androidRuntime: true,
    motionActive: true,
    isAborted: () => true,
    requestFrame: () => assert.fail('aborted work must not request a frame'),
    scheduleTask: (callback) => callback(),
  });
});

test('idle Android and browser rendering continue without extra scheduling', () => {
  let continued = 0;
  const shouldNotSchedule = () => assert.fail('continuation should not schedule while idle or outside Android');
  schedulePdfRenderContinuation(() => { continued++; }, {
    androidRuntime: true,
    motionActive: false,
    isAborted: () => false,
    requestFrame: shouldNotSchedule,
    scheduleTask: shouldNotSchedule,
  });
  schedulePdfRenderContinuation(() => { continued++; }, {
    androidRuntime: false,
    motionActive: true,
    isAborted: () => false,
    requestFrame: shouldNotSchedule,
    scheduleTask: shouldNotSchedule,
  });
  assert.equal(continued, 2);
});
