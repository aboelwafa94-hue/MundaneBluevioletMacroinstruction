import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// During active scrolling a mounting page must not pay a full-resolution
// bitmap copy as its placeholder: the measured scroll-stall contributor.
// It shows the tiny thumbnail instead and sharpens via the deferred render.
const src = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');

const start = src.indexOf('const paintPlaceholder = () => {');
assert.notEqual(start, -1, 'paintPlaceholder must exist');
const end = src.indexOf('paintPlaceholder();', start);
assert.ok(end > start, 'paintPlaceholder body must end before its call site');
const body = src.slice(start, end);

test('motion-active mounts prefer the cheap thumbnail over the full-resolution copy', () => {
  assert.match(body, /const motionActive = scrollIdleFor\(performance\.now\(\)\) < SCROLL_SETTLE_IDLE_MS;/,
    'placeholder must read the existing scroll-activity signal');
  const motionThumb = body.indexOf('if (motionActive && thumb && thumb.width) {');
  const fullCopy = body.indexOf('context.drawImage(cached.bitmap, 0, 0);');
  assert.ok(motionThumb !== -1, 'motion branch must paint the thumbnail');
  assert.ok(fullCopy !== -1, 'full-resolution copy path must still exist');
  assert.ok(motionThumb < fullCopy, 'thumbnail branch must come before the full copy');
  assert.match(body, /context\.drawImage\(thumb, 0, 0\);\s*setBusy\(false\);/,
    'a painted motion placeholder must appear instead of remaining behind the busy shimmer');
});

test('the no-blank fallback never exceeds today\'s behavior', () => {
  assert.match(body, /if \(!thumb \|\| !thumb\.width\) return;/,
    'without any cached pixels the placeholder still paints nothing, as today');
  assert.match(body, /if \(!cached\) \{/,
    'with no thumbnail, the full-resolution cached copy remains the fallback');
});

test('the thumbnail is stored for every rendered or previewed page', () => {
  const stores = src.match(/storeThumbnail\(thumbKey\(docId, generation, pageNumber\)/g) || [];
  assert.ok(stores.length >= 2, 'full render and quick preview must both store thumbnails');
});

test('motion previews are clearer while their memory stays bounded', () => {
  assert.match(src, /const THUMB_MAX_WIDTH = 320;/,
    'motion previews should reduce the visible pixelation of page edges');
  assert.match(src, /const THUMB_MAX_COUNT = 64;/,
    'keep the number of retained previews bounded');
  assert.match(src, /const MAX_THUMB_CACHE_BYTES = 48 \* 1024 \* 1024;/,
    'bound previews by actual pixel memory for unusual page sizes');
  assert.match(src, /while \(thumbnails\.size > THUMB_MAX_COUNT \|\| thumbnailCacheBytes > MAX_THUMB_CACHE_BYTES\)/,
    'evict old previews when either bound is reached');
});

test('the active page preview outranks nearby pages without increasing cache limits', () => {
  assert.match(src, /const previewPriority = priorityRef\.current === 0 \? -1 : priorityRef\.current;/);
  assert.match(src, /acquire\(previewPriority, controller\.signal\)/);
  assert.match(src, /THUMB_MAX_COUNT = 64/);
  assert.match(src, /MAX_THUMB_CACHE_BYTES = 48 \* 1024 \* 1024/);
});

test('an unfinished page shows a light, non-interactive placeholder instead of black', () => {
  assert.match(src, /pointer-events-none shimmer bg-\[hsl\(40_20%_93%\)\]/);
  assert.match(src, /canvas[\s\S]*?bg-\[hsl\(40_20%_93%\)\]/);
});

test('a successfully painted quick preview is visible before the full raster finishes', () => {
  const start = src.indexOf('const quickPreview = async () => {');
  const end = src.indexOf('if (pageChanged || !lastPage.current)', start);
  const body = src.slice(start, end);
  assert.match(body, /context\.drawImage\(small, 0, 0\);\s*setBusy\(false\);/);
});
