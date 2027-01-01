import { PDFDocument, rgb } from 'pdf-lib';
import {
  whiteboardTemplateDividers,
  type WhiteboardPageAppearance,
  type WhiteboardPageInfo,
} from './whiteboard-state';

export type AndroidNativeWhiteboardPage = WhiteboardPageInfo & {
  appearance: WhiteboardPageAppearance;
};

const MAX_NATIVE_WHITEBOARD_PAGES = 2_000;
const MAX_PAGE_SIDE = 20_000;

function color(value: string, fallback: string) {
  const normalized = /^#[\da-f]{6}$/i.test(value) ? value : fallback;
  return rgb(
    Number.parseInt(normalized.slice(1, 3), 16) / 255,
    Number.parseInt(normalized.slice(3, 5), 16) / 255,
    Number.parseInt(normalized.slice(5, 7), 16) / 255,
  );
}

function boardBackground(appearance: WhiteboardPageAppearance) {
  if (appearance.background === 'custom') return color(appearance.customColor, '#ffffff');
  return appearance.background === 'dark' ? color('#111827', '#111827') : color('#ffffff', '#ffffff');
}

/** Build a small local PDF surface so Android can use PdfRenderer for whiteboard pages too. */
export async function createAndroidNativeWhiteboardPdf(
  pages: AndroidNativeWhiteboardPage[],
): Promise<Blob> {
  if (!Array.isArray(pages) || pages.length < 1 || pages.length > MAX_NATIVE_WHITEBOARD_PAGES) {
    throw new Error('عدد صفحات السبورة غير صالح للعارض الأصلي.');
  }

  const document = await PDFDocument.create();
  for (const info of pages) {
    const width = info.width;
    const height = info.height;
    if (!Number.isFinite(width) || !Number.isFinite(height)
      || width < 1 || height < 1 || width > MAX_PAGE_SIDE || height > MAX_PAGE_SIDE) {
      throw new Error('أبعاد صفحة السبورة غير صالحة للعارض الأصلي.');
    }

    const page = document.addPage([width, height]);
    const appearance = info.appearance;
    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: boardBackground(appearance),
    });

    const template = appearance.template;
    if (template === 'blank') continue;
    const line = color(appearance.lineColor, '#a9c9c8');
    const opacity = Math.max(0, Math.min(1, (appearance.lineOpacity ?? 68) / 100));
    const spacing = Math.max(12, Math.min(72, appearance.lineSpacing));

    if (template === 'ruled' || template === 'grid') {
      for (let y = spacing; y < height; y += spacing) {
        page.drawLine({ start: { x: 0, y }, end: { x: width, y }, color: line, opacity, thickness: 0.65 });
      }
    }
    if (template === 'grid') {
      for (let x = spacing; x < width; x += spacing) {
        page.drawLine({ start: { x, y: 0 }, end: { x, y: height }, color: line, opacity, thickness: 0.65 });
      }
      continue;
    }

    for (const divider of whiteboardTemplateDividers(template, appearance.splitAxis, appearance.splitRatio)) {
      if (divider.axis === 'vertical') {
        const x = width * divider.position;
        page.drawLine({ start: { x, y: 0 }, end: { x, y: height }, color: line, opacity, thickness: 1 });
      } else {
        const y = height * divider.position;
        page.drawLine({ start: { x: 0, y }, end: { x: width, y }, color: line, opacity, thickness: 1 });
      }
    }
  }

  const saved = await document.save();
  const stableBuffer = new ArrayBuffer(saved.byteLength);
  new Uint8Array(stableBuffer).set(saved);
  return new Blob([stableBuffer], { type: 'application/pdf' });
}
