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

test('the fling keeps its launch and decay while ending with a finer low-speed tail', () => {
  assert.equal(MAX_POINTER_FLING_SPEED, 7);
  assert.equal(POINTER_FLING_DECAY_MS, 325);
  assert.equal(POINTER_FLING_MAX_MS, 2600);
  assert.equal(POINTER_FLING_STOP_SPEED, 0.025);
  assert.equal(POINTER_FLING_CARRY_FACTOR, 0.55);
  assert.equal(MAX_POINTER_FLING_CARRY_SPEED, 10.5);
});

test('a hold stops full offscreen rasters but allows bounded lightweight previews below its threshold', () => {
  assert.match(canvas, /const OFFSCREEN_PRIORITY = 2;/);
  assert.match(canvas, /const previewPriority = previewRenderPriority\(priorityRef\.current\);/);
  assert.match(renderWindow, /previewRenderPriority\(pagePriority: number\): number[\s\S]*?if \(pagePriority >= 2\) return 1\.5;/);
  assert.match(canvas, /export function setPdfRenderHold\(hold: boolean\)/);
  assert.match(canvas, /if \(holdOffscreenRenders && queue\[0\]\.priority >= OFFSCREEN_PRIORITY\) return;/);
  assert.match(canvas, /if \(active < MAX_CONCURRENT && !\(holdOffscreenRenders && priority >= OFFSCREEN_PRIORITY\)\) job\.start\(\);/);
  assert.match(canvas, /if \(!hold\) drainQueue\(\);/);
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
  assert.match(inputMode, /e\.type === 'pointerup' && activePan\.exactTouchScroll/);
  assert.match(inputMode, /activePan\.samples = pushPointerPanSample\(activePan\.samples, releaseNow/);
});

test('the touch path uses exact finger gain without changing other pointer gain', () => {
  assert.match(inputMode, /pointerPanGain\(e\.pointerType, drag\.exactTouchScroll, gain, dragResistanceRef\.current, boost\)/);
});
