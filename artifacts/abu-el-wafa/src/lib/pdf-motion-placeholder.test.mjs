import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// During active scrolling a mounting page must not pay a full-resolution
// bitmap copy as its placeholder: the measured scroll-stall contributor.
// It shows the tiny thumbnail instead and sharpens via the deferred render.
const src = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const cache = readFileSync(new URL('./pdf-render-cache.ts', import.meta.url), 'utf8');
const budget = readFileSync(new URL('./pdf-memory-budget.ts', import.meta.url), 'utf8');

const start = src.indexOf('const paintPlaceholder = () => {');
assert.notEqual(start, -1, 'paintPlaceholder must exist');
const end = src.indexOf('paintPlaceholder();', start);
assert.ok(end > start, 'paintPlaceholder body must end before its call site');
const body = src.slice(start, end);

test('fast-motion mounts prefer the cheap thumbnail over the full-resolution copy', () => {
  assert.match(body, /const motionActive = androidDiagnosticsEnabled\s*\?\s*isAppFastScrollActive\(\)\s*:\s*scrollIdleFor\(performance\.now\(\)\) < SCROLL_SETTLE_IDLE_MS;/,
    'placeholder must read the existing scroll-activity signal');
  const motionThumb = body.indexOf('if (motionActive && thumb && thumb.width) {');
  const fullCopy = body.indexOf('context.drawImage(cached.image, 0, 0);');
  assert.ok(motionThumb !== -1, 'motion branch must paint the thumbnail');
  assert.ok(fullCopy !== -1, 'full-resolution copy path must still exist');
  assert.ok(motionThumb < fullCopy, 'thumbnail branch must come before the full copy');
  assert.match(body, /context\.drawImage\(thumb\.image, 0, 0\);[\s\S]*?setBusy\(false\);/,
    'a painted motion placeholder must appear instead of remaining behind the busy shimmer');
});

