import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from '@/lib/pdf';

const MAX_DPR = 2;
const MAX_PIXELS = 8_000_000; // ~ 3264x2448; protects modest GPUs/RAM

/**
 * Renders only one page at a bounded resolution. Re-renders are debounced,
 * stale render tasks are cancelled, and the page proxy is cleaned up.
 */
export function PdfCanvas({ pdf, pageNumber, scale, onError }: { pdf: PDFDocumentProxy; pageNumber: number; scale: number; onError: (msg: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lastPage = useRef<number | null>(null);
  const [busy, setBusy] = useState(true);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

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
      let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
      const off = document.createElement('canvas');
      try {
        page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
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
      }
    }, 70);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      task?.cancel();
    };
  }, [pdf, pageNumber, scale]);

  return (
    <>
      {busy && <div className="absolute inset-0 shimmer bg-[hsl(40_20%_93%)]" aria-hidden />}
      <canvas ref={ref} data-testid="canvas-pdf-page" className="absolute inset-0 w-full h-full" />
    </>
  );
}
