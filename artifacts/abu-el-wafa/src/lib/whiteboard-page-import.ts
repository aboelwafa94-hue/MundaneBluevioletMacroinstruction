import type { PDFDocumentProxy } from '@/lib/pdf';

export interface RasterizedPdfPage {
  blob: Blob;
  width: number;
  height: number;
  pixelWidth: number;
  pixelHeight: number;
}

/** Rasterizes one local PDF page at a bounded size without retaining its canvas. */
export async function rasterizePdfPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  maxPixels = 4_000_000,
): Promise<RasterizedPdfPage> {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) {
    throw new Error('رقم صفحة PDF خارج النطاق');
  }
  let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    page = await pdf.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const width = Math.max(1, base.width);
    const height = Math.max(1, base.height);
    const scale = Math.min(1.35, Math.sqrt(maxPixels / Math.max(1, width * height)));
    const viewport = page.getViewport({ scale });
    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas!.toBlob(
        (result) => result ? resolve(result) : reject(new Error('تعذر تجهيز صفحة PDF للاستيراد')),
        'image/jpeg',
        0.9,
      );
    });
    return {
      blob,
      width: Math.round(width * 100) / 100,
      height: Math.round(height * 100) / 100,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
    };
  } finally {
    page?.cleanup();
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}

