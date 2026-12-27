import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  isAppFastScrollActive, isAppInteractionRenderHeld, isAppPinchZoomActive, isAppScrollRenderHeld, setAppInteractionRenderHold,
  setAppPinchZoomHold, setAppScrollRenderHold, setAppScrollRenderHoldForSource, shouldPauseBackgroundRender,
  subscribeAppRenderHolds,
} from './app-render-holds';

test('writing pauses neighbor work but never pauses the active page', () => {
  setAppInteractionRenderHold('page-a:1', true);
  assert.equal(shouldPauseBackgroundRender(0), false);
  assert.equal(shouldPauseBackgroundRender(1), true);
  assert.equal(shouldPauseBackgroundRender(2), true);
  assert.equal(shouldPauseBackgroundRender(-1), true);
  setAppInteractionRenderHold('page-a:1', false);
  assert.equal(shouldPauseBackgroundRender(1), false);
});

test('multiple active interactions keep background work paused until the last one ends', () => {
  setAppInteractionRenderHold('page-a:1', true);
  setAppInteractionRenderHold('page-b:2', true);
  setAppInteractionRenderHold('page-a:1', false);
  assert.equal(shouldPauseBackgroundRender(1), true);
  setAppInteractionRenderHold('page-b:2', false);
  assert.equal(shouldPauseBackgroundRender(1), false);
});

test('a named interaction hold can be queried without confusing other active interactions', () => {
  setAppInteractionRenderHold('split-divider-resize', true);
  assert.equal(isAppInteractionRenderHeld(), true);
  assert.equal(isAppInteractionRenderHeld('split-divider-resize'), true);
  assert.equal(isAppInteractionRenderHeld('writing-page'), false);
  setAppInteractionRenderHold('split-divider-resize', false);
  assert.equal(isAppInteractionRenderHeld('split-divider-resize'), false);
});

test('scroll and writing holds release independently', () => {
  setAppScrollRenderHold(true);
  assert.equal(shouldPauseBackgroundRender(0), false);
  assert.equal(shouldPauseBackgroundRender(1), false);
  assert.equal(shouldPauseBackgroundRender(2), true);
  assert.equal(shouldPauseBackgroundRender(-3), true);
  assert.equal(shouldPauseBackgroundRender(-2), true);
  assert.equal(shouldPauseBackgroundRender(-1), true);
  setAppInteractionRenderHold('page-a:3', true);
  assert.equal(shouldPauseBackgroundRender(2), true);
  assert.equal(shouldPauseBackgroundRender(-3), true);
  setAppScrollRenderHold(false);
  assert.equal(shouldPauseBackgroundRender(1), true);
  setAppInteractionRenderHold('page-a:3', false);
  assert.equal(shouldPauseBackgroundRender(1), false);
});

test('fast and slow scroll modes change without releasing the motion hold', () => {
  setAppScrollRenderHold(false);
  setAppScrollRenderHold(true, false);
  assert.equal(isAppFastScrollActive(), false);
  setAppScrollRenderHold(true, true);
  assert.equal(isAppFastScrollActive(), true);
  setAppScrollRenderHold(true, false);
  assert.equal(isAppFastScrollActive(), false);
  setAppScrollRenderHold(false);
  assert.equal(isAppFastScrollActive(), false);
});

test('one reader cannot release another pane’s active scroll render hold', () => {
  setAppScrollRenderHoldForSource('reader:primary', false);
  setAppScrollRenderHoldForSource('reader:floating', false);
  setAppScrollRenderHoldForSource('reader:primary', true, false);
  setAppScrollRenderHoldForSource('reader:floating', true, true);
  setAppScrollRenderHoldForSource('reader:primary', false);
  assert.equal(isAppScrollRenderHeld(), true);
  assert.equal(isAppFastScrollActive(), true);
  setAppScrollRenderHoldForSource('reader:floating', true, false);
  assert.equal(isAppFastScrollActive(), false);
  setAppScrollRenderHoldForSource('reader:floating', false);
  assert.equal(isAppScrollRenderHeld(), false);
  assert.equal(isAppFastScrollActive(), false);
});

test('pinch zoom hold notifies PDF render schedulers only when its state changes', () => {
  setAppPinchZoomHold(false);
  let calls = 0;
  const unsubscribe = subscribeAppRenderHolds(() => { calls++; });
  setAppPinchZoomHold(true);
  setAppPinchZoomHold(true);
  assert.equal(isAppPinchZoomActive(), true);
  assert.equal(calls, 1);
  setAppPinchZoomHold(false);
  unsubscribe();
  assert.equal(isAppPinchZoomActive(), false);
  assert.equal(calls, 2);
});

test('hold changes wake schedulers and subscriptions can be removed', () => {
  let calls = 0;
  const unsubscribe = subscribeAppRenderHolds(() => { calls++; });
  setAppScrollRenderHold(true);
  unsubscribe();
  setAppScrollRenderHold(false);
  assert.equal(calls, 1);
});

test('the shared hold protects writing across PDF, PowerPoint, and annotation surfaces', () => {
  const annotation = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
  const pdf = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
  const pptx = readFileSync(new URL('../components/pptx-slide-canvas.tsx', import.meta.url), 'utf8');
  assert.match(annotation, /setAppInteractionRenderHold\(holdKey, true\)/);
  assert.match(annotation, /setAppInteractionRenderHold\(key, false\)/);
  assert.match(pdf, /shouldPausePdfRender\(job\.priority\(\), androidRuntime, job\.kind\)/);
  assert.match(pptx, /!shouldPauseBackgroundRender\(1\)/);
});
