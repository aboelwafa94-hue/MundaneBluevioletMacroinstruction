import { renderAndroidIndexedPdfPreview } from '@/components/pdf-canvas';
import {
  isAppInteractionRenderHeld, isAppPinchZoomActive, isAppScrollRenderHeld,
} from './app-render-holds';
import { isAndroidTauriRuntime } from './pdf-runtime-diagnostics';
import { listPersistentPdfPreviewPages } from './pdf-preview-storage';
import { pdfPreviewPriorityOrder } from './pdf-preview-priority';
import type { PDFDocumentProxy } from './pdf';

const RETRY_DELAY_MS = 180;
const IDLE_POLL_MS = 120;
const IDLE_RETRY_MS = 80;
const IDLE_CALLBACK_TIMEOUT_MS = 2000;
const MIN_PREVIEW_IDLE_MS = 6;
const PREVIEW_WRITE_ATTEMPTS = 3;

type PreviewIdleDeadline = { timeRemaining: () => number; didTimeout: boolean };
type PreviewIdleWindow = Window & {
  requestIdleCallback?: (
    callback: (deadline: PreviewIdleDeadline) => void,
    options?: { timeout: number },
  ) => number;
  cancelIdleCallback?: (handle: number) => void;
};

function abortableDelay(signal: AbortSignal, delayMs: number): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = window.setTimeout(finish, delayMs);
    signal.addEventListener('abort', finish, { once: true });
  });
}

function waitForPreviewIdleSlot(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  const idleWindow = window as PreviewIdleWindow;
  if (!idleWindow.requestIdleCallback) return abortableDelay(signal, IDLE_RETRY_MS);

  return new Promise((resolve) => {
    let idleHandle: number | null = null;
    let retryTimer: number | null = null;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (idleHandle !== null) idleWindow.cancelIdleCallback?.(idleHandle);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const requestSlot = () => {
      if (signal.aborted) {
        finish();
        return;
      }
      idleHandle = idleWindow.requestIdleCallback!((deadline) => {
        idleHandle = null;
        if (signal.aborted) {
          finish();
          return;
        }
        if (deadline.timeRemaining() >= MIN_PREVIEW_IDLE_MS) {
          finish();
          return;
        }
        retryTimer = window.setTimeout(requestSlot, IDLE_RETRY_MS);
      }, { timeout: IDLE_CALLBACK_TIMEOUT_MS });
    };
    signal.addEventListener('abort', finish, { once: true });
    requestSlot();
  });
}

function renderIsHeld(): boolean {
  return document.hidden || isAppScrollRenderHeld()
    || isAppPinchZoomActive() || isAppInteractionRenderHeld();
}

export class PdfPreviewPreparationError extends Error {
  constructor(readonly pageNumber: number, readonly pageCount: number) {
    super(`Could not save the low-resolution preview for PDF page ${pageNumber} of ${pageCount}.`);
    this.name = 'PdfPreviewPreparationError';
  }
}

export async function prepareAndroidPdfPreviews(input: {
  pdf: PDFDocumentProxy;
  docId: string;
  startPage: number;
  getRotation: (pageNumber: number) => number;
  signal: AbortSignal;
  onProgress: (completed: number, total: number) => void;
}): Promise<void> {
  if (!isAndroidTauriRuntime() || input.pdf.numPages < 1) return;
  const total = input.pdf.numPages;
  const ready = await listPersistentPdfPreviewPages(input.docId, total, input.getRotation);
  input.onProgress(ready.size, total);

  const priority = pdfPreviewPriorityOrder(input.startPage, 1, total);
  const order = [...priority];
  for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
    if (!order.includes(pageNumber)) order.push(pageNumber);
  }

  for (const pageNumber of order) {
    if (input.signal.aborted) throw new DOMException('Preview preparation was cancelled', 'AbortError');
    if (ready.has(pageNumber)) continue;

    let persisted = false;
    for (let attempt = 0; attempt < PREVIEW_WRITE_ATTEMPTS && !persisted; attempt++) {
      if (input.signal.aborted) throw new DOMException('Preview preparation was cancelled', 'AbortError');
      persisted = await renderAndroidIndexedPdfPreview({
        pdf: input.pdf,
        docId: input.docId,
        pageNumber,
        rotation: input.getRotation(pageNumber),
        signal: input.signal,
      });
      if (!persisted && attempt + 1 < PREVIEW_WRITE_ATTEMPTS) {
        await abortableDelay(input.signal, RETRY_DELAY_MS);
      }
    }
    if (!persisted) throw new PdfPreviewPreparationError(pageNumber, total);
    ready.add(pageNumber);
    input.onProgress(ready.size, total);
  }

  const persistedPages = await listPersistentPdfPreviewPages(input.docId, total, input.getRotation);
  if (persistedPages.size !== total) {
    const missingPage = Array.from({ length: total }, (_, index) => index + 1)
      .find((pageNumber) => !persistedPages.has(pageNumber));
    if (missingPage !== undefined) throw new PdfPreviewPreparationError(missingPage, total);
  }
}

export function startAndroidPdfPreviewIndexing(input: {
  pdf: PDFDocumentProxy;
  docId: string;
  getCurrentPage: () => number;
  getScrollDirection: () => -1 | 1;
  getRotation: (pageNumber: number) => number;
}): () => void {
  if (!isAndroidTauriRuntime() || input.pdf.numPages < 1) return () => undefined;
  const controller = new AbortController();
  const ready = new Set<number>();
  let sequentialCursor = 1;

  const run = async () => {
    const stored = await listPersistentPdfPreviewPages(
      input.docId,
      input.pdf.numPages,
      input.getRotation,
    );
    stored.forEach((pageNumber) => ready.add(pageNumber));

    while (!controller.signal.aborted) {
      if (renderIsHeld()) {
        await abortableDelay(controller.signal, IDLE_POLL_MS);
        continue;
      }

      // Gesture silence alone is not enough: wait for an actual browser idle
      // slice so bulk preview generation cannot contend with settled rasters.
      await waitForPreviewIdleSlot(controller.signal);
      if (controller.signal.aborted || renderIsHeld()) continue;

      const priorityPages = pdfPreviewPriorityOrder(
        input.getCurrentPage(),
        input.getScrollDirection(),
        input.pdf.numPages,
      );
      let nextPage = priorityPages.find((pageNumber) => !ready.has(pageNumber));

      if (nextPage === undefined) {
        for (let offset = 0; offset < input.pdf.numPages; offset++) {
          const candidate = ((sequentialCursor - 1 + offset) % input.pdf.numPages) + 1;
          if (!ready.has(candidate)) {
            nextPage = candidate;
            sequentialCursor = candidate % input.pdf.numPages + 1;
            break;
          }
        }
      }

      if (nextPage === undefined) return;
      const rendered = await renderAndroidIndexedPdfPreview({
        pdf: input.pdf,
        docId: input.docId,
        pageNumber: nextPage,
        rotation: input.getRotation(nextPage),
        signal: controller.signal,
      });
      if (rendered) ready.add(nextPage);
      else await abortableDelay(controller.signal, RETRY_DELAY_MS);
    }
  };

  void run().catch((error: unknown) => {
    if (!controller.signal.aborted) console.warn('Android PDF preview indexing stopped.', error);
  });
  return () => controller.abort();
}
