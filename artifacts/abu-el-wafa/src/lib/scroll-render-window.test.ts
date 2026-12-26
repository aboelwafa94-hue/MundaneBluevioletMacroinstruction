import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ANDROID_MOTION_PREVIEW_MAX_PIXELS, ANDROID_MOTION_PREVIEW_MAX_WIDTH,
  BASE_RENDER_PADDING, MAX_RENDER_AHEAD, NO_RENDER_PADDING, androidMotionPreviewScale, androidMotionRenderPadding,
  fitModePageRenderPriority,
  isFastScrollSample, pdfPageMotionPreviewPriority, pdfPageRenderPriority, previewRenderPriority, renderWindowForNeighbors,
  renderWindowPadding, settledPreviewRenderPriority, shouldGeneratePdfQuickPreview, shouldSyncVisibleRangeImmediately,
  smoothScrollSpeed,
} from './scroll-render-window';

const canvas = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('slow scrolling keeps one page of padding each way', () => {
  assert.deepEqual(renderWindowPadding(0.2, 800), { back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING });
  assert.deepEqual(renderWindowPadding(Number.NaN, 800), { back: 1, fwd: 1 });
});

test('fast scrolling renders further ahead in the scroll direction, capped', () => {
  const down = renderWindowPadding(3, 800);
  assert.ok(down.fwd > 1 && down.back === 1);
  const up = renderWindowPadding(-3, 800);
  assert.ok(up.back > 1 && up.fwd === 1);
  assert.equal(renderWindowPadding(40, 400).fwd, MAX_RENDER_AHEAD);
  assert.ok(renderWindowPadding(6, 800).fwd >= renderWindowPadding(2, 800).fwd);
});

test('fast-scroll classification detects large scrollbar jumps after long gaps', () => {
  assert.equal(isFastScrollSample(0, 1000, 500), true);
  assert.equal(isFastScrollSample(0, 100, 500), false);
  assert.equal(isFastScrollSample(0.9, 1, 16), true);
  assert.equal(isFastScrollSample(0.7, 1, 16, true), true);
  assert.equal(isFastScrollSample(0.5, 1, 16, true), false);
  assert.equal(isFastScrollSample(Number.NaN, 100, 20), false);
});

test('measured speed is smoothed and ignores long gaps', () => {
  assert.ok(Math.abs(smoothScrollSpeed(0, 16, 16) - 0.6) < 1e-9);
  assert.equal(smoothScrollSpeed(2, 100, 500), 0);
});

test('thumbnail tasks retain priority ordering when a non-active page is queued', () => {
  assert.equal(previewRenderPriority(0), -3);
  assert.equal(previewRenderPriority(1), -2, 'visible neighbor previews stay next');
  assert.equal(previewRenderPriority(2), -1, 'offscreen previews remain lower priority');
  assert.equal(previewRenderPriority(Number.NaN), -1, 'invalid priorities stay inside the preview queue');
  assert.ok(previewRenderPriority(0) < previewRenderPriority(1));
  assert.ok(previewRenderPriority(1) < previewRenderPriority(2));
});

test('after motion, all page previews yield to the current full-quality raster', () => {
  assert.equal(settledPreviewRenderPriority(0), 1);
  assert.equal(settledPreviewRenderPriority(1), 2);
  assert.equal(settledPreviewRenderPriority(2), 3);
  assert.match(canvas, /settledPreviewRenderPriority\(priorityRef\.current\)/);
  assert.match(canvas, /if \(!androidDiagnosticsEnabled\) return previewRenderPriority\(priorityRef\.current\);/,
    'web and Windows must keep their current preview priorities');
});

test('new quick previews never delay rendering the active page', () => {
  assert.equal(shouldGeneratePdfQuickPreview(0), false);
  assert.equal(shouldGeneratePdfQuickPreview(1), false, 'visible neighbors render directly instead of waiting behind a preview');
  assert.equal(shouldGeneratePdfQuickPreview(2), true);
  assert.equal(shouldGeneratePdfQuickPreview(Number.NaN), false);
  assert.match(canvas, /shouldGeneratePdfQuickPreview\(priorityRef\.current\)/);
});

