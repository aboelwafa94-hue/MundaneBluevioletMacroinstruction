export interface StaticPptxRenderer {
  slideCount: number;
  slideSize: { cx: number; cy: number };
  renderSlide: (slideIndex: number, canvas: HTMLCanvasElement | OffscreenCanvas, width?: number) => Promise<unknown>;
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
