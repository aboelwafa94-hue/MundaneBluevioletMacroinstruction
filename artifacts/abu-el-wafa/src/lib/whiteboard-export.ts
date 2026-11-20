import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticAnnotations } from '@/components/annotation-layer';
import type { AnnObj } from '@/lib/annotations';
import { getBlob } from '@/lib/db';
import { makeImagePdf, makeZip } from './whiteboard-export-core.mjs';
import {
  whiteboardTemplateDividers,
  whiteboardPageSize,
  type WhiteboardCustomDimensions,
  type WhiteboardOrientation,
  type WhiteboardPaperSize,
  type WhiteboardSplitAxis,
  type WhiteboardTemplate,
} from './whiteboard-state';

export interface WhiteboardExportAppearance {
  orientation: WhiteboardOrientation;
  paperSize: WhiteboardPaperSize;
  customDimensions?: WhiteboardCustomDimensions;
  template: WhiteboardTemplate;
  splitAxis?: WhiteboardSplitAxis;
  splitRatio?: number;
  background: string;
  lineSpacing: number;
  lineColor: string;
  lineOpacity?: number;
}

export interface WhiteboardExportPage {
  boardPage: number;
  sourceWidth: number;
  sourceHeight: number;
  objects: AnnObj[];
  appearance?: Partial<WhiteboardExportAppearance>;
}

export interface WhiteboardExportResult {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}

type ImageFormat = 'png' | 'jpg';
type OutputFormat = 'pdf' | ImageFormat;

function blobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('تعذر تجهيز الصورة للتصدير'));
    reader.readAsDataURL(blob);
  });
}

async function resolveImageAssets(objects: AnnObj[]) {
  return Promise.all(objects.map(async (object) => {
    if (object.type !== 'image' || !object.assetId || object.src) return object;
    const blob = await getBlob(object.assetId);
    if (!blob) throw new Error('إحدى صور السبورة غير موجودة في التخزين المحلي');
    return { ...object, src: await blobAsDataUrl(blob), assetId: undefined };
  }));
}

