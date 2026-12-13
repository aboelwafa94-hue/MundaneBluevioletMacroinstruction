import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { friendlyPptxError } from './pptx';
import {
  canStartPptxSwipe,
  createAnnotatedPptxRenderer,
  normalizePptxSlideTransition,
  resolvePptxScrollAxis,
  resolvePptxNavigationTransition,
  resolvePptxPageTurnStride,
  resolvePptxViewportFit,
  resolvePptxSwipeDirection,
  resolvePptxWheelDirection,
  resolvePptxWheelPageSteps,
  renderStaticPptxSlide,
  visitPptxSlideAnnotations,
} from './pptx-rendering';

const fakeCanvas = {} as HTMLCanvasElement;

test('PPTX paragraph defaults are initialized before bullet parsing', async () => {
  const rendererSource = await readFile(
    new URL('../../node_modules/pptx-browser/src/render.js', import.meta.url),
    'utf8',
  );
  const paragraphStart = rendererSource.indexOf('for (const para of paragraphs)');
  const defaultRunStyle = rendererSource.indexOf("const defRPr = g1(pPr, 'defRPr');", paragraphStart);
  const bulletParser = rendererSource.indexOf(
    'const bullet = pPr ? parseBullet(pPr, defRPr, themeColors, themeData) : null;',
    paragraphStart,
  );

  assert.notEqual(paragraphStart, -1);
  assert.notEqual(defaultRunStyle, -1);
  assert.notEqual(bulletParser, -1);
  assert.ok(defaultRunStyle < bulletParser);
});

test('PPTX renderer modules are optimized before first use and fetch errors show a safe recovery message', async () => {
  const viteConfig = await readFile(new URL('../../vite.config.ts', import.meta.url), 'utf8');
  assert.match(viteConfig, /optimizeDeps:\s*\{\s*include:\s*\[[^\]]*'pptx-browser'[^\]]*'pptx-browser\/animation'/s);

  const friendlyMessage = friendlyPptxError(new Error(
    'Failed to fetch dynamically imported module: https://preview.test/node_modules/.vite/deps/pptx-browser.js?v=stale',
  ));
  assert.equal(friendlyMessage, 'تعذر تحميل محرّك PowerPoint مؤقتًا. حدّثي الصفحة ثم أعيدي استيراد الملف.');
  assert.doesNotMatch(friendlyMessage, /https?:\/\//);
});

test('static PPTX rendering maps 1-based viewer pages to the renderer slide index and rejects invalid pages', async () => {
  const rendered: Array<[number, unknown, number | undefined]> = [];
  const renderer = {
    slideCount: 3,
    slideSize: { cx: 960, cy: 540 },
    async renderSlide(index: number, canvas: HTMLCanvasElement, width?: number) {
      rendered.push([index, canvas, width]);
    },
  };

  assert.equal(await renderStaticPptxSlide(renderer, 2, fakeCanvas, 1200), 2);
  assert.deepEqual(rendered, [[1, fakeCanvas, 1200]]);
  await assert.rejects(renderStaticPptxSlide(renderer, 0, fakeCanvas), RangeError);
  await assert.rejects(renderStaticPptxSlide(renderer, 4, fakeCanvas), RangeError);
});

test('slide transitions normalize supported effects and skip cuts safely', () => {
  assert.deepEqual(normalizePptxSlideTransition({ type: 'fade', duration: 700, dir: 'l' }), {
    type: 'fade', duration: 600, dir: 'l',
  });
  assert.deepEqual(normalizePptxSlideTransition({ type: 'push', duration: 12000, dir: 'u' }), {
    type: 'push', duration: 600, dir: 'u',
  });
  assert.deepEqual(normalizePptxSlideTransition({ type: 'fade', duration: Number.NaN, dir: 'l' }), {
    type: 'fade', duration: 450, dir: 'l',
  });
  assert.equal(normalizePptxSlideTransition({ type: 'cut', duration: 0, dir: 'r' }), null);
  assert.equal(normalizePptxSlideTransition(null), null);
});

test('PPTX navigation reads the outgoing slide transition', () => {
  const renderer = {
    slideCount: 3,
    getTransition(index: number) {
      return index === 0
        ? { type: 'fade', duration: 450, dir: 'l' }
        : index === 1
          ? { type: 'wipe', duration: 900, dir: 'r' }
          : { type: 'cut', duration: 0, dir: 'l' };
    },
  };

  assert.deepEqual(resolvePptxNavigationTransition(renderer, 2, 3), {
    type: 'wipe', duration: 600, dir: 'r',
  });
  assert.equal(resolvePptxNavigationTransition(renderer, 3, 2), null);
  assert.equal(resolvePptxNavigationTransition(renderer, 2, 2), null);
});

test('PPTX automatic scrolling stays vertical unless horizontal is explicitly selected', () => {
  assert.equal(resolvePptxScrollAxis('auto'), 'vertical');
  assert.equal(resolvePptxScrollAxis('vertical'), 'vertical');
  assert.equal(resolvePptxScrollAxis('horizontal'), 'horizontal');
});

test('single-slide PPTX slots reserve one full reader viewport per slide', () => {
  assert.equal(resolvePptxPageTurnStride(576, 680, 20), 680);
  assert.equal(resolvePptxPageTurnStride(760, 680, 20), 780);
  assert.equal(resolvePptxPageTurnStride(576, 500, 20), 596);
  assert.equal(resolvePptxPageTurnStride(Number.NaN, 680, 20), 680);
});

test('single-slide PPTX fit fills the viewport without cropping slide content', () => {
  const fit = resolvePptxViewportFit(1280, 720, 1024, 768);
  assert.deepEqual(fit, {
    width: 1024,
    height: 768,
    scaleX: 0.8,
    scaleY: 768 / 720,
    renderScale: 768 / 720,
  });
  assert.equal(resolvePptxViewportFit(1280, 720, 1024, 768, 1.25).width, 1280);
  assert.equal(resolvePptxViewportFit(1280, 720, 1024, 768, 1.25).height, 960);
});

test('non-continuous PPTX layout separates the next slide by at least one reader viewport', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const pageTurnSlots = meta\?\.kind === 'pptx' && activeTurnMode !== 'continuous'/);
  assert.match(workspace, /y \+= pageTurnSlots\s*\? resolvePptxPageTurnStride\(hs\[i\], box\.h, PDF_CONTINUOUS_PAGE_GAP\)/);
  assert.match(workspace, /total = Math\.max\(\s*box\.h,\s*lastTop \+ box\.h - pagePad,\s*lastTop \+ hs\[lastIndex\] \+ bottomPad,/);
  assert.match(workspace, /const fullViewportPptxSlide = isPptxDocument\s*&& \(pageSettings\.turnMode === 'single' \|\| pageSettings\.turnMode === 'page'\)/);
  assert.match(workspace, /resolvePptxViewportFit\(size\.w, size\.h, box\.w, box\.h, zoom\)/);
});

