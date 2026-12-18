import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PDFDocument } from 'pdf-lib';
import { StaticAnnotations } from '@/components/annotation-layer';
import type { AnnObj } from '@/lib/annotations';
import { resolveLocalImageAssets } from '@/lib/local-image-assets';
import type { PDFDocumentProxy } from '@/lib/pdf';
import { miniWhiteboardPageFlow, type MiniWhiteboardExtension } from '@/lib/mini-whiteboard';
import { miniWhiteboardRasterPlan } from '@/lib/mini-whiteboard-raster';
import { miniWhiteboardImageBounds } from '@/lib/mini-whiteboard-render';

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

async function imageFromBytes(bytes: Uint8Array): Promise<ImageBitmap | HTMLImageElement> {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: 'image/jpeg' });
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob); } catch { /* Use the image fallback for older WebViews. */ }
  }
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('تعذر تجهيز الصفحة المصدرة'));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function drawMiniWhiteboardBackground(
  context: CanvasRenderingContext2D,
  extension: MiniWhiteboardExtension,
  width: number,
  height: number,
  scaleX: number,
  scaleY: number,
) {
  context.save();
  context.fillStyle = extension.backgroundColor;
  context.fillRect(0, 0, width, height);
  if (extension.backgroundImageDataUrl) {
    const image = new Image();
    image.src = extension.backgroundImageDataUrl;
    if (typeof image.decode === 'function') await image.decode();
    else await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('تعذر قراءة خلفية السبورة المصغرة'));
    });
    const bounds = miniWhiteboardImageBounds({
      fit: extension.backgroundImageFit,
      sourceWidth: image.width,
      sourceHeight: image.height,
      width,
      height,
      scaleX,
      scaleY,
    });
    context.drawImage(image, bounds.x, bounds.y, bounds.width, bounds.height);
  }
  context.strokeStyle = extension.lineColor;
  context.fillStyle = extension.lineColor;
  context.globalAlpha = Math.max(0, Math.min(100, extension.lineOpacity)) / 100;
  const stepX = Math.max(1, extension.lineSpacing * scaleX);
  const stepY = Math.max(1, extension.lineSpacing * scaleY);
  if (extension.template === 'ruled') {
    context.lineWidth = Math.max(0.6, scaleY);
    for (let y = stepY; y < height; y += stepY) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
  } else if (extension.template === 'grid') {
    context.lineWidth = Math.max(0.5, Math.min(scaleX, scaleY) * 0.65);
    for (let x = stepX; x < width; x += stepX) {
      context.beginPath(); context.moveTo(x, 0); context.lineTo(x, height); context.stroke();
    }
    for (let y = stepY; y < height; y += stepY) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
    }
  } else if (extension.template === 'dot-grid') {
    const radius = Math.max(0.6, Math.min(scaleX, scaleY) * 0.7);
    for (let y = stepY / 2; y < height; y += stepY) {
      for (let x = stepX / 2; x < width; x += stepX) {
        context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill();
      }
    }
  }
  if (extension.watermarkText) {
    context.globalAlpha = 0.18;
    context.fillStyle = '#243044';
    context.font = `600 ${Math.max(10, Math.min(32, 18 * scaleY))}px sans-serif`;
    context.textAlign = 'right';
    context.textBaseline = 'bottom';
    context.fillText(extension.watermarkText, width - 12 * scaleX, height - 8 * scaleY, Math.max(1, width - 24 * scaleX));
  }
  context.restore();
}

/** Adds locally stored spaces to a flattened copy; the source document is never edited. */
export async function renderMiniWhiteboardPdfPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  objects: AnnObj[],
  extensions: MiniWhiteboardExtension[],
  readExtensionInk: (extensionId: string) => Promise<AnnObj[]>,
  highlightBehindInk = false,
): Promise<RasterPdfPage> {
  const base = await renderAnnotatedPdfPage(pdf, pageNumber, objects, 2400, highlightBehindInk);
  const pageExtensions = extensions.filter((extension) => extension.page === pageNumber);
  if (!pageExtensions.length) return base;
  const flow = miniWhiteboardPageFlow(base.height, pageExtensions.map((extension) => ({
    ...extension,
    collapsed: false,
  })));
  const decoded = await imageFromBytes(base.image);
  const scaleX = decoded.width / base.width;
  const scaleY = decoded.height / base.height;
  const plan = miniWhiteboardRasterPlan(flow, decoded.height, base.height);
  const canvas = document.createElement('canvas');
  canvas.width = decoded.width;
  canvas.height = plan.outputHeight;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('تعذر إنشاء صفحة التصدير الموسعة');
  try {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (const slice of plan.slices) {
      context.drawImage(decoded, 0, slice.sourceTop, decoded.width, slice.sourceHeight, 0, slice.displayTop, decoded.width, slice.pixelHeight);
    }
    for (const extension of flow.extensions) {
      const top = Math.round(extension.displayTop * scaleY);
      const height = Math.max(1, Math.ceil(extension.displayHeight * scaleY));
      context.save();
      context.translate(0, top);
      await drawMiniWhiteboardBackground(context, extension, canvas.width, height, scaleX, scaleY);
      const ink = await readExtensionInk(extension.id);
      if (ink.length) {
        const markup = await annotationSvg(ink, base.width, extension.height, highlightBehindInk);
        const overlay = await svgImage(markup);
        context.drawImage(overlay, 0, 0, canvas.width, height);
        if ('close' in overlay && typeof overlay.close === 'function') overlay.close();
      }
      context.restore();
    }
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error('تعذر حفظ صفحة السبورة المصغرة')), 'image/jpeg', 0.94);
    });
    return {
      width: base.width,
      height: flow.height,
      image: new Uint8Array(await blob.arrayBuffer()),
      format: 'jpg',
    };
  } finally {
    if ('close' in decoded && typeof decoded.close === 'function') decoded.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function exportMiniWhiteboardPdf(
  pdf: PDFDocumentProxy,
  extensions: MiniWhiteboardExtension[],
  readAnnotations: (page: number) => Promise<AnnObj[]>,
  readExtensionInk: (extensionId: string) => Promise<AnnObj[]>,
  onProgress?: (done: number, total: number) => void,
  highlightBehindInk = false,
) {
  const pages: RasterPdfPage[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    pages.push(await renderMiniWhiteboardPdfPage(
      pdf,
      pageNumber,
      await readAnnotations(pageNumber),
      extensions,
      readExtensionInk,
      highlightBehindInk,
    ));
    onProgress?.(pageNumber, pdf.numPages);
  }
  return assembleAnnotatedPdf(pages);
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
