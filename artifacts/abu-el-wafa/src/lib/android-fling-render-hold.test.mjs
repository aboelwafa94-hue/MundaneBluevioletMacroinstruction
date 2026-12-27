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
const renderScheduling = readFileSync(new URL('./pdf-render-scheduling.ts', import.meta.url), 'utf8');
const frameTiming = readFileSync(new URL('./frame-timing.ts', import.meta.url), 'utf8');
const runtimeDiagnostics = readFileSync(new URL('./pdf-runtime-diagnostics.ts', import.meta.url), 'utf8');

test('the fling keeps its launch and decay while ending with a finer low-speed tail', () => {
  assert.equal(MAX_POINTER_FLING_SPEED, 7);
  assert.equal(POINTER_FLING_DECAY_MS, 325);
  assert.equal(POINTER_FLING_MAX_MS, 2600);
  assert.equal(POINTER_FLING_STOP_SPEED, 0.025);
  assert.equal(POINTER_FLING_CARRY_FACTOR, 0.55);
  assert.equal(MAX_POINTER_FLING_CARRY_SPEED, 10.5);
});

test('Android touch flings use web glide tuning while retaining Android motion hooks', () => {
  assert.match(inputMode, /const releaseVelocity = dampPointerPanVelocity\([\s\S]*?releaseNow - activePan\.lastAt,\s*\)/);
  assert.match(inputMode, /activePan\.snapType,\s*activePan\.exactTouchScroll,\s*\)/,
    'exact Android finger scrolling still keeps its Android-specific motion hooks');
  assert.match(inputMode, /decayMs: POINTER_FLING_DECAY_MS,/);
  assert.match(inputMode, /stopSpeed: POINTER_FLING_STOP_SPEED,/);
  assert.match(inputMode, /maxDurationMs: POINTER_FLING_MAX_MS,/);
  assert.match(inputMode, /active\.decayMs,\s*\);/,
    'fling frames use the shared web integrator defaults, including the 80ms movement cap');
  assert.doesNotMatch(inputMode, /ANDROID_TOUCH_FLING_/);
  assert.match(inputMode, /if \(androidTouchGlide && \(movedX \|\| movedY\)\) onAndroidFlingFrameRef\.current\?\.\(\)/,
    'Android per-frame page measurement remains unchanged for this isolated trial');
});