test('Android pages without cached pixels use a dark fallback instead of white', () => {
  assert.match(body, /if \(!thumb \|\| !thumb\.width\) return;/,
    'an unavailable thumbnail does not copy unrelated page pixels');
  assert.match(src, /androidRuntime \? 'bg-\[#101820\]' : 'bg-\[hsl\(40_20%_93%\)\]'/,
    'Android canvas background must remain dark while a page preview is unavailable');
  assert.match(src, /busy && !androidRuntime && <div className="pointer-events-none absolute inset-0 z-\[1\] shimmer bg-\[hsl\(40_20%_93%\)\]"/,
    'loading shimmer remains browser-only so Android page brightness does not change');
  assert.doesNotMatch(src, /pdf-motion-dimmer|bg-black\/15/,
    'Android must not place a dark overlay over rendered PDF pixels');
  assert.match(body, /if \(!cached\) \{/,
    'with no thumbnail, the full-resolution cached copy remains the fallback');
});

test('the thumbnail is stored for every rendered or previewed page', () => {
  const stores = src.match(/storePreview\(previewKey,/g) || [];
  assert.ok(stores.length >= 2, 'full render and quick preview must both store thumbnails');
});

test('motion previews are clearer while their memory stays bounded', () => {
  assert.match(src, /const THUMB_MAX_WIDTH = 320;/,
    'motion previews should reduce the visible pixelation of page edges');
  assert.match(src, /cachePdfPreview\(key,/,
    'previews must use the shared raster cache');
  assert.match(cache, /export class ByteLruCache/,
    'raster and preview images must share a byte-bounded LRU');
  assert.match(cache, /while \(this\.bytes > this\.budgetBytes && this\.entries\.size > 0\)/,
    'oldest images must be evicted when the active memory budget is reached');
  assert.match(budget, /ANDROID_PDF_CACHE_MAX_BYTES = 256 \* MIB/,
    'high-memory Android devices may use the expanded cache ceiling');
});

test('thumbnail work uses the shared cache budget and queued priority ordering', () => {
  assert.match(src, /const previewQueuePriority = \(\) => previewRenderPriority\(\s*androidDiagnosticsEnabled && isAppFastScrollActive\(\)\s*\?\s*motionPreviewPriorityRef\.current\s*:\s*priorityRef\.current,/);
  assert.match(src, /acquire\(previewQueuePriority, controller\.signal, \(\) => \{\s*cancelledForHold = true;\s*retryAfterHoldRef\.current = true;\s*\}, 'preview'\);/);
  assert.match(src, /getPdfImageCacheBudgetBytes\(\)/);
  assert.match(cache, /setBudgetBytes\(budgetBytes: number\)/);
});

test('Android fast motion renders consistent low-resolution previews for every visible page', () => {
  assert.match(src, /const motionPreviewAllowed = androidDiagnosticsEnabled\s*&&\s*isAppFastScrollActive\(\)\s*&&\s*motionPreviewPriorityRef\.current <= 1;/);
  assert.match(src, /const shouldGenerateNewPreview = !androidDiagnosticsEnabled\s*\|\|\s*motionPreviewAllowed\s*\|\|\s*pageJumpPreviewRef\.current\s*\|\|\s*\(!isAppScrollRenderHeld\(\)\s*&&\s*shouldGeneratePdfQuickPreview\(priorityRef\.current\)\);/);
  assert.match(src, /if \(\(pageChanged \|\| scaleChanged \|\| rotationChanged \|\| cacheInvalidated\)\s*&& shouldGenerateNewPreview\) void quickPreview\(\);/);
  assert.match(src, /const visibleMotionPreview = androidDiagnosticsEnabled\s*&&\s*isAppFastScrollActive\(\)\s*&&\s*motionPreviewPriorityRef\.current <= 1;/);
  assert.match(src, /const directPageJumpPreview = androidDiagnosticsEnabled && pageJumpPreviewRef\.current;/);
  assert.match(src, /pageJumpPreviewRef\.current\s*\|\|\s*\(!isAppScrollRenderHeld\(\)/);
  assert.match(src, /pageJumpPreviewRef\.current \? 'page-jump' : 'full'/);
  assert.match(src, /const motionPreviewCanvasRef = useRef<HTMLCanvasElement \| null>\(null\)/);
  assert.match(src, /context\.drawImage\(current, 0, 0, target\.width, target\.height\)/,
    'fast motion downsamples into a separate overlay without changing the source raster');
  assert.doesNotMatch(src, /downsampleVisibleCanvasForMotion|motionCanvasDownsampledRef/);
  assert.match(src, /motionPreviewRef\.current\?\.\(\)/);
  const previewStart = src.indexOf('const quickPreview = async () => {');
  const previewEnd = src.indexOf('    // Fast Android motion uses low-resolution previews', previewStart);
  const previewBody = src.slice(previewStart, previewEnd);
  assert.match(previewBody, /previewTask\.onContinue =[\s\S]*?schedulePdfRenderContinuation/,
    'low-resolution preview rendering must yield through presented frames during motion');
  assert.match(previewBody, /motionActive: androidDiagnosticsEnabled\s*&&\s*scrollIdleFor\(performance\.now\(\)\) < SCROLL_SETTLE_IDLE_MS/,
    'preview PDF.js work must yield during both slow and fast Android scrolling');
  assert.match(previewBody, /cancelledForHold && !controller\.signal\.aborted[\s\S]*?motionPreviewRef\.current\?\.\(\)/,
    'a preview cancelled while its page is offscreen must retry if it becomes a neighbor during motion');
});

test('Android keeps adjacent full rasters during slow motion and uses previews only during fast motion', () => {
  assert.match(src, /const deferVisibleRaster = !androidDiagnosticsEnabled && shouldDeferVisiblePageRaster/);
  assert.match(src, /androidDiagnosticsEnabled && currentPriority <= 1\s*\?\s*0/);
  assert.match(src, /const deferForMotion = androidDiagnosticsEnabled\s*\?\s*priorityRef\.current > 1/);
  const scheduling = readFileSync(new URL('./pdf-render-scheduling.ts', import.meta.url), 'utf8');
  assert.match(scheduling, /if \(androidRuntime && isAppScrollRenderHeld\(\)\) \{\s*if \(isAppInteractionRenderHeld\(\) && priority !== 0\) return true;\s*if \(isAppFastScrollActive\(\)\) \{\s*if \(kind === 'page-jump'\) return priority !== 0;\s*return kind === 'preview' \? !Number\.isFinite\(priority\) \|\| priority >= -1 : true;\s*\}\s*return \(kind !== 'full' && kind !== 'page-jump'\) \|\| !Number\.isFinite\(priority\) \|\| priority > 1;/,
    'slow movement keeps current/adjacent full rasters; fast movement switches them to previews');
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
  const end = src.indexOf('    // Fast Android motion uses low-resolution previews', start);
  const body = src.slice(start, end);
  assert.match(body, /context\.drawImage\(small, 0, 0\);[\s\S]*?setBusy\(false\);/);
});

test('a preview claims one render slot and releases that same slot once', () => {
  const start = src.indexOf('const quickPreview = async () => {');
  const end = src.indexOf('    // Fast Android motion uses low-resolution previews', start);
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