test('PPTX swipe direction supports either axis and ignores short or diagonal gestures', () => {
  assert.equal(resolvePptxSwipeDirection(4, -120, 'vertical'), 1);
  assert.equal(resolvePptxSwipeDirection(0, 120, 'vertical'), -1);
  assert.equal(resolvePptxSwipeDirection(-140, 12, 'horizontal'), 1);
  assert.equal(resolvePptxSwipeDirection(140, 12, 'horizontal'), -1);
  assert.equal(resolvePptxSwipeDirection(-140, 12, 'both'), 1);
  assert.equal(resolvePptxSwipeDirection(140, 12, 'both'), -1);
  assert.equal(resolvePptxSwipeDirection(4, -120, 'both'), 1);
  assert.equal(resolvePptxSwipeDirection(0, 120, 'both'), -1);
  assert.equal(resolvePptxSwipeDirection(8, -40, 'vertical'), null);
  assert.equal(resolvePptxSwipeDirection(90, -80, 'vertical'), null);
  assert.equal(resolvePptxSwipeDirection(90, -80, 'both'), null);
  assert.equal(resolvePptxSwipeDirection(0, -180, 'vertical', 64, 800), null);
  assert.equal(resolvePptxSwipeDirection(0, -180, 'vertical', 64, 240), 1);
});