test('Android yields visible cache-miss previews during motion and prioritizes current-page rasters after it settles', () => {
  assert.match(canvas, /const previewQueuePriority = \(\) => \{\s*if \(!androidDiagnosticsEnabled\) return previewRenderPriority\(priorityRef\.current\);\s*return isAppScrollRenderHeld\(\)\s*\?\s*motionPreviewPriorityRef\.current\s*:\s*settledPreviewRenderPriority\(priorityRef\.current\);\s*\};/);
  assert.match(renderWindow, /previewRenderPriority\(pagePriority: number\): number[\s\S]*?if \(pagePriority >= 2\) return -1;/);
  assert.match(canvas, /const MAX_CONCURRENT = typeof window !== 'undefined' && isAndroidTauriRuntime\(\) \? 1 : 2/);
  assert.match(canvas, /joinPdfRenderFlight\(key\)/);
  assert.match(canvas, /flight\?\.complete\(cacheReady\)/);
  assert.match(canvas, /export function setPdfRenderHold\(hold: boolean, fast\?: boolean\)/);
  assert.match(canvas, /isAppFastScrollActive\(\)/);
  assert.match(canvas, /pauseRenderJob\(render\.priority\(\), render\.kind, render\.fullRaster, androidRuntime\)/);
  assert.match(canvas, /!pauseRenderJob\(priority\(\), kind, fullRaster, isAndroidTauriRuntime\(\)\)/);
  assert.match(canvas, /if \(isAppScrollRenderHeld\(\)\)/);
  assert.match(canvas, /queue\.findIndex\(\(job\) => !job\.cancelled\s*&& !pauseRenderJob/);
  assert.match(canvas, /onScrollHoldCancel\?: \(\) => void/);
  assert.match(canvas, /isAppScrollRenderHeld\(\)\s*&&\s*pauseRenderJob\(priority\(\), kind, fullRaster, isAndroidTauriRuntime\(\)\)/);
  assert.match(renderScheduling, /if \(androidRuntime && isAppScrollRenderHeld\(\)\) \{\s*if \(kind === 'page-jump'\) return priority !== 0;\s*if \(kind === 'motion-preview'\) return priority > 1 \|\| isAppInteractionRenderHeld\(\);\s*return true;/);
  assert.match(canvas, /if \(androidDiagnosticsEnabled && isAppScrollRenderHeld\(\) && !pageJumpPreviewRef\.current\) \{\s*retryAfterHoldRef\.current = true;\s*return;\s*\}/);
  assert.match(canvas, /const visiblePreviewDuringMotion = \(motionRequested \|\| isAppScrollRenderHeld\(\)\)\s*&& motionPreviewPriorityRef\.current <= 1\s*&& !isAppInteractionRenderHeld\(\)\s*&& !isAppPinchZoomActive\(\);\s*const visibleMotionPreview = androidDiagnosticsEnabled\s*&& visiblePreviewDuringMotion/);
  assert.match(canvas, /const shouldGenerateNewPreview = !androidDiagnosticsEnabled\s*\|\|\s*pageJumpPreviewRef\.current\s*\|\|\s*\(isAppScrollRenderHeld\(\)\s*\?\s*motionPreviewPriorityRef\.current <= 1/);
  assert.match(canvas, /cancellationReason = 'scroll-hold';\s*retryAfterHoldRef\.current = true/);
  assert.match(canvas, /activePageRenders\.add\(activeTask\)/);
  assert.match(canvas, /mainTask\.onContinue = \(continueRendering: \(\) => void\) => schedulePdfRenderContinuation/);
  assert.match(canvas, /retryAfterHoldRef\.current = true/);
  assert.match(renderHold, /scrollMotionActive && priority !== 0 && priority !== 1/);
  assert.match(renderHold, /activeInteractions\.size > 0 && priority !== 0/);
  assert.match(renderHold, /setAppInteractionRenderHold/);
  assert.match(canvas, /shouldPreemptPdfRenderForVisiblePage/,
    'a visible page in either split pane must outrank lower-priority active rasters');
  assert.match(canvas, /priority: previewQueuePriority,[\s\S]{0,500}cancelForPriority: \(\) => \{[\s\S]{0,260}previewTask\.cancel\(\)/,
    'the active current-page raster must be able to preempt a leftover preview');
  assert.match(canvas, /activePageRenders\.add\(activeTask\);\s*unregisterActiveTask = \(\) => activePageRenders\.delete\(activeTask\);\s*if \(androidDiagnosticsEnabled\) drainQueue\(\);/,
    'newly active work must immediately notice a waiting priority-zero page');
});

test('PDF prefetch and render holds adapt to current motion', () => {
  assert.match(workspace, /renderMotionUpdateRef\.current\(state\);/);
  assert.match(workspace, /const updatePdfRenderMotion = useCallback/);
  assert.match(workspace, /fastScroll = isFastScrollSample\(speed, deltaPx, elapsedMs, isAppFastScrollActive\(\)\)/);
  assert.match(workspace, /updatePdfRenderMotion\('scroll', fastScroll\)/);
  assert.match(workspace, /adaptivePagePadding\(/);
  assert.match(workspace, /updatePdfRenderMotion\('scroll', fastScroll\)/);
  assert.doesNotMatch(workspace, /MAX_FLING_PREVIEW_AHEAD|ANDROID_FLING_PREVIEW_LOOKAHEAD_MS/);
  assert.match(workspace, /horizontalPanLockedRef,\s*handleScrollMotionStateChange,\s*handlePinchZoomStateChange,\s*handleAndroidFlingFrame,\s*\);/);
  assert.match(workspace, /scrollMotionRenderHoldRef\.current = false;\s*androidDragRenderHoldRef\.current = false;\s*androidFlingRenderHoldRef\.current = false;\s*setPdfRenderHoldForSource\(false, undefined, pdfScrollHoldSource\);/);
  assert.match(workspace, /A still finger is not motion/);
});

test('PageSlot timing is opt-in and page changes do not invalidate every slot', () => {
  assert.doesNotMatch(workspace, /currentPageNumber=\{page\}/);
  const slotPropsStart = workspace.indexOf('interface SlotProps {');
  const slotPropsEnd = workspace.indexOf('\n}', slotPropsStart);
  assert.ok(slotPropsStart >= 0 && slotPropsEnd > slotPropsStart);
  assert.doesNotMatch(workspace.slice(slotPropsStart, slotPropsEnd), /currentPageNumber/);
  assert.match(workspace, /const tracePageSlotCommit = isAndroidDeviceRuntime\(\)\s*&& isAndroidPdfMotionFrameTraceCaptureArmed\(\)/);
  assert.match(runtimeDiagnostics, /subscribeAppRenderHolds\(\(\) => \{\s*if \(isAppScrollRenderHeld\(\)\) \{\s*cancelAndroidPdfPageRenderFlush\(\)/);
  assert.match(runtimeDiagnostics, /scheduleAndroidPdfPageRenderFlush\(ANDROID_PAGE_RENDER_IDLE_FLUSH_DELAY_MS\)/);
});

test('the PDF render-release timer waits for Android drag or fling completion', () => {
  const start = workspace.indexOf('const updatePdfRenderMotion = useCallback');
  const end = workspace.indexOf('renderMotionUpdateRef.current = updatePdfRenderMotion', start);
  const body = workspace.slice(start, end);
  assert.match(workspace, /const androidDragRenderHoldRef = useRef\(false\)/);
  assert.match(body, /nextAndroidDragRenderActive\(androidDragRenderHoldRef\.current, state\)/);
  assert.match(body, /nextFlingRenderActive\(androidFlingRenderHoldRef\.current, state\)/);
  const motionGuard = body.indexOf('if (androidAutoInputRouting');
  const releaseTimer = body.indexOf('renderHoldReleaseTimerRef.current = window.setTimeout');
  assert.ok(motionGuard >= 0 && releaseTimer > motionGuard,
    'scroll silence during a live drag or fling must not start raster release');
  assert.match(body, /const renderResumeDelayMs = androidAutoInputRouting\s*\?\s*ANDROID_FULL_RENDER_RESUME_IDLE_MS\s*:\s*SCROLL_SETTLE_IDLE_MS/);
  assert.match(body, /\}, renderResumeDelayMs\);\s*\}, \[androidAutoInputRouting/);
});

test('Android glide coalesces duplicate visible-range work into its frame measurement', () => {
  const start = workspace.indexOf('const onScroll = useCallback(() => {');
  const end = workspace.indexOf('useEffect(() => () => cancelAnimationFrame(rafId.current)', start);
  const body = workspace.slice(start, end);
  assert.match(body, /shouldSyncVisibleRangeImmediately\(\s*androidAutoInputRouting,\s*androidDragRenderHoldRef\.current,\s*androidFlingRenderHoldRef\.current,\s*\)\) \{\s*const traceRangeSync = [\s\S]*?;\s*const rangeSyncStartedAt = [\s\S]*?;\s*syncVisibleRangeOnScroll\(\);/,
    'Android drag and fling skip duplicate immediate range calculations');
  assert.match(body, /if \(rafId\.current\) return;\s*rafId\.current = requestAnimationFrame\(\(\) => \{\s*rafId\.current = 0;\s*const traceFrameMeasure = [\s\S]*?;\s*const frameMeasureStartedAt = [\s\S]*?;\s*measure\(\);/,
    'the coalesced frame measurement still updates the visible page window');
});

test('web and Windows use the settled PDF lookahead and retain the rolling raster window', () => {
  assert.match(workspace, /if \(layer !== 'page' \|\| meta\?\.kind !== 'pdf'\) return;/);
  assert.match(workspace, /const minimumAhead = fitMode \? 2 : 1/);
  assert.match(workspace, /fitModeRenderPadding\(true, renderNeighborsRef\.current, scrollDirectionRef\.current, ahead\)/);
  assert.match(workspace, /setRecentPdfPages\(docId, pdfRasterRetentionPages/);
  assert.match(workspace, /const fitModeNeighbors = expandedPdfPageWindowRef\.current/);
  assert.match(renderScheduling, /if \(!androidRuntime && isAppScrollRenderHeld\(\)\) \{[\s\S]*?if \(kind === 'full'\) return true/);
});

test('touch motion reports drag, fling, and release states', () => {
  assert.match(inputMode, /onScrollMotionStateChange\?: \(state: 'drag' \| 'fling' \| null\) => void,/);
  assert.match(inputMode, /const onScrollMotionStateChangeRef = useRef\(onScrollMotionStateChange\);/);
  assert.match(inputMode, /onScrollMotionStateChangeRef\.current\?\.\('drag'\);/);
  assert.match(inputMode, /momentumPan\.current = active;\s*onScrollMotionStateChangeRef\.current\?\.\('fling'\);/);
  assert.match(inputMode, /onScrollMotionStateChangeRef\.current\?\.\(null\);/);
  assert.match(inputMode, /onPinchZoomStateChange\?: \(active: boolean\) => void/);
  assert.match(inputMode, /setPinchZoomActive\(true\)/);
  assert.match(inputMode, /setPinchZoomActive\(false\)/);
  assert.match(inputMode, /if \(activePan\.exactTouchScroll\) \{[\s\S]*?flushPendingTouchPan\(\s*activePan, e\.currentTarget/);
  assert.match(inputMode, /active\.samples = pushPointerPanSample\(active\.samples, at/);
});

test('Android finger movement applies each sample directly at 1:1 like the web path', () => {
  const exactTouchBranch = inputMode.slice(
    inputMode.indexOf('if (drag.exactTouchScroll) {', inputMode.indexOf('const onPointerMoveCapture')),
    inputMode.indexOf('\n    const elapsed = now - drag.lastAt;', inputMode.indexOf('const onPointerMoveCapture')),
  );
  assert.doesNotMatch(exactTouchBranch, /accumulatePointerPanDelta|requestAnimationFrame/);
  assert.match(exactTouchBranch, /applyPointerPan\(\s*e\.currentTarget, dx, dy, 1/);
  assert.match(inputMode, /if \(activePan\.exactTouchScroll\) \{[\s\S]*?flushPendingTouchPan\(\s*activePan, e\.currentTarget/,
    'pointerup must apply any final position before velocity is sampled');
  assert.match(exactTouchBranch, /updatePointerPanVelocity\(/);
  assert.match(inputMode, /pointerPanGain\(e\.pointerType, drag\.exactTouchScroll, gain, dragResistanceRef\.current, boost\)/);
});

test('frame timing reports observed cadence and excludes stationary tail frames', () => {
  assert.match(workspace, /FRAME_TIMING_ACTIVE_WINDOW_MS/);
  assert.match(workspace, /ANDROID_FRAME_SAMPLE_WINDOW_MS/);
  assert.match(frameTiming, /MIN_COMPARABLE_FRAME_COUNT = 600/);
  assert.match(workspace, /if \(now - Math\.max\(lastScrollAt, lastTouchEventAt, lastPenEventAt\) > FRAME_TIMING_ACTIVE_WINDOW_MS\)/);
  assert.match(workspace, /summarizeFrameIntervals\(intervals/);
});

test('Android page tracing records local preview phases and frame stalls on one monotonic timeline', () => {
  assert.match(workspace, /phase: 'active-page'/);
  assert.match(workspace, /phase: 'frame-stall'/);
  assert.match(workspace, /frameJankThresholdMs\(intervals\)/);
  assert.match(canvas, /phase: 'page-canvas-mounted'/);
  assert.match(canvas, /phase: 'preview-read'/);
  assert.match(canvas, /phase: 'preview-decoded'/);
  assert.match(canvas, /phase: 'preview-painted'/);
  assert.match(runtimeDiagnostics, /monotonicMs: performance\.now\(\)/);
  assert.match(runtimeDiagnostics, /MAX_ANDROID_PAGE_RENDER_EVENTS = 120/);
});
