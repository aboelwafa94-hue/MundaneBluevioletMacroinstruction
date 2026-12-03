import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  MAX_POINTER_FLING_CARRY_SPEED, MAX_POINTER_FLING_SPEED, POINTER_FLING_CARRY_FACTOR,
  POINTER_FLING_DECAY_MS, POINTER_FLING_MAX_MS, POINTER_FLING_STOP_SPEED,
} from './pointer-pan';

const canvas = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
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

test('a hold stops prefetch rasters but never pages at on-screen priority', () => {
  assert.match(canvas, /const OFFSCREEN_PRIORITY = 2;/);
  assert.match(canvas, /export function setPdfRenderHold\(hold: boolean\)/);
  assert.match(canvas, /if \(holdOffscreenRenders && queue\[0\]\.priority >= OFFSCREEN_PRIORITY\) return;/);
  assert.match(canvas, /if \(active < MAX_CONCURRENT && !\(holdOffscreenRenders && priority >= OFFSCREEN_PRIORITY\)\) job\.start\(\);/);
  assert.match(canvas, /if \(!hold\) drainQueue\(\);/);
});

test('the reader only holds the render window on Android while a fling runs', () => {
  assert.match(workspace, /const handleFlingStateChange = useCallback\(\(active: boolean\) => \{\s*if \(!androidAutoInputRouting\) return;/);
  assert.match(workspace, /flingRenderHoldRef\.current = active;\s*setPdfRenderHold\(active\);/);
  assert.match(workspace, /const nextPad = renderWindowForNeighbors\(renderNeighborsRef\.current,\s*flingRenderHoldRef\.current\s*\? \{ back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING \}\s*: renderWindowPadding\(speed, extent \|\| 1\)\);/);
  assert.match(workspace, /horizontalPanLockedRef,\s*handleFlingStateChange,\s*\);/);
  assert.match(workspace, /flingRenderHoldRef\.current = false;\s*setPdfRenderHold\(false\);/);
});

test('the fling reports its start and both of its ends', () => {
  assert.match(inputMode, /onFlingStateChange\?: \(active: boolean\) => void,/);
  assert.match(inputMode, /const onFlingStateChangeRef = useRef\(onFlingStateChange\);/);
  assert.match(inputMode, /momentumPan\.current = active;\s*onFlingStateChangeRef\.current\?\.\(true\);/);
  const ends = inputMode.match(/onFlingStateChangeRef\.current\?\.\(false\);/g) ?? [];
  assert.equal(ends.length, 2, 'the fling must clear the hold when it fades out and when it is cancelled');
});