test('PPTX swipe input routing preserves Android pen and finger writing', () => {
  assert.equal(canStartPptxSwipe({
    pointerType: 'touch', inputMode: 'scroll', androidAutoRouting: false,
    androidFingerWritingEnabled: false, button: 0, buttons: 1,
  }), true);
  assert.equal(canStartPptxSwipe({
    pointerType: 'touch', inputMode: 'write', androidAutoRouting: true,
    androidFingerWritingEnabled: false, button: 0, buttons: 1,
  }), true);
  assert.equal(canStartPptxSwipe({
    pointerType: 'touch', inputMode: 'scroll', androidAutoRouting: true,
    androidFingerWritingEnabled: true, button: 0, buttons: 1,
  }), false);
  assert.equal(canStartPptxSwipe({
    pointerType: 'pen', inputMode: 'scroll', androidAutoRouting: true,
    androidFingerWritingEnabled: false, button: 0, buttons: 1,
  }), false);
  assert.equal(canStartPptxSwipe({
    pointerType: 'pen', inputMode: 'write', androidAutoRouting: false,
    androidFingerWritingEnabled: false, button: 0, buttons: 1,
  }), false);
  assert.equal(canStartPptxSwipe({
    pointerType: 'mouse', inputMode: 'scroll', androidAutoRouting: false,
    androidFingerWritingEnabled: false, button: 0, buttons: 1,
  }), true);
});

test('fullscreen single-page PPTX wheel direction follows the selected axis', () => {
  assert.equal(resolvePptxWheelDirection(0, 80, 'vertical'), 1);
  assert.equal(resolvePptxWheelDirection(0, -80, 'vertical'), -1);
  assert.equal(resolvePptxWheelDirection(-50, 0, 'horizontal'), -1);
  assert.equal(resolvePptxWheelDirection(50, 0, 'horizontal'), 1);
  assert.equal(resolvePptxWheelDirection(0, 1, 'vertical'), null);
});

test('rapid PPTX wheel input accumulates trackpad deltas and counts repeated wheel notches', () => {
  assert.deepEqual(resolvePptxWheelPageSteps(100, 0), { steps: 1, remainder: 0 });
  assert.deepEqual(resolvePptxWheelPageSteps(240, 0), { steps: 2, remainder: 0 });
  assert.deepEqual(resolvePptxWheelPageSteps(-190, 0), { steps: 2, remainder: 0 });
  assert.deepEqual(resolvePptxWheelPageSteps(20, 20), { steps: 1, remainder: 0 });
  assert.deepEqual(resolvePptxWheelPageSteps(-20, 20), { steps: 0, remainder: 0 });
  assert.deepEqual(resolvePptxWheelPageSteps(Number.NaN, 0), { steps: 0, remainder: 0 });
});

test('PPTX fullscreen fits each complete slide and keeps scroll layout consistent with its axis', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /else if \(meta\?\.kind === 'pptx'\) \{\s*if \(!restoringSavedFullscreen\) applyFitMode\('page'\);/);
  assert.match(workspace, /const isFullscreenPptx = isFs && layer === 'page' && meta\?\.kind === 'pptx'/);
  assert.match(workspace, /const pagePad = isFullscreenPptx \|\| fullViewportPptxSlide \? 0 : 12/);
  assert.match(workspace, /const bottomPad = isFullscreenPptx \|\| fullViewportPptxSlide \? 0 : 24/);
  assert.match(workspace, /const horizontalFitInset = isFullscreenPptx \? 0 : 24/);
  assert.match(workspace, /setScrollAxis\(resolvePptxScrollAxis\(pageSettings\.scrollDirection\)\)/);
  assert.match(workspace, /pageSettings\.scrollDirection === 'auto' && meta\?\.kind !== 'pptx' && pages\[0\]\.w > pages\[0\]\.h/);
});

test('PPTX pages do not snap-stop between distant navigation targets', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /scrollSnapType: miniWhiteboardResizeActive \|\| isPdfFullscreen \|\| meta\?\.kind === 'pptx' \|\| activeTurnMode === 'continuous'\s+\? 'none'/);
});

