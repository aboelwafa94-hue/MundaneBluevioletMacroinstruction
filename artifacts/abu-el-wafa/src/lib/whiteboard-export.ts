import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticAnnotations } from '@/components/annotation-layer';
import type { AnnObj } from '@/lib/annotations';
import { makeImagePdf, makeZip } from './whiteboard-export-core.mjs';
import {
  whiteboardPageSize,
  type WhiteboardOrientation,
} from './whiteboard-state';

export interface WhiteboardExportAppearance {
  orientation: WhiteboardOrientation;
  background: string;
  ruled: boolean;
  lineSpacing: number;
  lineColor: string;
}

export interface WhiteboardExportPage {
  boardPage: number;
  sourceWidth: number;
  sourceHeight: number;
  objects: AnnObj[];
}

export interface WhiteboardExportResult {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}

type ImageFormat = 'png' | 'jpg';
type OutputFormat = 'pdf' | ImageFormat;

function svgForAnnotations(objects: AnnObj[], width: number, height: number, highlightBehindInk = false) {
  const markup = renderToStaticMarkup(createElement(StaticAnnotations, { objects, w: width, h: height, highlightBehindInk }));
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

async function renderPage(
  page: WhiteboardExportPage,
  appearance: WhiteboardExportAppearance,
  format: 'image/png' | 'image/jpeg',
  highlightBehindInk: boolean,
): Promise<{ blob: Blob; width: number; height: number }> {
  const size = whiteboardPageSize(appearance.orientation, {
    width: page.sourceWidth,
    height: page.sourceHeight,
  });
  const scale = 2;
  const width = size.width * scale;
  const height = size.height * scale;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('تعذر إنشاء سطح تصدير السبورة');
  context.fillStyle = appearance.background;
  context.fillRect(0, 0, width, height);

  if (appearance.ruled) {
    context.save();
    context.strokeStyle = appearance.lineColor;
    context.globalAlpha = 0.66;
    context.lineWidth = Math.max(1, scale * 0.55);
    const spacing = Math.max(12, Math.min(72, appearance.lineSpacing)) * scale;
    for (let y = spacing; y < height; y += spacing) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
    context.restore();
  }

  const svg = await bitmapFromSvg(svgForAnnotations(page.objects, page.sourceWidth, page.sourceHeight, highlightBehindInk));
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
      const pageSize = whiteboardPageSize(appearance.orientation, {
        width: page.sourceWidth,
        height: page.sourceHeight,
      });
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
