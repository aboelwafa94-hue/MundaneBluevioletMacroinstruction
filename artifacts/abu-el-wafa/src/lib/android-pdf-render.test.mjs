import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const pdfCanvas = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const pdfRuntime = readFileSync(new URL('./pdf.ts', import.meta.url), 'utf8');
const library = readFileSync(new URL('../pages/library.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const inputMode = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');
const annotationLayer = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
const renderCache = readFileSync(new URL('./pdf-render-cache.ts', import.meta.url), 'utf8');
const memoryMonitor = readFileSync(new URL('./pdf-memory-monitor.ts', import.meta.url), 'utf8');
const nativeMemory = readFileSync(new URL('../../src-tauri/src/android_memory.rs', import.meta.url), 'utf8');
const mainActivity = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/MainActivity.kt', import.meta.url), 'utf8');

test('Android requests the highest supported display refresh rate up to 144Hz', () => {
  assert.match(mainActivity, /MAX_REQUESTED_REFRESH_RATE = 144f/);
  assert.match(mainActivity, /activeDisplay\.supportedModes[\s\S]*?it\.refreshRate <= MAX_REQUESTED_REFRESH_RATE[\s\S]*?maxByOrNull \{ it\.refreshRate \}/);
  assert.match(mainActivity, /attributes\.preferredRefreshRate = preferredMode\.refreshRate/);
  assert.match(mainActivity, /requestPeakRefreshRate\(\)/);
  assert.match(mainActivity, /Build\.VERSION\.SDK_INT >= Build\.VERSION_CODES\.R[\s\S]*?windowManager\.defaultDisplay/);
});

test('Android reuses full rasters during slow motion and after fast motion settles', () => {
  // Rasterising into the visible canvas wipes it for the whole render, which is the
  // blank flash Android showed while zooming: every platform blits from an offscreen buffer.
  assert.match(pdfCanvas, /const renderCanvas = \(off = document\.createElement\('canvas'\)\);/);
  assert.doesNotMatch(pdfCanvas, /androidDiagnosticsEnabled\s*\?\s*ref\.current/);
  assert.match(pdfCanvas, /const maxPixels = androidDiagnosticsEnabled\s*\?\s*pageRasterPixelLimit\s*:\s*MAX_PIXELS/);
  assert.match(pdfCanvas, /androidPdfRasterPixelLimit\(\{/);
  assert.match(pdfCanvas, /ANDROID_MAX_PIXELS = 6_000_000/);
  assert.match(pdfCanvas, /MAX_DPR = isAndroidTauriRuntime\(\) \? 2\.5 : 2/);
  assert.match(pdfCanvas, /MAX_BITMAP_CACHE_BYTES = 384 \* 1024 \* 1024/);
  assert.match(pdfCanvas, /ANDROID_MAX_BITMAP_CACHE_BYTES = ANDROID_PDF_CACHE_MAX_BYTES/);
  assert.match(pdfCanvas, /setPdfImageCacheMaximumBytes\(isAndroidTauriRuntime\(\) \? ANDROID_MAX_BITMAP_CACHE_BYTES : MAX_BITMAP_CACHE_BYTES\)/);
  assert.match(pdfCanvas, /const canUseFullRasterCache = \(\) => shouldUseRenderedPageCache\(\);/);
  assert.match(pdfCanvas, /canUseFullRasterCache\(\)\s*&&\s*await drawCached\(\)/);
  assert.match(pdfCanvas, /if \(!isFastScrollPreviewOnlyActive\(androidDiagnosticsEnabled\)\s*&& canUseFullRasterCache\(\) && await drawCached\(\)\) return;/,
    'fast motion uses previews while slow movement and idle can reuse full-raster cache hits');
  assert.match(pdfCanvas, /createImageBitmap\(off\)/);
  assert.match(pdfCanvas, /getPdfImageCacheBudgetBytes\(\)/);
  assert.match(renderCache, /class ByteLruCache/);
  assert.match(renderCache, /setBudgetBytes\(budgetBytes: number\)/);
  assert.match(memoryMonitor, /MEMORY_POLL_INTERVAL_MS = 10_000/);
  assert.match(memoryMonitor, /invoke<DeviceMemoryStatus>\('android_get_memory_info'\)/);
  assert.match(memoryMonitor, /visibilitychange/);
  assert.match(memoryMonitor, /memorypressure/);
  assert.match(nativeMemory, /MemAvailable/);
  assert.match(nativeMemory, /tokio::fs::read_to_string\("\/proc\/meminfo"\)/);
  assert.match(pdfRuntime, /isAndroidTauriRuntime\(\) \? \{ canvasMaxAreaInBytes: 16_000_000 \}/);
});

test('Android keeps the current page and immediate neighbors recent in the raster cache', () => {
  assert.match(pdfCanvas, /if \(priority > 1\) return;[\s\S]*?retainPdfImageCacheKey\(rasterKey\)[\s\S]*?retainPdfImageCacheKey\(previewKey\)/,
    'current and adjacent page cache entries must be retained as their window priority updates');
  assert.match(renderCache, /retain\(key: string\): \(\) => void/);
  assert.match(renderCache, /find\(\(key\) => !this\.retainedKeys\.has\(key\)\)/,
    'unrelated pages must be evicted before pages in the active neighborhood');
  assert.match(pdfCanvas, /\[docId, contentVersion, pageNumber, priority, rasterScale, maxDpr, rotation, landscapePageCache, pageRasterPixelLimit, cacheRevision\]/,
    'cache recency must follow page movement, quality, and document invalidation');
});

test('Android does not blit the same cached full-page raster twice or blur it during motion', () => {
  assert.match(pdfCanvas, /const paintedRasterKeyRef = useRef<string \| null>\(null\)/);
  assert.match(pdfCanvas, /const alreadyPainted = androidDiagnosticsEnabled\s*&&\s*paintedRasterKeyRef\.current === key\s*&&\s*canvas\.width === cached\.width\s*&&\s*canvas\.height === cached\.height/);
  assert.match(pdfCanvas, /if \(!alreadyPainted\) \{\s*canvas\.width = cached\.width;\s*canvas\.height = cached\.height;/,
    'Android reuses the already visible pixels when the cached key and dimensions still match');
  assert.doesNotMatch(pdfCanvas, /downsampleVisibleCanvasForMotion|motionCanvasDownsampledRef/,
    'scroll previews must never destructively replace an already rendered page');
  assert.doesNotMatch(pdfCanvas, /motionPreviewCanvasRef|motionOverlayReady|fastMotionPreview/,
    'fast motion must not cover a complete page with a downsampled canvas');
  assert.match(pdfCanvas, /drawVisiblePdfImage\(context, cached\.image, 0, 0\)/,
    'a cached full raster remains the visible page image during motion');
});

test('zoom raster keys stay quantised while pinch gestures hold raster work', () => {
  assert.match(pdfCanvas, /const rasterScale = quantizePdfRasterScale\(scale\);/);
  assert.match(pdfCanvas, /fullPdfImageKey\(\{\s*docId,\s*generation,\s*pageNumber,\s*scale:\s*rasterScale,\s*dpr:\s*effectiveDpr,\s*rotation,/);
  assert.match(pdfCanvas, /\.\.\.\(landscapePageCache \? \{ pixelLimit: pageRasterPixelLimit \} : \{\}\)/);
  assert.match(pdfCanvas, /\}, \[pdf, docId, contentVersion, pageNumber, rasterScale, maxDpr, rotation, landscapePageCache, pageRasterPixelLimit, cacheRevision, renderRetry\]\);/);
  assert.doesNotMatch(pdfCanvas, /nearestRenderedPage/);
  assert.match(workspace, /<PdfCanvas[^>]*rotation=\{p\.rotation\}/);
  assert.match(workspace, /motionPreviewPriority=\{p\.motionPreviewPriority\}/);
  assert.match(workspace, /pageJumpPreview=\{p\.pageJumpPreview\}/);
  assert.match(workspace, /handlePinchZoomStateChange/);
  assert.match(workspace, /setAppPinchZoomHold\(active\)/);
  assert.match(pdfCanvas, /androidDiagnosticsEnabled && isAppPinchZoomActive\(\)/);
  assert.match(inputMode, /setPinchZoomActive\(true\)/);
  assert.match(inputMode, /setPinchZoomActive\(false\)/);
});

test('Android pinch keeps the old raster until the gesture releases', () => {
  assert.match(pdfCanvas, /const ANDROID_SCALE_RENDER_SETTLE_MS = 220/);
  assert.match(pdfCanvas, /const androidScaleOnlyChange = androidDiagnosticsEnabled\s*&&\s*!pageChanged/);
  assert.match(pdfCanvas, /const renderDelay = androidScaleOnlyChange[\s\S]*?Math\.max\(ANDROID_SCALE_RENDER_SETTLE_MS, normalDelay\)/);
  assert.match(pdfCanvas, /if \(androidDiagnosticsEnabled && isAppPinchZoomActive\(\)\) \{\s*scheduleRender\(\);\s*return;/);
  assert.match(pdfCanvas, /motionActive: androidDiagnosticsEnabled\s*&&\s*\(priorityRef\.current <= 1 \|\| scrollIdleFor\(performance\.now\(\)\) < SCROLL_SETTLE_IDLE_MS\)/,
    'visible quality upgrades keep yielding after touch-up instead of blocking the final frame');
  assert.match(pdfCanvas, /if \(!getCachedPdfPreview\(previewKey\)\) \{\s*try \{\s*storePreview/);
  assert.match(pdfCanvas, /lastPage\.current = pageNumber;\s*lastDocId\.current = docId;\s*lastContentVersion\.current = contentVersion;\s*lastScale\.current = rasterScale;\s*lastRotation\.current = rotation/);
  assert.match(workspace, /setAppPinchZoomHold\(active\)/);
  assert.match(workspace, /handlePinchZoomStateChange,\s*handleAndroidFlingFrame,\s*\)/);
});

test('changing page visibility priority does not cancel and restart an in-flight render', () => {
  assert.match(pdfCanvas, /const priorityRef = useRef\(priority\);\s*priorityRef\.current = priority;/);
  assert.match(pdfCanvas, /acquire\(\s*\(\) => priorityRef\.current,\s*controller\.signal,\s*\(\) => \{\s*cancellationReason = 'scroll-hold';\s*retryAfterHoldRef\.current = true;/);
  assert.match(pdfCanvas, /\}, \[pdf, docId, contentVersion, pageNumber, rasterScale, maxDpr, rotation, landscapePageCache, pageRasterPixelLimit, cacheRevision, renderRetry\]\);/);
  assert.doesNotMatch(pdfCanvas, /\}, \[pdf, docId, contentVersion, pageNumber, rasterScale, maxDpr, rotation, landscapePageCache, pageRasterPixelLimit, cacheRevision, priority, renderRetry\]\);/);
  assert.match(pdfCanvas, /useEffect\(\(\) => \{ drainQueue\(\); \}, \[priority, motionPreviewPriority, pageJumpPreview\]\);/);
});

test('Android uses visible PDF tiles for crisp zoom without changing other platforms', () => {
  assert.match(pdfCanvas, /if \(!androidRuntime\) \{\s*setTileViews\(\[\]\);/);
  assert.match(pdfCanvas, /const tileMode = isAppPinchZoomActive\(\)\s*\|\|\s*\(landscapePageCache && layoutScale <= 2\.5\s*\?\s*!landscapeFullPageReady\s*:\s*fullPagePixelDemand > ANDROID_MAX_PIXELS\)/);
  assert.match(pdfCanvas, /const allowTileWork = !fastScroll && !pageJumpPreviewRef\.current/);
  assert.match(pdfCanvas, /page\.render\(\{\s*canvas: null,\s*canvasContext: context,\s*viewport,\s*transform:/);
  assert.match(pdfCanvas, /cachePdfTile\(key/);
  assert.match(pdfCanvas, /tileViews\.map\(\(tile\) => \(\s*<PdfTileCanvas/);
  assert.match(pdfCanvas, /const TILE_PREFETCH_STEP_TIMEOUT_MS = 20_000/);
  assert.match(annotationLayer, /className=\{androidAutoInputRouting \? 'absolute inset-0 z-\[4\]' : 'absolute inset-0'\}/,
    'saved annotation SVGs must stay above Android zoom tiles during pinch zoom');
});

test('document replacement clears old images and prevents stale async raster writes', () => {
  assert.match(renderCache, /documentGenerations\.set\(docId,[\s\S]*?\+ 1\)/);
  assert.match(renderCache, /globalGeneration\+\+/);
  assert.match(pdfCanvas, /currentPdfCacheGeneration\(docId\) === generation && !controller\.signal\.aborted/);
});

test('library status identifies Android and desktop builds instead of always saying web prototype', () => {
  assert.match(library, /const androidApp = isTauri\(\) && \/Android\/i\.test\(navigator\.userAgent\)/);
  assert.match(library, /const windowsApp = isTauri\(\) && \/Windows\/i\.test\(navigator\.userAgent\)/);
  assert.match(library, /const runtimeLabel = androidApp[\s\S]*?windowsApp[\s\S]*?نسخة ويب تجريبية/);
  assert.doesNotMatch(library, /t\('نسخة ويب تجريبية — ليست EXE', 'Web prototype — not an EXE'\)/);
});
