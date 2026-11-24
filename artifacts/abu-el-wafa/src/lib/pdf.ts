/**
 * PDF.js wrapper. Worker, CMaps, standard fonts and wasm decoders are all
 * served from this app's own bundle (public/pdfjs + Vite ?url import).
 */
import { installUint8ArrayToHex, nativeUint8ArrayToHexAvailable, uint8ArrayToHexWorks } from './uint8array-to-hex.js';
import { installMapGetOrInsertComputed, mapGetOrInsertComputedWorks, nativeMapGetOrInsertComputedAvailable } from './map-get-or-insert-computed.js';
import { installPromiseWithResolvers } from './promise-with-resolvers.js';
import { isAndroidTauriRuntime } from './pdf-runtime-diagnostics.js';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from './pdf-worker-entry.ts?worker&url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');

export type { PDFDocumentProxy };

export function getPdfRuntimeInfo() {
  const userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const desktop = typeof window !== 'undefined'
    && '__TAURI_INTERNALS__' in (window as Window & { __TAURI_INTERNALS__?: unknown });
  const edgeVersion = /Edg\/([\d.]+)/.exec(userAgent)?.[1] ?? null;
  const chromeVersion = /Chrome\/([\d.]+)/.exec(userAgent)?.[1] ?? null;
  const firefoxVersion = /Firefox\/([\d.]+)/.exec(userAgent)?.[1] ?? null;
  const windowsVersion = /Windows NT ([\d.]+)/.exec(userAgent)?.[1];
  const androidVersion = /Android\s([\d.]+)/i.exec(userAgent)?.[1] ?? null;
  const androidTauri = isAndroidTauriRuntime({ tauri: desktop, userAgent });
  const os = androidVersion ? `Android ${androidVersion}`
    : windowsVersion ? `Windows NT ${windowsVersion}`
    : /Mac OS X/.test(userAgent) ? 'macOS'
      : /Linux/.test(userAgent) ? 'Linux' : 'Unknown';

  return {
    appRuntime: androidTauri ? 'tauri-android' as const : desktop ? 'tauri-desktop' as const : 'web-preview' as const,
    appVersion: desktop ? '1.0.0' : '0.0.0',
    os,
    engine: edgeVersion ? (desktop ? 'WebView2 / Edge' : 'Edge')
      : chromeVersion ? 'Chromium'
        : firefoxVersion ? 'Firefox' : 'Unknown',
    engineVersion: edgeVersion ?? chromeVersion ?? firefoxVersion,
    pdfjsVersion: pdfjs.version,
    nativeUint8ArrayToHex: nativeUint8ArrayToHexAvailable,
    effectiveUint8ArrayToHex: typeof (Uint8Array.prototype as unknown as { toHex?: unknown }).toHex === 'function',
    uint8ArrayToHexWorks: uint8ArrayToHexWorks(),
    nativeMapGetOrInsertComputed: nativeMapGetOrInsertComputedAvailable,
    effectiveMapGetOrInsertComputed: typeof (Map.prototype as unknown as { getOrInsertComputed?: unknown }).getOrInsertComputed === 'function',
    mapGetOrInsertComputedWorks: mapGetOrInsertComputedWorks(),
  };
}

export function openPdf(data: ArrayBuffer): PDFDocumentLoadingTask {
  if (!installPromiseWithResolvers()) {
    throw new Error('PDF_PROMISE_WITH_RESOLVERS_COMPATIBILITY_UNAVAILABLE');
  }
  if (!installMapGetOrInsertComputed()) {
    throw new Error('PDF_MAP_GET_OR_INSERT_COMPUTED_COMPATIBILITY_UNAVAILABLE');
  }
  if (!installUint8ArrayToHex()) {
    throw new Error('PDF_TOHEX_COMPATIBILITY_UNAVAILABLE');
  }
  return pdfjs.getDocument({
    data,
    disableAutoFetch: true,
    ...(isAndroidTauriRuntime() ? { canvasMaxAreaInBytes: 16_000_000 } : {}),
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

/** Renders only page one into a small preview without taking ownership of the PDF document. */
export async function renderPdfFirstPageThumbnail(pdf: PDFDocumentProxy): Promise<string | null> {
  let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    page = await pdf.getPage(1);
    const viewportAtScaleOne = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 360 / viewportAtScaleOne.width });
    canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return null;
  } finally {
    page?.cleanup();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

/** Opens a PDF, reads page count and renders a small first-page thumbnail, then releases everything. */
export async function inspectPdf(file: Blob): Promise<{ pageCount: number; thumbnail: string | null }> {
  const task = openPdf(await file.arrayBuffer());
  try {
    const pdf = await task.promise;
    const thumbnail = await renderPdfFirstPageThumbnail(pdf);
    return { pageCount: pdf.numPages, thumbnail };
  } finally {
    await task.destroy();
  }
}

export function friendlyPdfError(e: unknown): string {
  const message = (e as { message?: unknown })?.message;
  if (typeof message === 'string' && /Promise\.withResolvers\s+is not a function|PDF_PROMISE_WITH_RESOLVERS_COMPATIBILITY_UNAVAILABLE/i.test(message)) {
    return 'محرك WebView لا يوفّر توافق Promise المطلوب لقراءة PDF.js. أُضيف توافق محلي؛ إذا استمر الخطأ أرسل تقرير تشخيص PDF من الإعدادات.';
  }
  if (typeof message === 'string' && /getOrInsertComputed\s+is not a function|PDF_MAP_GET_OR_INSERT_COMPUTED_COMPATIBILITY_UNAVAILABLE/i.test(message)) {
    return 'تعذر توافق عرض PDF.js مع محرك WebView2 على هذا الجهاز. حدّث Microsoft Edge WebView2 Runtime ثم أعد فتح التطبيق؛ لم تتغير ملفاتك أو إعداداتك.';
  }
  const name = (e as { name?: string })?.name;
  if (name === 'PasswordException') return 'الملف محمي بكلمة مرور ولا يمكن فتحه حالياً';
  if (name === 'InvalidPDFException') return 'الملف تالف أو ليس PDF صالحاً';
  return (e as Error)?.message || 'تعذر قراءة ملف PDF';
}
