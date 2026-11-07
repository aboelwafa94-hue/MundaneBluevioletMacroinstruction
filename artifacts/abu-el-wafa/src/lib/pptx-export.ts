import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticAnnotations } from '@/components/annotation-layer';
import type { PptxRenderer } from 'pptx-browser';
import type { AnnObj } from '@/lib/annotations';
import { pptxPageDimensions } from './pptx-file-policy.mjs';
import { createAnnotatedPptxRenderer, visitPptxSlideAnnotations } from './pptx-rendering';

type AnnotationReader = (page: number) => Promise<AnnObj[]>;

function svgForAnnotations(objects: AnnObj[], width: number, height: number, highlightBehindInk = false) {
  const markup = renderToStaticMarkup(createElement(StaticAnnotations, { objects, w: width, h: height, highlightBehindInk }));
  return markup.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `);
}

async function bitmapFromSvg(svg: string): Promise<ImageBitmap | HTMLImageElement> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch {
      // Some WebView/Chromium builds expose createImageBitmap but cannot decode SVG blobs.
      // Fall through to the broadly supported HTMLImageElement decoder.
    }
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

async function drawAnnotations(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  objects: AnnObj[],
  logicalWidth: number,
  logicalHeight: number,
  highlightBehindInk = false,
) {
  if (!objects.length) return;
  const bitmap = await bitmapFromSvg(svgForAnnotations(objects, logicalWidth, logicalHeight, highlightBehindInk));
  const context = canvas.getContext('2d');
  if (!context) {
    if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();
    throw new Error('تعذر تجهيز سطح التصدير');
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();
}

async function annotationPng(objects: AnnObj[], width: number, height: number, highlightBehindInk = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('تعذر إنشاء صورة التعليقات');
  await drawAnnotations(canvas, objects, width, height, highlightBehindInk);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error('تعذر حفظ صورة التعليقات')), 'image/png');
  });
  canvas.width = 0;
  canvas.height = 0;
  return new Uint8Array(await blob.arrayBuffer());
}

export async function exportPresentationPdf(
  renderer: PptxRenderer,
  readAnnotations: AnnotationReader,
  onProgress?: (done: number, total: number) => void,
  highlightBehindInk = false,
) {
  const { exportToPdf } = await import('pptx-browser');
  const logical = pptxPageDimensions(renderer.slideSize.cx, renderer.slideSize.cy);
  const withAnnotations = createAnnotatedPptxRenderer(
    renderer,
    readAnnotations,
    (canvas, annotations, width, height) => drawAnnotations(canvas, annotations as AnnObj[], width, height, highlightBehindInk),
    logical.width,
    logical.height,
  );
  return exportToPdf(withAnnotations, { width: 1600, quality: 0.88, onProgress });
}

export async function exportPresentationPptx(
  renderer: PptxRenderer,
  readAnnotations: AnnotationReader,
  onProgress?: (done: number, total: number) => void,
  highlightBehindInk = false,
) {
  const writer = renderer.edit();
  const logical = pptxPageDimensions(renderer.slideSize.cx, renderer.slideSize.cy);
  await visitPptxSlideAnnotations(renderer.slideCount, readAnnotations, async (slide, annotations) => {
    const overlay = await annotationPng(annotations as AnnObj[], logical.width, logical.height, highlightBehindInk);
    await writer.addImage(slide, overlay, 'image/png', {
        x: 0,
        y: 0,
        w: renderer.slideSize.cx,
        h: renderer.slideSize.cy,
      });
  }, onProgress);
  return writer.save();
}

