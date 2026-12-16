import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// During active scrolling a mounting page must not pay a full-resolution
// bitmap copy as its placeholder: the measured scroll-stall contributor.
// It shows the tiny thumbnail instead and sharpens via the deferred render.
const src = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const cache = readFileSync(new URL('./pdf-render-cache.ts', import.meta.url), 'utf8');
const budget = readFileSync(new URL('./pdf-memory-budget.ts', import.meta.url), 'utf8');

const start = src.indexOf('const paintPlaceholder = () => {');
assert.notEqual(start, -1, 'paintPlaceholder must exist');
const end = src.indexOf('paintPlaceholder();', start);
assert.ok(end > start, 'paintPlaceholder body must end before its call site');
const body = src.slice(start, end);

test('a cached full raster is reused before falling back to a low-resolution thumbnail', () => {
  const fullCopy = body.indexOf('context.drawImage(cached.image, 0, 0);');
  const thumbnailCopy = body.indexOf('context.drawImage(thumb.image, 0, 0);');
  assert.ok(fullCopy !== -1, 'the full-resolution cache path must exist');
  assert.ok(thumbnailCopy !== -1, 'a low-resolution fallback must still exist');
  assert.ok(fullCopy < thumbnailCopy, 'cached full-quality pixels must win over the thumbnail');
  assert.match(body, /if \(cached\) \{[\s\S]*?setBusy\(false\);[\s\S]*?return;\s*\}\s*const thumb = getCachedPdfPreview/,
    'a full cached page must be painted and returned before looking up its thumbnail');
  assert.match(body, /context\.drawImage\(thumb\.image, 0, 0\);[\s\S]*?setBusy\(false\);/,
    'a thumbnail is still visible when no matching full raster is cached');
});

test('Android canvas starts empty and uses explicit painted state for placeholders', () => {
  assert.match(src, /paintedFrameRef = useRef<'empty' \| 'preview' \| 'raster'>\('empty'\)/);
  assert.match(src, /width=\{androidRuntime \? 0 : undefined\}\s*height=\{androidRuntime \? 0 : undefined\}/,
    'Android must not inherit the browser canvas default size of 300 by 150');
  assert.match(body, /androidRuntime\s*\?\s*paintedFrameRef\.current !== 'empty'/,
    'Android cache lookup must not mistake intrinsic canvas dimensions for rendered pixels');
  const previewStart = src.indexOf('const quickPreview = async () => {');
  const previewEnd = src.indexOf('    // During Android motion, fill visible cache misses', previewStart);
  const previewBody = src.slice(previewStart, previewEnd);
  assert.match(previewBody, /androidDiagnosticsEnabled\s*\?\s*paintedFrameRef\.current !== 'empty'/,
    'Android preview generation must be allowed for a newly mounted canvas');
});

