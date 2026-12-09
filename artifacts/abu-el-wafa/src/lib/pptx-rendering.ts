export interface StaticPptxRenderer {
  slideCount: number;
  slideSize: { cx: number; cy: number };
  renderSlide: (slideIndex: number, canvas: HTMLCanvasElement | OffscreenCanvas, width?: number) => Promise<unknown>;
  getTransition?: (slideIndex: number) => PptxSlideTransition | null;
}

export interface PptxSlideTransition {
  type: string;
  duration: number;
  dir: string;
}

export function normalizePptxSlideTransition(value: PptxSlideTransition | null | undefined): PptxSlideTransition | null {
  if (!value || typeof value.type !== 'string' || value.type.toLowerCase() === 'cut') return null;
  return {
    type: value.type.toLowerCase(),
    duration: Number.isFinite(value.duration) ? Math.max(120, Math.min(600, value.duration)) : 450,
    dir: value.dir === 'r' || value.dir === 'u' || value.dir === 'd' ? value.dir : 'l',
  };
}

export function resolvePptxNavigationTransition(
  renderer: Pick<StaticPptxRenderer, 'slideCount' | 'getTransition'>,
  fromPage: number,
  toPage: number,
) {
  if (
    !renderer.getTransition ||
    !Number.isInteger(fromPage) ||
    !Number.isInteger(toPage) ||
    fromPage < 1 ||
    toPage < 1 ||
    fromPage > renderer.slideCount ||
    toPage > renderer.slideCount ||
    fromPage === toPage
  ) return null;

  // PowerPoint stores the transition on the slide being left.
  return normalizePptxSlideTransition(renderer.getTransition(fromPage - 1));
}

export function resolvePptxScrollAxis(direction: 'vertical' | 'horizontal' | 'auto') {
  return direction === 'horizontal' ? 'horizontal' : 'vertical';
}

export function resolvePptxPageTurnStride(slideHeight: number, viewportHeight: number, gap: number) {
  const safeSlideHeight = Number.isFinite(slideHeight) && slideHeight > 0 ? slideHeight : 1;
  const safeViewportHeight = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 1;
  const safeGap = Number.isFinite(gap) && gap >= 0 ? gap : 0;
  return Math.max(safeViewportHeight, safeSlideHeight + safeGap);
}

export function resolvePptxViewportFit(
  pageWidth: number,
  pageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  zoom = 1,
) {
  const safePageWidth = Number.isFinite(pageWidth) && pageWidth > 0 ? pageWidth : 1;
  const safePageHeight = Number.isFinite(pageHeight) && pageHeight > 0 ? pageHeight : 1;
  const safeViewportWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1;
  const safeViewportHeight = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 1;
  const safeZoom = Number.isFinite(zoom) ? Math.max(0.05, zoom) : 1;
  const width = safeViewportWidth * safeZoom;
  const height = safeViewportHeight * safeZoom;
  const scaleX = width / safePageWidth;
  const scaleY = height / safePageHeight;
  return { width, height, scaleX, scaleY, renderScale: Math.max(scaleX, scaleY) };
}

export function resolvePptxWheelDirection(
  deltaX: number,
  deltaY: number,
  axis: 'horizontal' | 'vertical',
  minDelta = 2,
): -1 | 1 | null {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY) || !Number.isFinite(minDelta) || minDelta < 0) return null;
  const primary = axis === 'horizontal' ? deltaX : deltaY;
  if (Math.abs(primary) < minDelta) return null;
  return primary > 0 ? 1 : -1;
}