test('continuous PDFs prioritize the current page, two pages ahead, then one page behind', () => {
  assert.equal(pdfPageRenderPriority(12, 12, true, true), 0);
  assert.equal(pdfPageRenderPriority(11, 12, true, true), 1, 'a visible previous page stays renderable');
  assert.equal(pdfPageRenderPriority(11, 12, false, true), 2);
  assert.equal(pdfPageRenderPriority(13, 12, true, true), 1);
  assert.equal(pdfPageRenderPriority(14, 12, false, true), 1);
  assert.equal(pdfPageRenderPriority(10, 12, true, true), 1);
  assert.equal(pdfPageRenderPriority(10, 12, false, true), 3);
  assert.equal(pdfPageRenderPriority(9, 12, true, true), 1, 'a visible distant page must not be delayed as offscreen work');
  assert.equal(pdfPageRenderPriority(9, 12, false, true), 3);
  assert.equal(pdfPageRenderPriority(11, 12, false, true, -1), 1, 'the previous page is ahead when scrolling upward');
  assert.equal(pdfPageRenderPriority(13, 12, true, true, -1), 1);
  assert.equal(pdfPageRenderPriority(13, 12, false, true, -1), 2);
  assert.equal(pdfPageRenderPriority(15, 12, false, true), 3);
  assert.equal(pdfPageRenderPriority(10, 12, true, false), 1);
});

test('Fit mode keeps the next two pages at full-render priority as its window advances', () => {
  assert.equal(fitModePageRenderPriority(7, 7, 1, 2), 0);
  assert.equal(fitModePageRenderPriority(6, 7, 1, 2), 2, 'the immediately previous page stays warm after the forward pages');
  assert.equal(fitModePageRenderPriority(8, 7, 1, 2), 1);
  assert.equal(fitModePageRenderPriority(9, 7, 1, 2), 1, 'both forward pages must finish before they are needed');
  assert.equal(fitModePageRenderPriority(10, 7, 1, 2), 3, 'pages beyond the two-page window stay lower priority');
  assert.equal(fitModePageRenderPriority(10, 7, 1, 2, true), 1, 'visible pages stay renderable outside the prefetch window');
  assert.equal(fitModePageRenderPriority(9, 8, 1, 2), 1);
  assert.equal(fitModePageRenderPriority(10, 8, 1, 2), 1, 'advancing the active page moves the window forward');
  assert.equal(fitModePageRenderPriority(6, 8, -1, 2), 1);
  assert.equal(fitModePageRenderPriority(9, 8, -1, 2), 2, 'the previous page is lower priority than the two-page direction window');
  assert.equal(fitModePageRenderPriority(5, 8, -1, 2), 3, 'pages beyond the two-page window stay lower priority');
});