test('PPTX slide changes play imported transitions and keep renders isolated from stale requests', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const canvas = await readFile(new URL('../components/pptx-slide-canvas.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /requestPptxTransition\(previousTarget, next\)/);
  assert.match(workspace, /data-testid="pptx-edge-navigation"/);
  assert.match(workspace, /data-testid="pptx-edge-navigation"[\s\S]*?z-\[90\]/);
  assert.match(workspace, /data-testid="button-pptx-next-slide-edge"/);
  assert.match(workspace, /data-testid="button-pptx-previous-slide-edge"/);
  assert.match(workspace, /shouldStartPointerDrag\(\{[\s\S]*?allowNonPrimaryPen: windowsDesktopInput/);
  assert.match(workspace, /beginPptxTouchSwipe\(event\)/);
  assert.match(workspace, /finishPptxTouchSwipe\(event\)/);
  assert.match(workspace, /event\.pointerType !== 'touch'[\s\S]*?setPointerCapture\(event\.pointerId\)/);
  assert.match(workspace, /pptxTouchSwipeStart\.current\?\.pointerId !== event\.pointerId \|\| event\.pointerType === 'touch'/);
  assert.match(workspace, /isSelectedAnnotationTarget\(event\.target\)/);
  assert.match(workspace, /meta\?\.kind === 'pptx' && layer === 'page' && pageSettings\.turnMode !== 'continuous'/);
  assert.match(workspace, /const quickDirection = resolvePptxSwipeDirection\(\s*deltaX,\s*deltaY,\s*'both',\s*64,\s*performance\.now\(\) - swipe\.startedAt,\s*\);/);
  assert.match(workspace, /resolvePptxSwipeDirection\(deltaX,\s*deltaY,\s*'both',\s*64\)/);
  assert.match(workspace, /canStartPptxSwipe\(\{\s*pointerType: event\.pointerType,[\s\S]*?androidFingerWritingEnabled,/);
  assert.match(workspace, /resolvePptxWheelDirection\(dx, dy, wheelAxis, 0\.5\)/);
  assert.match(workspace, /resolvePptxWheelPageSteps\(signedWheelDelta, gesture\.accumulated\)/);
  assert.match(workspace, /Math\.abs\(toPage - fromPage\) !== 1/);
  assert.match(workspace, /activePptxTransitionId\.current !== null/);
  assert.doesNotMatch(workspace, /previous\.at < 1200/);
  assert.match(workspace, /if \(isPptxDocument && activeTurnMode !== 'continuous'\)/);
  assert.match(workspace, /navigationPageRef\.current/);
  assert.match(workspace, /const currentPage = navigationPageRef\.current;\s*if \(activeTurnMode === 'spread'\)/);
  assert.match(workspace, /goPage\(currentPage \+ direction \* activeNavigationStep\)/);
  assert.match(workspace, /if \(navigationPageRef\.current === swipe\.page\) stepPage\(direction\)/);
  assert.match(workspace, /transitionFromPage=\{p\.pptxTransitionFromPage\}/);
  assert.match(canvas, /const target = document\.createElement\('canvas'\)/);
  assert.match(canvas, /resolvePptxNavigationTransition\(renderer, transitionFromPage, pageNumber\)/);
  assert.match(canvas, /await import\('pptx-browser\/animation'\)/);
  assert.match(canvas, /renderTransitionFrame\(context, previous, target, transition!, progress\)/);
  assert.match(canvas, /إعادة عرض الشريحة/);
});

test('PPTX PDF export renders the right slide first, then overlays annotations from that same page', async () => {
  const calls: string[] = [];
  const renderer = {
    slideCount: 3,
    slideSize: { cx: 1000, cy: 600 },
    async renderSlide(index: number) { calls.push(`render:${index}`); },
  };
  const annotated = createAnnotatedPptxRenderer(
    renderer,
    async (page) => { calls.push(`read:${page}`); return [{ id: `mark-${page}` }]; },
    async (_canvas, annotations, width, height) => { calls.push(`draw:${annotations[0]?.id}:${width}x${height}`); },
    1000,
    600,
  );

  await annotated.renderSlide(1, fakeCanvas, 1400);
  assert.deepEqual(calls, ['render:1', 'read:2', 'draw:mark-2:1000x600']);
  await assert.rejects(annotated.renderSlide(3, fakeCanvas), RangeError);
});

test('PPTX overlay export visits each slide once, skips empty annotations, and reports progress', async () => {
  const visits: Array<[number, string[]]> = [];
  const progress: Array<[number, number]> = [];
  await visitPptxSlideAnnotations(
    3,
    async (page) => page === 2 ? [{ id: 'slide-2-a' }, { id: 'slide-2-b' }] : [],
    async (slideIndex, annotations) => visits.push([slideIndex, annotations.map((entry) => String(entry.id))]),
    (done, total) => progress.push([done, total]),
  );

  assert.deepEqual(visits, [[1, ['slide-2-a', 'slide-2-b']]]);
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
});
