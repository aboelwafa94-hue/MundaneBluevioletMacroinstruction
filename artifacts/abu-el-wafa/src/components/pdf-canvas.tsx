import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from '@/lib/pdf';

const MAX_DPR = 2;
const MAX_PIXELS = 6_000_000; // bounded backing store per page; several pages may be live
const MAX_CONCURRENT = 2; // Core i5 3rd gen: two renders at a time keeps scrolling responsive

/* Tiny render semaphore shared by every visible page. */
let active = 0;
const queue: Array<() => void> = [];
function acquire(): Promise<() => void> {
  return new Promise((resolve) => {
    const go = () => {
      active++;
      let done = false;
      resolve(() => {
        if (done) return;
        done = true;
        active--;
        queue.shift()?.();
      });
    };
    if (active < MAX_CONCURRENT) go(); else queue.push(go);
  });
}

/**
 * Renders one page at a bounded resolution. Re-renders are debounced, renders
 * are queued globally, stale tasks are cancelled and page resources released.
 */
export function PdfCanvas({ pdf, pageNumber, scale, priority = true, maxDpr = MAX_DPR, onError, onSize }: {
  pdf: PDFDocumentProxy; pageNumber: number; scale: number; priority?: boolean; maxDpr?: number;
  onError: (msg: string) => void; onSize?: (page: number, w: number, h: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lastPage = useRef<number | null>(null);
  const [busy, setBusy] = useState(true);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onSizeRef = useRef(onSize);
  onSizeRef.current = onSize;

  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    if (lastPage.current !== pageNumber) {
      const c = ref.current;
      if (c) { c.width = 0; c.height = 0; }
      lastPage.current = pageNumber;
      setBusy(true);
    }
    const timer = window.setTimeout(async () => {
      const release = await acquire();
      if (cancelled) { release(); return; }
      let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
      const off = document.createElement('canvas');
      try {
        page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        onSizeRef.current?.(pageNumber, base.width, base.height);
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.max(0.75, maxDpr));
        let rs = scale * dpr;
        const px = base.width * base.height * rs * rs;
        if (px > MAX_PIXELS) rs *= Math.sqrt(MAX_PIXELS / px);
        const vp = page.getViewport({ scale: rs });
        off.width = Math.floor(vp.width);
        off.height = Math.floor(vp.height);
        task = page.render({ canvas: off, viewport: vp });
        await task.promise;
        if (cancelled) return;
        const c = ref.current;
        if (c) {
          c.width = off.width;
          c.height = off.height;
          c.getContext('2d')?.drawImage(off, 0, 0);
        }
        setBusy(false);
      } catch (e) {
        const name = (e as { name?: string })?.name;
        if (!cancelled && name !== 'RenderingCancelledException') onErrorRef.current((e as Error)?.message || 'تعذر عرض الصفحة');
      } finally {
        off.width = 0;
        off.height = 0;
        page?.cleanup();
        release();
      }
    }, priority ? 0 : 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      task?.cancel();
    };
  }, [pdf, pageNumber, scale, priority, maxDpr]);

  // Free the bitmap promptly when the slot unmounts.
  useEffect(() => () => {
    const c = ref.current;
    if (c) { c.width = 0; c.height = 0; }
  }, []);

  return (
    <>
      {busy && <div className="absolute inset-0 shimmer bg-[hsl(40_20%_93%)]" aria-hidden />}
      <canvas ref={ref} data-testid={`canvas-pdf-page-${pageNumber}`} className="absolute inset-0 w-full h-full" />
    </>
  );
}
