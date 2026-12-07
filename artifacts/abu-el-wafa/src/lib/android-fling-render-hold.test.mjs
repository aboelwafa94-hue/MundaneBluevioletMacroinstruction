import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  MAX_POINTER_FLING_CARRY_SPEED, MAX_POINTER_FLING_SPEED, POINTER_FLING_CARRY_FACTOR,
  POINTER_FLING_DECAY_MS, POINTER_FLING_MAX_MS, POINTER_FLING_STOP_SPEED,
} from './pointer-pan.ts';

const canvas = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const renderWindow = readFileSync(new URL('./scroll-render-window.ts', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const inputMode = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');
const renderHold = readFileSync(new URL('./app-render-holds.ts', import.meta.url), 'utf8');
const frameTiming = readFileSync(new URL('./frame-timing.ts', import.meta.url), 'utf8');

test('the fling keeps its launch and decay while ending with a finer low-speed tail', () => {
  assert.equal(MAX_POINTER_FLING_SPEED, 7);
  assert.equal(POINTER_FLING_DECAY_MS, 375);
  assert.equal(POINTER_FLING_MAX_MS, 2600);
  assert.equal(POINTER_FLING_STOP_SPEED, 0.025);
  assert.equal(POINTER_FLING_CARRY_FACTOR, 0.55);
  assert.equal(MAX_POINTER_FLING_CARRY_SPEED, 10.5);
});

test('scroll holds display cached previews only and cancel all queued rendering work', () => {
  assert.match(canvas, /const previewPriority = \(\) => previewRenderPriority\(priorityRef\.current\);/);
  assert.match(renderWindow, /previewRenderPriority\(pagePriority: number\): number[\s\S]*?if \(pagePriority >= 2\) return -1;/);
  assert.match(canvas, /const MAX_CONCURRENT = typeof window !== 'undefined' && isAndroidTauriRuntime\(\) \? 1 : 2/);
  assert.match(canvas, /joinPdfRenderFlight\(key\)/);
  assert.match(canvas, /flight\?\.complete\(cacheReady\)/);
  assert.match(canvas, /export function setPdfRenderHold\(hold: boolean\)/);
  assert.match(canvas, /shouldPauseBackgroundRender\(queue\[0\]\.priority\(\)\)/);
  assert.match(canvas, /!shouldPauseBackgroundRender\(priority\(\)\)/);
  assert.match(canvas, /if \(isAppScrollRenderHeld\(\)\) \{\s*for \(const job of \[\.\.\.queue\]\) \{\s*if \(shouldPauseBackgroundRender\(job\.priority\(\)\)\) job\.cancel\(\);/);
  assert.match(canvas, /onScrollHoldCancel\?: \(\) => void/);
  assert.match(canvas, /if \(!signal\.aborted && isAppScrollRenderHeld\(\) && shouldPauseBackgroundRender\(priority\(\)\)\) \{\s*onScrollHoldCancel\?\.\(\);/);
  assert.match(canvas, /await acquire\(\(\) => priorityRef\.current, controller\.signal, \(\) => \{\s*cancellationReason = 'scroll-hold';\s*retryAfterHoldRef\.current = true;/);
  assert.match(canvas, /queue\.sort\(\(a, b\) => a\.priority\(\) - b\.priority\(\)/);
  assert.match(canvas, /activePageRenders\.add\(activeTask\)/);
  assert.match(canvas, /retryAfterHoldRef\.current = true/);
  assert.match(renderHold, /return scrollMotionActive \|\| \(activeInteractions\.size > 0 && priority !== 0\)/);
  assert.match(renderHold, /activeInteractions\.size > 0 && priority !== 0/);
  assert.match(renderHold, /setAppInteractionRenderHold/);
});

test('Android holds offscreen renders from finger drag through fling', () => {
  assert.match(workspace, /renderMotionUpdateRef\.current\(state\);/);
  assert.match(workspace, /const updateAndroidRenderMotion = useCallback/);
  assert.match(workspace, /adaptivePagePadding\(/);
  assert.match(workspace, /updateAndroidRenderMotion\('scroll'\)/);
  assert.doesNotMatch(workspace, /MAX_FLING_PREVIEW_AHEAD|ANDROID_FLING_PREVIEW_LOOKAHEAD_MS/);
  assert.match(workspace, /horizontalPanLockedRef,\s*handleScrollMotionStateChange,\s*\);/);
  assert.match(workspace, /scrollMotionRenderHoldRef\.current = false;\s*setPdfRenderHold\(false\);/);
});

test('touch motion reports drag, fling, and release states', () => {
  assert.match(inputMode, /onScrollMotionStateChange\?: \(state: 'drag' \| 'fling' \| null\) => void,/);
  assert.match(inputMode, /const onScrollMotionStateChangeRef = useRef\(onScrollMotionStateChange\);/);
  assert.match(inputMode, /onScrollMotionStateChangeRef\.current\?\.\('drag'\);/);
  assert.match(inputMode, /momentumPan\.current = active;\s*onScrollMotionStateChangeRef\.current\?\.\('fling'\);/);
  assert.match(inputMode, /onScrollMotionStateChangeRef\.current\?\.\(null\);/);
  assert.match(inputMode, /if \(activePan\.exactTouchScroll\) \{[\s\S]*?flushPendingTouchPan\(\s*activePan, e\.currentTarget/);
  assert.match(inputMode, /active\.samples = pushPointerPanSample\(active\.samples, at/);
});

test('Android finger movement is batched to one animation-frame write without scaling distance', () => {
  assert.match(inputMode, /if \(drag\.exactTouchScroll\) \{\s*if \(dx === 0 && dy === 0\) return;\s*accumulatePointerPanDelta\(drag\.pending, dx, dy\);/);
  assert.match(inputMode, /drag\.frame = requestAnimationFrame\(\(frameAt\) => \{\s*drag\.frame = 0;[\s\S]*?flushPendingTouchPan\(drag, surface/);
  assert.match(inputMode, /applyPointerPan\(surface, x, y, 1, lockHorizontal, bounds\)/);
  assert.match(inputMode, /pointerPanGain\(e\.pointerType, drag\.exactTouchScroll, gain, dragResistanceRef\.current, boost\)/);
});

test('frame timing reports observed cadence and excludes stationary tail frames', () => {
  assert.match(workspace, /FRAME_TIMING_ACTIVE_WINDOW_MS/);
  assert.match(workspace, /ANDROID_FRAME_SAMPLE_WINDOW_MS/);
  assert.match(frameTiming, /MIN_COMPARABLE_FRAME_COUNT = 600/);
  assert.match(workspace, /if \(now - Math\.max\(lastScrollAt, lastTouchEventAt\) > FRAME_TIMING_ACTIVE_WINDOW_MS\)/);
  assert.match(workspace, /summarizeFrameIntervals\(intervals/);
});
