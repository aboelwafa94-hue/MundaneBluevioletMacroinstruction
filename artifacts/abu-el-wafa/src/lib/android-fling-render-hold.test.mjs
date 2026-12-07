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

test('the fling keeps its launch and decay while ending with a finer low-speed tail', () => {
  assert.equal(MAX_POINTER_FLING_SPEED, 7);
  assert.equal(POINTER_FLING_DECAY_MS, 375);
  assert.equal(POINTER_FLING_MAX_MS, 2600);
  assert.equal(POINTER_FLING_STOP_SPEED, 0.025);
  assert.equal(POINTER_FLING_CARRY_FACTOR, 0.55);
  assert.equal(MAX_POINTER_FLING_CARRY_SPEED, 10.5);
});

test('scroll holds allow only the active page and defer every neighbor raster and preview', () => {
  assert.match(canvas, /const previewPriority = \(\) => previewRenderPriority\(priorityRef\.current\);/);
  assert.match(renderWindow, /previewRenderPriority\(pagePriority: number\): number[\s\S]*?if \(pagePriority >= 2\) return 1\.5;/);
  assert.match(canvas, /export function setPdfRenderHold\(hold: boolean\)/);
  assert.match(canvas, /shouldPausePdfRender\(render\.priority\(\), androidRuntime\)/);
  assert.match(canvas, /!shouldPausePdfRender\(priority\(\), isAndroidTauriRuntime\(\)\)/);
  assert.match(canvas, /activePageRenders\.add\(activeTask\)/);
  assert.match(canvas, /retryAfterHoldRef\.current = true/);
  assert.match(canvas, /mainTask\.onContinue = \(continueRendering: \(\) => void\) => schedulePdfRenderContinuation/);
  assert.match(renderHold, /scrollMotionActive && priority > 0/);
  assert.match(renderHold, /activeInteractions\.size > 0 && priority > 0/);
  assert.match(renderHold, /setAppInteractionRenderHold/);
});

test('Android holds offscreen renders from finger drag through fling', () => {
  assert.match(workspace, /const handleScrollMotionStateChange = useCallback\(\(state: 'drag' \| 'fling' \| null\) => \{\s*if \(!androidAutoInputRouting\) return;\s*const active = state !== null;/);
  assert.match(workspace, /scrollMotionRenderHoldRef\.current = active;\s*setPdfRenderHold\(active\);/);
  assert.match(workspace, /const androidFingerMotion = scrollMotionRenderHoldRef\.current;/);
  assert.match(workspace, /androidFingerMotion \? MAX_FLING_PREVIEW_AHEAD : MAX_RENDER_AHEAD,/);
  assert.match(workspace, /androidFingerMotion \? ANDROID_FLING_PREVIEW_LOOKAHEAD_MS : undefined/);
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
  assert.match(workspace, /if \(now - lastScrollAt > FRAME_TIMING_ACTIVE_WINDOW_MS\) \{\s*frame = 0;\s*return;/);
  assert.match(workspace, /if \(!timestamps\.length\) timestamps = \[lastScrollAt\]/);
});