async function svgForAnnotations(objects: AnnObj[], width: number, height: number, highlightBehindInk = false) {
  const exportObjects = await resolveImageAssets(objects);
  const markup = renderToStaticMarkup(createElement(StaticAnnotations, { objects: exportObjects, w: width, h: height, highlightBehindInk }));
  return markup.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `);
}

async function bitmapFromSvg(svg: string): Promise<ImageBitmap | HTMLImageElement> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  if ('fonts' in document && document.fonts?.ready) await document.fonts.ready;
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob); } catch { /* use the compatible image decoder below */ }
  }
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('تعذر تجهيز التعليقات للتصدير'));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function bitmapFromBlob(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob); } catch { /* Use the WebView-compatible image decoder below. */ }
  }
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('تعذر فتح الصورة الأصلية للتصدير'));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Exports an image-note/diagram and its visible annotations as a separate PNG copy. */
export async function createAnnotatedImageCopy(
  source: Blob | null,
  objects: AnnObj[],
  width: number,
  height: number,
): Promise<Blob> {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width > 12000 || height > 12000) {
    throw new Error('أبعاد الصورة غير صالحة للتصدير.');
  }
  const scale = Math.min(1, 8192 / width, 8192 / height, Math.sqrt(32_000_000 / (width * height)));
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('تعذر إنشاء صورة التصدير.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, outWidth, outHeight);
  if (source) {
    const image = await bitmapFromBlob(source);
    try { context.drawImage(image, 0, 0, outWidth, outHeight); }
    finally { if ('close' in image && typeof image.close === 'function') image.close(); }
  }
  const overlay = await bitmapFromSvg(await svgForAnnotations(objects, width, height));
  try { context.drawImage(overlay, 0, 0, outWidth, outHeight); }
  finally { if ('close' in overlay && typeof overlay.close === 'function') overlay.close(); }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error('تعذر إنشاء ملف PNG المشروح')), 'image/png');
  });
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

async function renderPage(
  page: WhiteboardExportPage,
  appearance: WhiteboardExportAppearance,
  format: 'image/png' | 'image/jpeg',
  highlightBehindInk: boolean,
): Promise<{ blob: Blob; width: number; height: number }> {
  const pageAppearance = { ...appearance, ...page.appearance };
  const size = whiteboardPageSize(pageAppearance.orientation, {
    width: page.sourceWidth,
    height: page.sourceHeight,
  }, pageAppearance.paperSize, pageAppearance.customDimensions);
  const scale = Math.min(
    2,
    8192 / size.width,
    8192 / size.height,
    Math.sqrt(32_000_000 / (size.width * size.height)),
  );
  const width = size.width * scale;
  const height = size.height * scale;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('تعذر إنشاء سطح تصدير السبورة');
  context.fillStyle = pageAppearance.background;
  context.fillRect(0, 0, width, height);

  if (pageAppearance.template !== 'blank') {
    context.save();
    context.strokeStyle = pageAppearance.lineColor;
    context.globalAlpha = Math.max(0, Math.min(1, (pageAppearance.lineOpacity ?? (pageAppearance.template === 'grid' ? 56 : 70)) / 100));
    context.lineWidth = Math.max(1, scale * 0.55);
    const spacing = Math.max(12, Math.min(72, pageAppearance.lineSpacing)) * scale;
    if (pageAppearance.template === 'ruled' || pageAppearance.template === 'grid') {
      for (let y = spacing; y < height; y += spacing) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(width, y);
        context.stroke();
      }
    }
    if (pageAppearance.template === 'grid') {
      for (let x = spacing; x < width; x += spacing) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, height);
        context.stroke();
      }
    } else {
      for (const divider of whiteboardTemplateDividers(
        pageAppearance.template,
        pageAppearance.splitAxis,
        pageAppearance.splitRatio,
      )) {
        context.beginPath();
        if (divider.axis === 'vertical') {
          const x = width * divider.position;
          context.moveTo(x, 0);
          context.lineTo(x, height);
        } else {
          const y = height * divider.position;
          context.moveTo(0, y);
          context.lineTo(width, y);
        }
        context.stroke();
      }
    }
    context.restore();
  }

  const svg = await bitmapFromSvg(await svgForAnnotations(page.objects, page.sourceWidth, page.sourceHeight, highlightBehindInk));
  try {
    context.drawImage(svg, 0, 0, width, height);
  } finally {
    if ('close' in svg && typeof svg.close === 'function') svg.close();
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => value ? resolve(value) : reject(new Error('تعذر حفظ صورة السبورة')),
      format,
      format === 'image/jpeg' ? 0.94 : undefined,
    );
  });
  canvas.width = 0;
  canvas.height = 0;
  return { blob, width, height };
}

function safeBaseName(value: string) {
  return value.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim().slice(0, 90) || 'whiteboard';
}

export async function createWhiteboardExport(
  pages: WhiteboardExportPage[],
  appearance: WhiteboardExportAppearance,
  format: OutputFormat,
  title: string,
  highlightBehindInk = false,
): Promise<WhiteboardExportResult> {
  if (!pages.length) throw new Error('اختر صفحة واحدة على الأقل');
  const baseName = safeBaseName(title);
  if (format === 'pdf') {
    const rendered = [];
    for (const page of pages) {
      const image = await renderPage(page, appearance, 'image/jpeg', highlightBehindInk);
      const pageAppearance = { ...appearance, ...page.appearance };
      const pageSize = whiteboardPageSize(pageAppearance.orientation, {
        width: page.sourceWidth,
        height: page.sourceHeight,
      }, pageAppearance.paperSize, pageAppearance.customDimensions);
      rendered.push({
        jpeg: new Uint8Array(await image.blob.arrayBuffer()),
        pixelWidth: image.width,
        pixelHeight: image.height,
        pageWidth: pageSize.width,
        pageHeight: pageSize.height,
      });
    }
    return {
      bytes: makeImagePdf(rendered),
      filename: `${baseName}-whiteboard.pdf`,
      mimeType: 'application/pdf',
    };
  }

  const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
  const extension = format;
  const entries: Array<{ name: string; data: Uint8Array }> = [];
  for (const page of pages) {
    const image = await renderPage(page, appearance, mimeType, highlightBehindInk);
    entries.push({
      name: `${baseName}-board-page-${String(page.boardPage).padStart(3, '0')}.${extension}`,
      data: new Uint8Array(await image.blob.arrayBuffer()),
    });
  }
  if (entries.length === 1) {
    return { bytes: entries[0].data, filename: entries[0].name, mimeType };
  }
  return {
    bytes: makeZip(entries),
    filename: `${baseName}-whiteboard-images.zip`,
    mimeType: 'application/zip',
  };
}