test('Android pages without cached pixels use a dark fallback instead of white', () => {
  assert.match(body, /if \(thumb\?\.width\) \{/,
    'only a valid cached thumbnail may replace the dark fallback');
  assert.match(src, /androidRuntime \? 'bg-\[#101820\]' : 'bg-\[hsl\(40_20%_93%\)\]'/,
    'Android canvas background must remain dark while a page preview is unavailable');
  assert.match(src, /busy && !androidRuntime && <div className="pointer-events-none absolute inset-0 z-\[1\] shimmer bg-\[hsl\(40_20%_93%\)\]"/,
    'loading shimmer remains browser-only so Android page brightness does not change');
  assert.doesNotMatch(src, /pdf-motion-dimmer|bg-black\/15/,
    'Android must not place a dark overlay over rendered PDF pixels');
  assert.match(body, /if \(cached\) \{[\s\S]*?context\.drawImage\(cached\.image, 0, 0\)/,
    'a full-resolution cached copy is reused before considering thumbnails');
});

test('Fit Width continuous PDF pages use a stable white canvas fallback', () => {
  assert.match(workspace, /stablePdfBackground=\{isPdfFullscreen && activeTurnMode === 'continuous' && fit === 'width'\}/,
    'the white fallback is limited to fullscreen continuous Fit Width pages');
  assert.match(workspace, /stableBlankBackground=\{p\.stablePdfBackground\}/,
    'the stable page-slot background is passed to its PDF canvas');
  assert.match(src, /stableBlankBackground \? 'bg-white' : androidRuntime \? 'bg-\[#101820\]' : 'bg-\[hsl\(40_20%_93%\)\]'/,
    'the stable white fallback does not alter other PDF display modes');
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
  assert.match(src, /const previewQueuePriority = \(\) => androidDiagnosticsEnabled && isAppScrollRenderHeld\(\)\s*\?\s*motionPreviewPriorityRef\.current\s*:\s*previewRenderPriority\(priorityRef\.current\);/);
  assert.match(src, /acquire\(previewQueuePriority, controller\.signal, \(\) => \{\s*cancelledForHold = true;\s*retryAfterHoldRef\.current = true;\s*\}, directPageJumpPreview \? 'page-jump' : visibleMotionPreview \? 'motion-preview' : 'preview'\);/);
  assert.match(src, /getPdfImageCacheBudgetBytes\(\)/);
  assert.match(cache, /setBudgetBytes\(budgetBytes: number\)/);
});

test('Android motion renders tiny previews for visible cache misses and defers full rasters', () => {
  assert.match(src, /const shouldGenerateNewPreview = !androidDiagnosticsEnabled[\s\S]*?isAppScrollRenderHeld\(\)[\s\S]*?motionPreviewPriorityRef\.current <= 1[\s\S]*?shouldGeneratePdfQuickPreview\(priorityRef\.current\)\);/);
  assert.match(src, /if \(\(pageChanged \|\| scaleChanged \|\| rotationChanged \|\| cacheInvalidated\)\s*&& shouldGenerateNewPreview\) void quickPreview\(\);/);
  assert.match(src, /const directPageJumpPreview = androidDiagnosticsEnabled && pageJumpPreviewRef\.current;/);
  assert.match(src, /const visibleMotionPreview = androidDiagnosticsEnabled[\s\S]*?motionPreviewPriorityRef\.current <= 1[\s\S]*?!isAppInteractionRenderHeld\(\)[\s\S]*?!isAppPinchZoomActive\(\);/);
  assert.match(src, /const allowMotionPreview = directPageJumpPreview \|\| visibleMotionPreview;/);
  assert.match(src, /if \(androidDiagnosticsEnabled && isAppScrollRenderHeld\(\) && !allowMotionPreview\) return;/);
  assert.match(src, /const requestVisibleMotionPreview = \(\) => \{[\s\S]*?motionPreviewPriorityRef\.current > 1[\s\S]*?void quickPreview\(\);/);
  assert.match(src, /if \(androidRuntime && isAppScrollRenderHeld\(\) && motionPreviewPriority <= 1\) \{\s*motionPreviewRequestRef\.current\?\.\(\);/);
  assert.match(src, /pageJumpPreviewRef\.current \? 'page-jump' : 'full'/);
  assert.doesNotMatch(src, /motionPreviewCanvasRef|motionOverlayReady|fastMotionPreview/,
    'fast motion must not put a downsampled overlay over an already sharp page');
  assert.doesNotMatch(src, /drawImage\(current, 0, 0, target\.width, target\.height\)/,
    'a full page raster must not be copied into a low-resolution motion layer');
  const previewStart = src.indexOf('const quickPreview = async () => {');
  const previewEnd = src.indexOf('    // During Android motion, fill visible cache misses', previewStart);
  const previewBody = src.slice(previewStart, previewEnd);
  assert.match(previewBody, /previewTask\.onContinue =[\s\S]*?schedulePdfRenderContinuation/,
    'low-resolution preview rendering must yield through presented frames during motion');
  assert.match(previewBody, /source: visibleMotionPreview \? 'motion-preview' : 'generated-preview'/,
    'runtime diagnostics must identify an on-demand motion preview');
  assert.match(previewBody, /motionActive: androidDiagnosticsEnabled\s*&&\s*scrollIdleFor\(performance\.now\(\)\) < SCROLL_SETTLE_IDLE_MS/,
    'preview PDF.js work must yield during both slow and fast Android scrolling');
  assert.match(previewBody, /cancelledForHold = true;\s*retryAfterHoldRef\.current = true/,
    'a preview cancelled by motion must retry after the hold ends');
});

test('Android delays every new page raster until its drag or fling ends', () => {
  assert.match(src, /const deferVisibleRaster = !androidDiagnosticsEnabled && shouldDeferVisiblePageRaster/);
  assert.match(src, /androidDiagnosticsEnabled && currentPriority <= 1\s*\?\s*0/);
  assert.match(src, /if \(androidDiagnosticsEnabled && isAppScrollRenderHeld\(\) && !pageJumpPreviewRef\.current\) \{\s*retryAfterHoldRef\.current = true;\s*return;\s*\}/);
  const scheduling = readFileSync(new URL('./pdf-render-scheduling.ts', import.meta.url), 'utf8');
  assert.match(scheduling, /if \(androidRuntime && isAppScrollRenderHeld\(\)\) \{\s*if \(kind === 'page-jump'\) return priority !== 0;\s*if \(kind === 'motion-preview'\) return priority > 1 \|\| isAppInteractionRenderHeld\(\);\s*return true;/,
    'Android allows only visible motion previews while pausing full and offscreen raster work');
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
  assert.match(src, /if \(pageChanged \|\| scaleChanged \|\| rotationChanged \|\| cacheInvalidated\) \{\s*\/\/ Keep the last complete raster[\s\S]*?if \(pageChanged \|\| cacheInvalidated\) \{\s*const c = ref\.current;\s*if \(c\) \{ c\.width = 0; c\.height = 0; \}/);
});

test('Android keeps page brightness stable while browser loading colors stay unchanged', () => {
  assert.match(src, /androidRuntime \? 'bg-\[#101820\]' : 'bg-\[hsl\(40_20%_93%\)\]'/);
  assert.doesNotMatch(src, /androidFastMotion|pdf-motion-dimmer|bg-black\/15/);
});

test('a successfully painted quick preview is visible before the full raster finishes', () => {
  const start = src.indexOf('const quickPreview = async () => {');
  const end = src.indexOf('    // During Android motion, fill visible cache misses', start);
  const body = src.slice(start, end);
  assert.match(body, /context\.drawImage\(small, 0, 0\);[\s\S]*?setBusy\(false\);/);
});

test('a preview claims one render slot and releases that same slot once', () => {
  const start = src.indexOf('const quickPreview = async () => {');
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
  assert.match(src, /if \(previewFlightToken && previewInFlightRef\.current\?\.token === previewFlightToken\) \{\s*previewInFlightRef\.current = null;\s*\}\s*controller\.abort\(\)/,
    'effect cleanup releases only its own reservation before a replacement page starts');
  assert.match(src, /if \(previewInFlightRef\.current\?\.token === flightToken\) \{\s*previewInFlightRef\.current = null;\s*previewFlightToken = null;\s*\}/,
    'late completion from an old page cannot clear a newer page reservation');
});
