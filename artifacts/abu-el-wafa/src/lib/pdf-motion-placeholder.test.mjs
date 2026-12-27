import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// The fast-scroll preview-only path is opt-in for a controlled device trial.
const src = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const experiment = readFileSync(new URL('./pdf-motion-experiment.ts', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
const cache = readFileSync(new URL('./pdf-render-cache.ts', import.meta.url), 'utf8');
const budget = readFileSync(new URL('./pdf-memory-budget.ts', import.meta.url), 'utf8');

const start = src.indexOf('const paintPlaceholder = async () => {');
assert.notEqual(start, -1, 'paintPlaceholder must exist');
const end = src.indexOf('void paintPlaceholder().catch', start);
assert.ok(end > start, 'paintPlaceholder body must end before its call site');
const body = src.slice(start, end);

test('a cached full raster is reused before falling back to a low-resolution thumbnail', () => {
  const fullCopy = body.indexOf('drawVisiblePdfImage(context, cached.image, 0, 0);');
  const thumbnailCopy = body.indexOf('drawVisiblePdfImage(context, thumb.image, 0, 0);');
  assert.ok(fullCopy !== -1, 'the full-resolution cache path must exist');
  assert.ok(thumbnailCopy !== -1, 'a low-resolution fallback must still exist');
  assert.ok(fullCopy < thumbnailCopy, 'cached full-quality pixels must win over the thumbnail');
  assert.match(body, /const cached = cacheAllowed && !ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT/,
    'the experiment leaves the full cache path available in control mode');
  assert.match(body, /if \(cached\) \{[\s\S]*?if \(!isFastScrollPreviewOnlyActive\(androidDiagnosticsEnabled\)\)[\s\S]*?return;\s*\}\s*\}\s*const thumb = getCachedPdfPreview/,
    'the experiment chooses a preview instead of a full cache blit during fast motion');
  assert.match(body, /drawVisiblePdfImage\(context, thumb\.image, 0, 0\);[\s\S]*?setBusy\(false\);/,
    'a thumbnail is still visible when no matching full raster is cached');
});

test('the preview-only experiment preserves an already painted full raster and queues cache hits', () => {
  assert.match(src, /cacheInvalidated && !pageChanged\s*&& !\(isFastScrollPreviewOnlyActive\(androidDiagnosticsEnabled\) && paintedFrameRef\.current === 'raster'\)/,
    'fast motion must not clear a full raster already on the page canvas');
  assert.match(src, /if \(!ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT\s*&& canUseFullRasterCache\(\) && await drawCached\(\)\) return;/,
    'experiment cache hits skip the placeholder path and go through the render queue');
  assert.match(experiment, /ANDROID_FAST_SCROLL_PREVIEW_ONLY_KEY = 'aew:android-fast-scroll-preview-only'/);
  assert.match(src, /if \(isFastScrollPreviewOnlyActive\(androidDiagnosticsEnabled\)\) \{\s*retryAfterHoldRef\.current = true;\s*return;\s*\}/);
});

test('Android Performance settings expose local motion capture and the reversible preview-only trial', () => {
  assert.match(settings, /data-testid="button-start-android-motion-trace"/);
  assert.match(settings, /data-testid="button-toggle-preview-only-experiment"/);
  assert.match(settings, /تُحفظ مرة واحدة بعد السكون/);
});

test('Android canvas starts empty and uses explicit painted state for placeholders', () => {
  assert.match(src, /paintedFrameRef = useRef<'empty' \| 'preview' \| 'raster'>\('empty'\)/);
  assert.match(src, /width=\{androidRuntime \? 0 : undefined\}\s*height=\{androidRuntime \? 0 : undefined\}/,
    'Android must not inherit the browser canvas default size of 300 by 150');
  assert.match(body, /androidRuntime\s*\?\s*paintedFrameRef\.current !== 'empty'/,
    'Android cache lookup must not mistake intrinsic canvas dimensions for rendered pixels');
  const previewStart = src.indexOf('const quickPreview = async (motionRequested = false) => {');
  const previewEnd = src.indexOf('    // During Android motion, fill visible cache misses', previewStart);
  const previewBody = src.slice(previewStart, previewEnd);
  assert.match(previewBody, /androidDiagnosticsEnabled\s*\?\s*paintedFrameRef\.current !== 'empty' && !canUpgradeMotionPreview/,
    'Android preview generation must be allowed for a new canvas or to improve a cached thumbnail');
});

test('PDF pages without cached pixels keep a white fallback behind the target page', () => {
  assert.match(body, /if \(thumb\?\.width\) \{/,
    'only a valid cached thumbnail may replace the white fallback');
  assert.match(src, /className="absolute inset-0 w-full h-full bg-white"/,
    'an empty target canvas must show white instead of the viewer background');
  assert.match(body, /phase: 'blank-placeholder'[\s\S]*?source: 'white-background'/,
    'the local trace must mark when no synchronous target preview exists');
  assert.match(src, /phase: 'canvas-cleared'/,
    'the local trace must timestamp clearing the previous page canvas');
  assert.match(src, /busy && !androidRuntime && <div className="pointer-events-none absolute inset-0 z-\[1\] shimmer bg-\[hsl\(40_20%_93%\)\]"/,
    'loading shimmer remains browser-only so Android page brightness does not change');
  assert.doesNotMatch(src, /pdf-motion-dimmer|bg-black\/15/,
    'Android must not place a dark overlay over rendered PDF pixels');
  assert.match(body, /if \(cached\) \{[\s\S]*?drawVisiblePdfImage\(context, cached\.image, 0, 0\)/,
    'a full-resolution cached copy is reused before considering thumbnails');
});

test('page identity changes cancel old work and clear pixels before the next paint', () => {
  const layoutEffectStart = src.indexOf('useLayoutEffect(() => {', src.indexOf('export function PdfCanvas'));
  const layoutEffectEnd = src.indexOf('const pageRasterPixelLimit', layoutEffectStart);
  const layoutEffect = src.slice(layoutEffectStart, layoutEffectEnd);
  assert.ok(layoutEffect.indexOf('activePageEffectCancelRef.current?.()')
    < layoutEffect.indexOf('currentCanvas.width = 0'),
  'the previous PDF task is cancelled before the old canvas is cleared');
  assert.match(layoutEffect, /phase: 'canvas-cleared'/,
    'the previous pixels are timestamped before clearing');
  assert.match(src, /recordAndroidPageEvent\(\{\s*phase: 'started',\s*renderScale: actualRenderScale,[\s\S]*?queueWaitMs,\s*pageLookupMs,/,
    'the full-render start event follows queue wait and page lookup');
});

test('Fit Width width normalization remains separate from placeholder behavior', () => {
  assert.doesNotMatch(workspace, /stablePdfBackground|stableBlankBackground/,
    'the placeholder background no longer depends on the selected zoom mode');
});

test('normal continuous PDFs normalize Fit Width and manual zoom without changing other layouts', () => {
  assert.match(workspace, /layer === 'page' && meta\?\.kind === 'pdf' && activeTurnMode === 'continuous'[\s\S]*?fit === 'width' \|\| fit === null/);
  assert.match(workspace, /normalizePageWidths: fit === null/,
    'normal manual zoom keeps its multiplier while aligning page widths');
  assert.match(workspace, /normalizePageWidths: displayMode === 'manual'/,
    'fullscreen manual zoom uses the same continuous-page normalization');
  assert.match(workspace, /pendingZoomAnchor\.current = \{[\s\S]*?anchor: captureCurrentPdfAnchor\(\)/,
    'Fit Width keeps the reading anchor while page heights change');
});

test('the thumbnail is stored for every rendered or previewed page', () => {
  const stores = src.match(/storePreview\(previewKey,/g) || [];
  assert.ok(stores.length >= 2, 'full render and quick preview must both store thumbnails');
});

test('low-resolution fallback previews stay cached within the shared memory budget', () => {
  assert.match(src, /const THUMB_MAX_WIDTH = 320;/,
    'motion previews should reduce the visible pixelation of page edges');
  assert.match(src, /cachePdfPreview\(key,/,
    'previews must use the shared raster cache');
  assert.match(cache, /export class ByteLruCache/,
    'raster and preview images must share a byte-bounded LRU');
  assert.match(cache, /while \(this\.bytes > this\.budgetBytes && this\.entries\.size > 0\)/,
    'oldest images must be evicted when the active memory budget is reached');
  assert.match(budget, /ANDROID_PDF_CACHE_MAX_BYTES = 512 \* MIB/);
  assert.match(budget, /ANDROID_HIGH_MEMORY_CACHE_MAX_BYTES = 384 \* MIB/,
    'high-memory Android devices may use the expanded cache ceiling');
});

test('thumbnail work uses the shared cache budget and queued priority ordering', () => {
  assert.match(src, /const previewQueuePriority = \(\) => \{\s*if \(!androidDiagnosticsEnabled\) return previewRenderPriority\(priorityRef\.current\);\s*return isAppScrollRenderHeld\(\)\s*\?\s*motionPreviewPriorityRef\.current\s*:\s*settledPreviewRenderPriority\(priorityRef\.current\);\s*\};/);
  assert.match(src, /acquire\(previewQueuePriority, controller\.signal, \(\) => \{\s*cancelledForHold = true;\s*retryAfterHoldRef\.current = true;\s*\}, directPageJumpPreview \? 'page-jump' : visibleMotionPreview \? 'motion-preview' : 'preview'\);/);
  assert.match(src, /getPdfImageCacheBudgetBytes\(\)/);
  assert.match(cache, /setBudgetBytes\(budgetBytes: number\)/);
});

test('Android motion renders bounded detailed previews for visible cache misses and defers full rasters', () => {
  assert.match(src, /const shouldGenerateNewPreview = !androidDiagnosticsEnabled[\s\S]*?isAppScrollRenderHeld\(\)[\s\S]*?motionPreviewPriorityRef\.current <= 1[\s\S]*?shouldGeneratePdfQuickPreview\(priorityRef\.current\)\);/);
  assert.match(src, /if \(\(pageChanged \|\| scaleChanged \|\| rotationChanged \|\| cacheInvalidated\)\s*&& shouldGenerateNewPreview\) void quickPreview\(\);/);
  assert.match(src, /const directPageJumpPreview = androidDiagnosticsEnabled && pageJumpPreviewRef\.current;/);
  assert.match(src, /const visiblePreviewDuringMotion = \(motionRequested \|\| isAppScrollRenderHeld\(\)\)[\s\S]*?motionPreviewPriorityRef\.current <= 1[\s\S]*?!isAppInteractionRenderHeld\(\)[\s\S]*?!isAppPinchZoomActive\(\);[\s\S]*?const visibleMotionPreview = androidDiagnosticsEnabled\s*&&\s*visiblePreviewDuringMotion;/);
  assert.match(src, /const allowMotionPreview = directPageJumpPreview \|\| visibleMotionPreview;/);
  assert.match(src, /if \(androidDiagnosticsEnabled && isAppScrollRenderHeld\(\) && !allowMotionPreview\) return;/);
  assert.match(src, /const requestVisibleMotionPreview = \(\) => \{[\s\S]*?isAppScrollRenderHeld\(\)[\s\S]*?motionPreviewPriorityRef\.current > 1[\s\S]*?void quickPreview\(true\);/);
  assert.match(src, /if \(isAppScrollRenderHeld\(\) && motionPreviewPriority <= 1\) \{\s*motionPreviewRequestRef\.current\?\.\(\);/);
  assert.match(src, /pageJumpPreviewRef\.current \? 'page-jump' : 'full'/);
  assert.doesNotMatch(src, /motionPreviewCanvasRef|motionOverlayReady|fastMotionPreview/,
    'fast motion must not put a downsampled overlay over an already sharp page');
  assert.doesNotMatch(src, /drawImage\(current, 0, 0, target\.width, target\.height\)/,
    'a full page raster must not be copied into a low-resolution motion layer');
  const previewStart = src.indexOf('const quickPreview = async (motionRequested = false) => {');
  const previewEnd = src.indexOf('    // During Android motion, fill visible cache misses', previewStart);
  const previewBody = src.slice(previewStart, previewEnd);
  assert.match(previewBody, /previewTask\.onContinue =[\s\S]*?schedulePdfRenderContinuation/,
    'bounded preview rendering must yield through presented frames during motion');
  assert.match(previewBody, /source: visibleMotionPreview \? 'motion-preview' : 'generated-preview'/,
    'runtime diagnostics must identify an on-demand motion preview');
  assert.match(previewBody, /motionActive: visiblePreviewDuringMotion\s*\|\|\s*\(androidDiagnosticsEnabled[\s\S]*?scrollIdleFor\(performance\.now\(\)\) < SCROLL_SETTLE_IDLE_MS/,
    'preview PDF.js work must yield during scrolling');
  assert.match(previewBody, /cancelledForHold = true;\s*retryAfterHoldRef\.current = true/,
    'a preview cancelled by motion must retry after the hold ends');
});

test('Android renders bounded previews ahead of motion and delays full rasters until it ends', () => {
  assert.match(src, /const deferVisibleRaster = !androidDiagnosticsEnabled && shouldDeferVisiblePageRaster/);
  assert.match(src, /androidDiagnosticsEnabled && currentPriority <= 1\s*\?\s*0/);
  assert.match(src, /if \(androidDiagnosticsEnabled && isAppScrollRenderHeld\(\) && !pageJumpPreviewRef\.current\) \{\s*retryAfterHoldRef\.current = true;\s*return;\s*\}/);
  const scheduling = readFileSync(new URL('./pdf-render-scheduling.ts', import.meta.url), 'utf8');
  assert.match(scheduling, /if \(androidRuntime && isAppScrollRenderHeld\(\)\) \{\s*if \(kind === 'page-jump'\) return priority !== 0;\s*if \(kind === 'motion-preview'\) return priority > 1 \|\| isAppInteractionRenderHeld\(\);\s*return true;/,
    'Android allows only the bounded current/neighbor motion preview window while pausing full raster work');
});

test('web and Windows can show cached or generated low-resolution previews during motion', () => {
  assert.match(src, /export type PdfPageSizeOptions = \{[\s\S]*?allowDuringMotion\?: boolean/);
  assert.match(src, /const visiblePreviewDuringMotion = \(motionRequested \|\| isAppScrollRenderHeld\(\)\)[\s\S]*?motionPreviewPriorityRef\.current <= 1[\s\S]*?!isAppPinchZoomActive\(\)/);
  assert.match(src, /waitForPageSize\(\s*base\.width,[\s\S]*?visiblePreviewDuringMotion/);
  assert.match(src, /waitForPageSize\(\s*thumb\.baseWidth,[\s\S]*?visiblePreviewDuringMotion/);
  assert.match(src, /const requestVisibleMotionPreview = \(\) => \{[\s\S]*?if \(controller\.signal\.aborted \|\| !isAppScrollRenderHeld\(\)/);
  assert.match(src, /if \(isAppScrollRenderHeld\(\) && motionPreviewPriority <= 1\) \{\s*motionPreviewRequestRef\.current\?\.\(\);/);
  assert.match(src, /subscribeAppRenderHolds\(\(\) => \{[\s\S]*?if \(isAppScrollRenderHeld\(\) && motionPreviewPriorityRef\.current <= 1\) \{\s*motionPreviewRequestRef\.current\?\.\(\);/,
    'a preview is requested when scrolling starts even if the page was already mounted');
  const scheduling = readFileSync(new URL('./pdf-render-scheduling.ts', import.meta.url), 'utf8');
  assert.match(scheduling, /if \(kind === 'full'\) return true;/,
    'full-quality rendering remains paused during browser motion');
});

test('cached full-page rasters do not wait for DOM measurements during active scroll', () => {
  assert.match(src, /const waitForCachedRasterGeometry = async[\s\S]*?if \(isAppScrollRenderHeld\(\) && !isAppPinchZoomActive\(\)\) return !signal\.aborted;\s*return waitForPageSize/);
  assert.match(src, /waitForCachedRasterGeometry\(cached\.baseWidth, cached\.baseHeight, controller\.signal\)/);
});

test('obsolete Android zoom-tile jobs are cancelled when the viewport moves away', () => {
  assert.match(src, /const tileControllers = new Map<string, AbortController>\(\)/);
  assert.match(src, /const cancelUnwantedTileWork = \(\) => \{[\s\S]*?tileController\.abort\(\)[\s\S]*?activeTileTasks\.get\(key\)\?\.cancel\(\)/);
  assert.match(src, /acquire\(priority, tileController\.signal, undefined, 'tile'\)/,
    'queued tiles must be cancellable before they consume the single Android render slot');
  assert.match(src, /const wasStale = staleTileKeys\.delete\(key\);[\s\S]*?cancelledForHold \|\| wasStale[\s\S]*?scheduleScan\(\)/,
    'a tile that becomes relevant again after cancellation must be requested on the next scan');
});

test('zoom and rotation keep the last complete page visible until the replacement raster is ready', () => {
  assert.match(src, /if \(pageChanged \|\| scaleChanged \|\| rotationChanged \|\| cacheInvalidated\) \{\s*\/\/ Keep the last complete raster[\s\S]*?if \(cacheInvalidated && !pageChanged[\s\S]*?const c = ref\.current;\s*if \(c\) \{ c\.width = 0; c\.height = 0; \}/);
});

test('PDF page fallback is white while browser loading treatment stays separate', () => {
  assert.match(src, /className="absolute inset-0 w-full h-full bg-white"/);
  assert.match(src, /busy && !androidRuntime && <div className="pointer-events-none absolute inset-0 z-\[1\] shimmer bg-\[hsl\(40_20%_93%\)\]"/);
  assert.doesNotMatch(src, /androidFastMotion|pdf-motion-dimmer|bg-black\/15/);
});

test('a successfully painted quick preview is visible before the full raster finishes', () => {
  const start = src.indexOf('const quickPreview = async (motionRequested = false) => {');
  const end = src.indexOf('    // During Android motion, fill visible cache misses', start);
  const body = src.slice(start, end);
  assert.match(body, /drawVisiblePdfImage\(context, small, 0, 0\);[\s\S]*?setBusy\(false\);/);
});

test('a preview claims one render slot and releases that same slot once', () => {
  const start = src.indexOf('const quickPreview = async (motionRequested = false) => {');
  const end = src.indexOf('    // During Android motion, fill visible cache misses', start);
  assert.ok(start >= 0 && end > start, 'quick preview body must be present');
  const body = src.slice(start, end);
  assert.equal((body.match(/release = await acquire\(/g) ?? []).length, 1,
    'a preview must not wait for a second slot while holding the first one');
  assert.match(body, /release\?\.\(\);/,
    'the preview must return its single render slot in finally');
});

test('a cancelled Android page preview cannot block the next visible page preview', () => {
  assert.match(src, /previewInFlightRef = useRef<\{ key: string; token: object \} \| null>\(null\)/);
  assert.match(src, /previewInFlightRef\.current\?\.key === previewKey/,
    'the active preview reservation belongs to a specific document-page key');
  assert.match(src, /if \(previewFlightToken && previewInFlightRef\.current\?\.token === previewFlightToken\) \{\s*previewInFlightRef\.current = null;\s*\}\s*if \(activePageEffectCancelRef\.current === cancelOwnedPageEffect\) \{\s*activePageEffectCancelRef\.current = null;\s*\}\s*cancelOwnedPageEffect\(\)/,
    'effect cleanup releases only its own reservation before a replacement page starts');
  assert.match(src, /if \(previewInFlightRef\.current\?\.token === flightToken\) \{\s*previewInFlightRef\.current = null;\s*previewFlightToken = null;\s*\}/,
    'late completion from an old page cannot clear a newer page reservation');
});