export function resolvePptxWheelPageSteps(
  delta: number,
  accumulated: number,
  threshold = 40,
  typicalWheelStep = 100,
): { steps: number; remainder: number } {
  if (
    !Number.isFinite(delta) ||
    !Number.isFinite(accumulated) ||
    !Number.isFinite(threshold) ||
    !Number.isFinite(typicalWheelStep) ||
    threshold <= 0 ||
    typicalWheelStep <= 0
  ) return { steps: 0, remainder: 0 };

  const magnitude = Math.abs(delta);
  if (magnitude >= threshold) {
    return {
      steps: Math.max(1, Math.min(10, Math.round(magnitude / typicalWheelStep))),
      remainder: 0,
    };
  }

  const total = accumulated + delta;
  const steps = Math.min(10, Math.floor(Math.abs(total) / threshold));
  return {
    steps,
    remainder: total - Math.sign(total) * steps * threshold,
  };
}

export function resolvePptxSwipeDirection(
  deltaX: number,
  deltaY: number,
  axis: 'horizontal' | 'vertical' | 'both',
  minDistance = 64,
  durationMs = 0,
): -1 | 1 | null {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY) || !Number.isFinite(durationMs) || durationMs > 500) return null;
  const horizontal = axis === 'horizontal' || (axis === 'both' && Math.abs(deltaX) >= Math.abs(deltaY));
  const primary = horizontal ? deltaX : deltaY;
  const crossAxis = horizontal ? deltaY : deltaX;
  if (Math.abs(primary) < minDistance || Math.abs(primary) < Math.abs(crossAxis) * 1.2) return null;
  return primary < 0 ? 1 : -1;
}

export function canStartPptxSwipe({
  pointerType,
  inputMode,
  androidAutoRouting,
  androidFingerWritingEnabled,
  button,
  buttons,
}: {
  pointerType: string;
  inputMode: 'scroll' | 'write';
  androidAutoRouting: boolean;
  androidFingerWritingEnabled: boolean;
  button: number;
  buttons: number;
}): boolean {
  if (pointerType === 'touch') {
    return androidAutoRouting ? !androidFingerWritingEnabled : inputMode === 'scroll';
  }
  if (inputMode !== 'scroll') return false;
  if (pointerType === 'mouse') return button === 0;
  return pointerType === 'pen'
    && !androidAutoRouting
    && (button === 0 || (buttons & 1) === 1);
}

export type SlideAnnotationReader = (pageNumber: number) => Promise<unknown[]>;

export async function renderStaticPptxSlide(
  renderer: StaticPptxRenderer,
  pageNumber: number,
  canvas: HTMLCanvasElement | OffscreenCanvas,
  width?: number,
) {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > renderer.slideCount) {
    throw new RangeError('PowerPoint page number is outside the presentation');
  }
  await renderer.renderSlide(pageNumber - 1, canvas, width);
  return pageNumber;
}

export function createAnnotatedPptxRenderer(
  renderer: StaticPptxRenderer,
  readAnnotations: SlideAnnotationReader,
  drawAnnotations: (canvas: HTMLCanvasElement | OffscreenCanvas, annotations: unknown[], width: number, height: number) => Promise<void>,
  logicalWidth: number,
  logicalHeight: number,
) {
  return {
    slideCount: renderer.slideCount,
    slideSize: renderer.slideSize,
    renderSlide: async (slideIndex: number, canvas: HTMLCanvasElement | OffscreenCanvas, width?: number) => {
      if (!Number.isInteger(slideIndex) || slideIndex < 0 || slideIndex >= renderer.slideCount) {
        throw new RangeError('PowerPoint slide index is outside the presentation');
      }
      await renderer.renderSlide(slideIndex, canvas, width);
      const annotations = await readAnnotations(slideIndex + 1);
      await drawAnnotations(canvas, annotations, logicalWidth, logicalHeight);
    },
  };
}

export async function visitPptxSlideAnnotations(
  slideCount: number,
  readAnnotations: SlideAnnotationReader,
  visit: (slideIndex: number, annotations: unknown[]) => Promise<void>,
  onProgress?: (done: number, total: number) => void,
) {
  for (let slideIndex = 0; slideIndex < slideCount; slideIndex++) {
    const annotations = await readAnnotations(slideIndex + 1);
    if (annotations.length) await visit(slideIndex, annotations);
    onProgress?.(slideIndex + 1, slideCount);
  }
}
