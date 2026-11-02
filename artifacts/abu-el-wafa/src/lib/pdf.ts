/**
 * PDF.js wrapper. Worker, CMaps, standard fonts and wasm decoders are all
 * served from this app's own bundle (public/pdfjs + Vite ?url import).
 */
import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import './uint8array-to-hex.js';
import workerUrl from './pdf-worker-entry.ts?worker&url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');

export type { PDFDocumentProxy };

export function openPdf(data: ArrayBuffer): PDFDocumentLoadingTask {
  return pdfjs.getDocument({
    data,
    disableAutoFetch: true,
    cMapUrl: `${base}pdfjs/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${base}pdfjs/standard_fonts/`,
    wasmUrl: `${base}pdfjs/wasm/`,
  });
}

export async function isPdfFile(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = String.fromCharCode(...head);
  return text.includes('%PDF-');
}

/** Opens a PDF, reads page count and renders a small first-page thumbnail, then releases everything. */
export async function inspectPdf(file: Blob): Promise<{ pageCount: number; thumbnail: string | null }> {
  const task = openPdf(await file.arrayBuffer());
  try {
    const pdf = await task.promise;
    let thumbnail: string | null = null;
    try {
      const page = await pdf.getPage(1);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = 360 / vp1.width;
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      await page.render({ canvas, viewport: vp }).promise;
      thumbnail = canvas.toDataURL('image/jpeg', 0.78);
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    } catch {
      thumbnail = null;
    }
    return { pageCount: pdf.numPages, thumbnail };
  } finally {
    await task.destroy();
  }
}

export function friendlyPdfError(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === 'PasswordException') return 'الملف محمي بكلمة مرور ولا يمكن فتحه حالياً';
  if (name === 'InvalidPDFException') return 'الملف تالف أو ليس PDF صالحاً';
  return (e as Error)?.message || 'تعذر قراءة ملف PDF';
}
