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

function renderIsHeld(): boolean {
  return document.hidden || isAppScrollRenderHeld()
    || isAppPinchZoomActive() || isAppInteractionRenderHeld();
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
