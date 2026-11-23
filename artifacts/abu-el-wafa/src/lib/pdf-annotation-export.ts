import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PDFDocument } from 'pdf-lib';
import { StaticAnnotations } from '@/components/annotation-layer';
import type { AnnObj } from '@/lib/annotations';
import { resolveLocalImageAssets } from '@/lib/local-image-assets';
import type { PDFDocumentProxy } from '@/lib/pdf';

export interface RasterPdfPage {
  width: number;
  height: number;
  image: Uint8Array;
  format: 'jpg' | 'png';
}

async function annotationSvg(objects: AnnObj[], width: number, height: number, highlightBehindInk = false) {
  const exportObjects = await resolveLocalImageAssets(objects, 'إحدى الصور المحلية غير موجودة في التخزين');
  const markup = renderToStaticMarkup(createElement(StaticAnnotations, { objects: exportObjects, w: width, h: height, highlightBehindInk }));
  return markup.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `);
}

async function svgImage(svg: string): Promise<ImageBitmap | HTMLImageElement> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch {
      // Some WebViews cannot decode SVG blobs through createImageBitmap.
    }
  }
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('تعذر تجهيز التعليقات لتصدير PDF'));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderAnnotatedPdfPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  objects: AnnObj[],
  maxRenderEdge = 2400,
  highlightBehindInk = false,
): Promise<RasterPdfPage> {
  const page = await pdf.getPage(pageNumber);
  const logicalViewport = page.getViewport({ scale: 1 });
  const renderScale = Math.min(2.5, maxRenderEdge / Math.max(logicalViewport.width, logicalViewport.height));
  const viewport = page.getViewport({ scale: renderScale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('تعذر إنشاء صورة تصدير الصفحة');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  try {
    await page.render({ canvas, viewport }).promise;
    if (objects.length) {
       const overlay = await svgImage(await annotationSvg(objects, logicalViewport.width, logicalViewport.height, highlightBehindInk));
      context.drawImage(overlay, 0, 0, canvas.width, canvas.height);
      if ('close' in overlay && typeof overlay.close === 'function') overlay.close();
    }
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error('تعذر حفظ صورة الصفحة')), 'image/jpeg', 0.94);
    });
    return {
      width: logicalViewport.width,
      height: logicalViewport.height,
      image: new Uint8Array(await blob.arrayBuffer()),
      format: 'jpg',
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Builds a standalone, offline PDF copy from rendered pages; the source PDF is never modified. */
export async function assembleAnnotatedPdf(pages: RasterPdfPage[]) {
  if (!pages.length) throw new Error('اختر صفحة واحدة على الأقل');
  const output = await PDFDocument.create();
  for (const page of pages) {
    if (!Number.isFinite(page.width) || !Number.isFinite(page.height) || page.width <= 0 || page.height <= 0) {
      throw new Error('أبعاد صفحة التصدير غير صالحة');
    }
    const image = page.format === 'png' ? await output.embedPng(page.image) : await output.embedJpg(page.image);
    const pdfPage = output.addPage([page.width, page.height]);
    pdfPage.drawImage(image, { x: 0, y: 0, width: page.width, height: page.height });
  }
  return output.save({ useObjectStreams: true });
}

export async function exportAnnotatedPdf(
  pdf: PDFDocumentProxy,
  pageNumbers: number[],
  readAnnotations: (page: number) => Promise<AnnObj[]>,
  onProgress?: (done: number, total: number) => void,
  highlightBehindInk = false,
) {
  const pages: RasterPdfPage[] = [];
  for (let index = 0; index < pageNumbers.length; index++) {
    const pageNumber = pageNumbers[index]!;
    const annotations = await readAnnotations(pageNumber);
    pages.push(await renderAnnotatedPdfPage(pdf, pageNumber, annotations, 2400, highlightBehindInk));
    onProgress?.(index + 1, pageNumbers.length);
  }
  return assembleAnnotatedPdf(pages);
}