test('all PDF runtimes pre-render forward fit pages and retain recent rasters', () => {
  assert.match(workspace, /const fitModeNeighbors = expandedPdfPageWindowRef\.current[\s\S]*?layer === 'page'[\s\S]*?meta!\.kind === 'pdf'/);
  assert.match(workspace, /fitModePageRenderPriority\(\s*n,\s*page,\s*scrollDirectionRef\.current,\s*adaptivePrefetchAheadRef\.current/);
  assert.match(workspace, /pdfRasterRetentionPages\(\s*page,\s*nextHistory,\s*scrollDirectionRef\.current,/);
  assert.match(workspace, /fitModeRenderPadding\(true, renderNeighborsRef\.current, scrollDirectionRef\.current, ahead\)/);
  assert.match(workspace, /nextAdaptivePrefetchAhead\(currentAhead, currentPdfRenderPressure\(\), minimumAhead, fitMode \? 3 : 2\)/);
  assert.doesNotMatch(workspace, /if \(fitModeForPdfRenderRef\.current\) return;/,
    'fit mode can add the third forward page after healthy measurements');
  assert.match(workspace, /cacheHeadroomBytes: Math\.max\(0, cacheStats\.budgetBytes - cacheStats\.bytes\)/);
});

test('fast-scroll previews stay limited to the active and actually visible pages', () => {
  assert.equal(pdfPageMotionPreviewPriority(12, 12, true), 0);
  assert.equal(pdfPageMotionPreviewPriority(11, 12, false), 2, 'offscreen previous pages must not start raster work');
  assert.equal(pdfPageMotionPreviewPriority(13, 12, false), 2, 'offscreen next pages must not start raster work');
  assert.equal(pdfPageMotionPreviewPriority(10, 12, true), 1);
  assert.equal(pdfPageMotionPreviewPriority(14, 12, false), 2);
  assert.equal(pdfPageMotionPreviewPriority(14, 12, true), 1, 'a page is promoted as soon as it becomes visible');
});

test('continuous PDF motion keeps a stable one-page preview window on each side', () => {
  assert.deepEqual(androidMotionRenderPadding(true), { back: 1, fwd: 1 });
  assert.deepEqual(androidMotionRenderPadding(false), NO_RENDER_PADDING);
  assert.match(workspace, /setScrollPad\(androidMotionRenderPadding\(continuousPdfMotionRef\.current\)\)/,
    'the initial motion update must use the shared motion window');
  const measureStart = workspace.indexOf('const measure = useCallback(');
  const measureEnd = workspace.indexOf('\n  }, [', measureStart);
  const measure = workspace.slice(measureStart, measureEnd);
  assert.match(measure, /adaptivePdfWindow\s*\?\s*scrollMotionRenderHoldRef\.current\s*\?\s*androidMotionRenderPadding\(continuousPdfMotionRef\.current\)\s*:\s*expandedPdfPageWindowRef\.current[\s\S]*?:\s*adaptivePagePadding/,
    'measurement must not clear the preview window while motion is active');
  assert.match(measure, /:\s*renderWindowForNeighbors\(/,
    'the existing non-Android render-window path must stay unchanged');
});

test('Android motion previews target 240px while keeping a bounded pixel count', () => {
  const a4Scale = androidMotionPreviewScale(595, 842);
  assert.equal(ANDROID_MOTION_PREVIEW_MAX_WIDTH, 240);
  assert.ok(a4Scale && Math.floor(595 * a4Scale) <= 240, 'motion previews stay within the requested width');
  assert.ok(Math.floor(595 * a4Scale) >= 239, 'a standard page can use the full 240px width');
  const tallPageScale = androidMotionPreviewScale(300, 10_000);
  assert.ok(tallPageScale);
  assert.ok(Math.floor(300 * tallPageScale) <= ANDROID_MOTION_PREVIEW_MAX_WIDTH);
  assert.ok(Math.floor(300 * tallPageScale) * Math.floor(10_000 * tallPageScale) <= ANDROID_MOTION_PREVIEW_MAX_PIXELS);
  assert.equal(androidMotionPreviewScale(0, 842), null);
  assert.match(canvas, /visibleMotionPreview \? ANDROID_MOTION_PREVIEW_MAX_WIDTH : undefined/,
    'the higher-resolution motion image is kept in the bounded memory cache');
  assert.match(canvas, /const canUpgradeMotionPreview = visibleMotionPreview[\s\S]*?paintedFrameRef\.current === 'preview'/,
    'a cached thumbnail can be replaced by the motion-quality preview');
});

test('Android motion coalesces visible-range work to one display-frame measurement', () => {
  assert.equal(shouldSyncVisibleRangeImmediately(true, true, false), false, 'finger drag uses the coalesced frame measurement');
  assert.equal(shouldSyncVisibleRangeImmediately(true, false, true), false, 'released glide uses the coalesced frame measurement');
  assert.equal(shouldSyncVisibleRangeImmediately(true, false, false), true, 'idle Android scrolling remains immediate');
  assert.equal(shouldSyncVisibleRangeImmediately(false, true, true), true, 'web and Windows retain their existing behavior');
  assert.match(workspace, /shouldSyncVisibleRangeImmediately\(\s*androidAutoInputRouting,\s*androidDragRenderHoldRef\.current,\s*androidFlingRenderHoldRef\.current,/);
});

test('Android fling measures page visibility in the same frame as its scroll write', () => {
  assert.match(workspace, /const handleAndroidFlingFrame = useCallback\(\(\) => androidFlingFrameMeasureRef\.current\(\), \[\]\)/);
  assert.match(workspace, /androidFlingFrameMeasureRef\.current = measureAndroidFlingFrame/);
  assert.match(workspace, /if \(androidAutoInputRouting && androidFlingRenderHoldRef\.current\) return;\s*if \(rafId\.current\) return;/);
  assert.match(workspace, /handleAndroidFlingFrame,\s*\n\s*\);/);
  const hook = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');
  assert.match(hook, /if \(androidTouchGlide && \(movedX \|\| movedY\)\) onAndroidFlingFrameRef\.current\?\.\(\)/);
});

test('Android scroll settling waits for active contact release before resuming background work', () => {
  const start = workspace.indexOf('const updatePdfRenderMotion = useCallback(');
  const end = workspace.indexOf('renderMotionUpdateRef.current = updatePdfRenderMotion', start);
  assert.ok(start >= 0 && end > start);
  const body = workspace.slice(start, end);
  assert.match(body, /renderHoldReleaseTimerRef\.current = window\.setTimeout/);
  assert.match(body, /SCROLL_SETTLE_IDLE_MS/);
  assert.match(body, /androidDragRenderHoldRef\.current \|\| androidFlingRenderHoldRef\.current/);
});

test('workspace sizes the live window from scroll speed and ranks visible pages first', () => {
  assert.match(workspace, /const rf = Math\.max\(0, range\.vf - scrollPad\.back\)/);
  assert.match(workspace, /const rl = Math\.min\(pageCount - 1, range\.vl \+ scrollPad\.fwd\)/);
  assert.match(workspace, /adaptivePagePadding\(/);
  assert.match(workspace, /MAX_RENDER_AHEAD/);
  assert.match(workspace, /const slotRenderPriority = fitModeNeighbors\s*\?\s*fitModePageRenderPriority\([\s\S]*?:\s*pdfPageRenderPriority/);
  assert.match(workspace, /renderPriority=\{slotRenderPriority\}/);
  assert.match(workspace, /const slotMotionPreviewPriority = isContinuousPdf\s*\?\s*pdfPageMotionPreviewPriority\(n, page, pageIsVisible\)/);
  assert.match(workspace, /motionPreviewPriority=\{slotMotionPreviewPriority\}/);
  assert.match(workspace, /pageJumpPreview=\{androidAutoInputRouting && pageJumpPreview === n\}/);
  assert.match(workspace, /pageJumpPreviewTargetRef\.current = next;\s*setPageJumpPreview\(next\);/);
  assert.match(workspace, /layer === 'page' && meta!\.kind === 'pdf' && activeTurnMode === 'continuous'/);
});

test('pdf canvas uses a shared bounded LRU for rasters and quick previews', () => {
  assert.match(canvas, /MAX_CONCURRENT = typeof window !== 'undefined' && isAndroidTauriRuntime\(\) \? 1 : 2/);
  assert.match(canvas, /setPdfImageCacheMaximumBytes\(isAndroidTauriRuntime\(\) \? ANDROID_MAX_BITMAP_CACHE_BYTES : MAX_BITMAP_CACHE_BYTES\)/);
  assert.match(canvas, /ANDROID_MAX_BITMAP_CACHE_BYTES = ANDROID_PDF_CACHE_MAX_BYTES/);
  assert.match(canvas, /const canUseFullRasterCache = \(\) => shouldUseRenderedPageCache\(\);/);
  assert.match(canvas, /canUseFullRasterCache\(\)\s*&&\s*await drawCached\(\)/);
  assert.match(canvas, /cachePdfRaster\(key, \{/);
  assert.match(canvas, /cachePdfPreview\(key, \{/);
  assert.match(canvas, /setPdfImageCacheMaximumBytes\(/);
  assert.match(workspace, /setRecentPdfPages\(docId, cachePages\)/);
  assert.match(canvas, /getPdfImageCacheBudgetBytes\(\)/);
  assert.match(canvas, /const quickPreview = async/);
  assert.match(canvas, /const previewQueuePriority = \(\) => \{\s*if \(!androidDiagnosticsEnabled\) return previewRenderPriority\(priorityRef\.current\);\s*return isAppScrollRenderHeld\(\)\s*\?\s*motionPreviewPriorityRef\.current\s*:\s*settledPreviewRenderPriority\(priorityRef\.current\);\s*\};/);
  assert.match(canvas, /acquire\(previewQueuePriority, controller\.signal, \(\) => \{\s*cancelledForHold = true;\s*retryAfterHoldRef\.current = true;\s*\}, directPageJumpPreview \? 'page-jump' : visibleMotionPreview \? 'motion-preview' : 'preview'\);/);
  assert.match(canvas, /storePreview\(previewKey, renderCanvas/);
  assert.match(canvas, /getCachedPdfPreview\(previewKey\)/);
});

test('slow motion can reuse a cached full raster; fast motion remains preview-only', () => {
  assert.match(canvas, /const cached = cacheAllowed && !isFastScrollPreviewOnlyActive\(androidDiagnosticsEnabled\)/);
  assert.match(canvas, /if \(androidDiagnosticsEnabled && isAppScrollRenderHeld\(\) && !isAppPinchZoomActive\(\)\)/);
  assert.match(canvas, /if \(isFastScrollPreviewOnlyActive\(androidDiagnosticsEnabled\)\) \{\s*retryAfterHoldRef\.current = true;\s*return;/);
  assert.doesNotMatch(canvas, /!ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT\s*&&\s*canUseFullRasterCache/);
});

test('the neighbor pre-render toggle trims the window to the visible range when off', () => {
  const fast = renderWindowPadding(40, 400);
  assert.deepEqual(renderWindowForNeighbors(true, fast), fast);
  assert.deepEqual(renderWindowForNeighbors(false, fast), NO_RENDER_PADDING);
  assert.deepEqual(renderWindowForNeighbors(false, { back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING }), { back: 0, fwd: 0 });
});
