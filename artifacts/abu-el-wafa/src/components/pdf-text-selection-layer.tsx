import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TextLayer } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { BookOpen, ExternalLink, LoaderCircle, X } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import {
  normalizePdfOcrRegion,
  recognizeNativeRenderedRegionLocally,
  recognizePdfRegionLocally,
  type PdfOcrProgress,
  type PdfOcrRegion,
} from '@/lib/pdf-page-ocr';

type PixelRect = { left: number; top: number; width: number; height: number };
type ReadySelection = PixelRect & { text: string; source: 'pdf-text' | 'ocr' };

interface PdfTextSelectionLayerProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  rotation: number;
  pageHeight: number;
  active: boolean;
  forceOcr: boolean;
  onUseDictionary: (text: string, source: 'pdf-text' | 'ocr') => void;
  onUseGoogle: (text: string, source: 'pdf-text' | 'ocr') => void;
  onStop: () => void;
  nativeSelectionRequest?: {
    id: number;
    pageNumber: number;
    points: number[];
    pageWidth: number;
    pageHeight: number;
    forceOcr: boolean;
    ocrImageDataUrl?: string;
  } | null;
  autoUseNativeSelection?: boolean;
  onNativeSelectionRequestHandled?: (requestId: number) => void;
  onNativeSelectionError?: (message: string) => void;
}

type NativeSelectionRequest = NonNullable<PdfTextSelectionLayerProps['nativeSelectionRequest']>;

const MIN_DRAG_PX = 8;
const ACTIONS_WIDTH = 244;
const ACTIONS_HEIGHT = 48;

function bounded(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function pointerRect(startX: number, startY: number, endX: number, endY: number): PixelRect {
  return {
    left: Math.min(startX, endX),
    top: Math.min(startY, endY),
    width: Math.abs(endX - startX),
    height: Math.abs(endY - startY),
  };
}

function textInsideRegion(layer: HTMLElement, clientRect: DOMRect): string {
  const spans = [...layer.querySelectorAll('span')];
  return spans
    .filter((span) => {
      const rect = span.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0
        && rect.right > clientRect.left && rect.left < clientRect.right
        && rect.bottom > clientRect.top && rect.top < clientRect.bottom;
    })
    .map((span) => span.textContent ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function PdfTextSelectionLayer({
  pdf,
  pageNumber,
  scale,
  rotation,
  pageHeight,
  active,
  forceOcr,
  onUseDictionary,
  onUseGoogle,
  onStop,
  nativeSelectionRequest = null,
  autoUseNativeSelection = false,
  onNativeSelectionRequestHandled,
  onNativeSelectionError,
}: PdfTextSelectionLayerProps) {
  const { t } = useSettings();
  const rootRef = useRef<HTMLDivElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number } | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);
  const handledNativeRequestRef = useRef(0);
  const [dragRect, setDragRect] = useState<PixelRect | null>(null);
  const [selection, setSelection] = useState<ReadySelection | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<PdfOcrProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [textLayerReady, setTextLayerReady] = useState(false);

  useEffect(() => {
    const container = textLayerRef.current;
    if (!active || !container) {
      setTextLayerReady(false);
      return;
    }
    if (forceOcr) {
      setTextLayerReady(true);
      return;
    }
    let cancelled = false;
    let layer: TextLayer | null = null;
    setTextLayerReady(false);
    container.replaceChildren();
    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        if (cancelled || !textLayerRef.current) return;
        layer = new TextLayer({
          textContentSource: content,
          container: textLayerRef.current,
          viewport: page.getViewport({ scale, rotation }),
        });
        await layer.render();
        if (!cancelled) setTextLayerReady(true);
      } catch {
        // The local OCR path handles scanned pages and PDFs without usable text.
        if (!cancelled) setTextLayerReady(true);
      }
    })();
    return () => {
      cancelled = true;
      layer?.cancel();
      container.replaceChildren();
    };
  }, [active, forceOcr, pageNumber, pdf, rotation, scale]);

  useEffect(() => {
    if (active) return;
    ocrAbortRef.current?.abort();
    ocrAbortRef.current = null;
    setDragRect(null);
    setSelection(null);
    setOcrRunning(false);
    setOcrProgress(null);
    setError(null);
  }, [active]);

  useEffect(() => () => {
    ocrAbortRef.current?.abort();
  }, []);

  const runRegionOcr = useCallback(async (
    rect: PixelRect,
    root: HTMLDivElement,
    nativeRequest?: NativeSelectionRequest,
    nativeImageDataUrl?: string,
  ) => {
    const bounds = root.getBoundingClientRect();
    const region: PdfOcrRegion | null = normalizePdfOcrRegion({
      x0: rect.left / Math.max(1, bounds.width),
      y0: rect.top / Math.max(1, bounds.height),
      x1: (rect.left + rect.width) / Math.max(1, bounds.width),
      y1: (rect.top + rect.height) / Math.max(1, bounds.height),
    });
    if (!region) {
      const message = t('المساحة صغيرة جدًا. اسحب حول الكلمة أو السطر مرة أخرى.', 'The area is too small. Drag around the word or line again.');
      setError(message);
      if (nativeRequest) onNativeSelectionError?.(message);
      return;
    }
    ocrAbortRef.current?.abort();
    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setOcrRunning(true);
    setOcrProgress({ status: 'rendering-region', progress: 0 });
    setError(null);
    try {
      let result;
      if (nativeRequest && autoUseNativeSelection) {
        if (!nativeImageDataUrl) {
          throw new Error(t('لم تصل صورة الصفحة من العارض الأصلي.', 'The native reader did not provide the page image.'));
        }
        result = await recognizeNativeRenderedRegionLocally(
          nativeImageDataUrl,
          controller.signal,
          setOcrProgress,
          {
            points: nativeRequest.points,
            pageWidth: nativeRequest.pageWidth,
            pageHeight: nativeRequest.pageHeight,
          },
        );
      } else {
        result = await recognizePdfRegionLocally(pdf, pageNumber, region, rotation, controller.signal, setOcrProgress);
      }
      if (controller.signal.aborted) return;
      const text = result.text.trim();
      if (!text) {
        const message = t('لم يعثر OCR على نص هنا. وسّع التحديد حول الكلمة أو السطر وحاول مجددًا.', 'OCR found no text in this area. Expand the selection around the word or line and retry.');
        setError(message);
        if (nativeRequest) onNativeSelectionError?.(message);
        return;
      }
      setSelection({ ...rect, text, source: 'ocr' });
      if (nativeRequest) onUseDictionary(text, 'ocr');
    } catch (cause) {
      if (controller.signal.aborted || (cause as { name?: string })?.name === 'AbortError') return;
      const message = cause instanceof Error
        ? cause.message
        : t('تعذر قراءة المنطقة المحددة محليًا.', 'Could not read the selected area locally.');
      setError(message);
      if (nativeRequest) onNativeSelectionError?.(message);
    } finally {
      if (ocrAbortRef.current === controller) {
        ocrAbortRef.current = null;
        setOcrRunning(false);
        setOcrProgress(null);
      }
    }
  }, [autoUseNativeSelection, onNativeSelectionError, onUseDictionary, pageNumber, pdf, rotation, t]);

  const processSelectionRegion = useCallback((
    rect: PixelRect,
    root: HTMLDivElement,
    nativeRequest?: NativeSelectionRequest,
    nativeImageDataUrl?: string,
  ) => {
    const bounds = root.getBoundingClientRect();
    setDragRect(null);
    setSelection(null);
    setError(null);
    const clientRect = new DOMRect(bounds.left + rect.left, bounds.top + rect.top, rect.width, rect.height);
    const shouldForceOcr = forceOcr || Boolean(nativeRequest?.forceOcr);
    const text = !shouldForceOcr && textLayerRef.current
      ? textInsideRegion(textLayerRef.current, clientRect)
      : '';
    if (text) {
      setSelection({ ...rect, text, source: 'pdf-text' });
      if (nativeRequest) onUseDictionary(text, 'pdf-text');
    } else {
      void runRegionOcr(rect, root, nativeRequest, nativeImageDataUrl);
    }
  }, [autoUseNativeSelection, forceOcr, onUseDictionary, runRegionOcr]);

  const finishSelection = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = null;
    const root = event.currentTarget;
    const bounds = root.getBoundingClientRect();
    const endX = event.clientX - bounds.left;
    const endY = event.clientY - bounds.top;
    const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= MIN_DRAG_PX;
    const raw = moved
      ? pointerRect(drag.startX, drag.startY, endX, endY)
      : pointerRect(endX - 64, endY - 28, endX + 64, endY + 28);
    const left = bounded(raw.left, 0, Math.max(0, bounds.width - 1));
    const top = bounded(raw.top, 0, Math.max(0, bounds.height - 1));
    const rect: PixelRect = {
      left,
      top,
      width: Math.max(2, Math.min(raw.width, bounds.width - left)),
      height: Math.max(2, Math.min(raw.height, bounds.height - top)),
    };
    processSelectionRegion(rect, root);
  }, [processSelectionRegion]);

  useEffect(() => {
    const request = nativeSelectionRequest;
    const root = rootRef.current;
    if (!active || !request || request.pageNumber !== pageNumber || !root
      || (!forceOcr && !request.forceOcr && !textLayerReady)
      || handledNativeRequestRef.current === request.id
    ) return;
    handledNativeRequestRef.current = request.id;
    const bounds = root.getBoundingClientRect();
    const xs = request.points.filter((_, index) => index % 2 === 0);
    const ys = request.points.filter((_, index) => index % 2 === 1);
    const left = bounded((Math.min(...xs) / request.pageWidth) * bounds.width, 0, Math.max(0, bounds.width - 1));
    const top = bounded((Math.min(...ys) / request.pageHeight) * bounds.height, 0, Math.max(0, bounds.height - 1));
    const right = bounded((Math.max(...xs) / request.pageWidth) * bounds.width, left + 2, bounds.width);
    const bottom = bounded((Math.max(...ys) / request.pageHeight) * bounds.height, top + 2, bounds.height);
    const rect = {
      left,
      top,
      width: Math.max(2, right - left),
      height: Math.max(2, bottom - top),
    };
    setDragRect(rect);
    processSelectionRegion(rect, root, request, request.ocrImageDataUrl);
    onNativeSelectionRequestHandled?.(request.id);
  }, [active, forceOcr, nativeSelectionRequest, onNativeSelectionRequestHandled, pageNumber, processSelectionRegion, textLayerReady]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if ((event.target as Element).closest('[data-selection-actions]')) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: bounded(event.clientX - bounds.left, 0, bounds.width),
      startY: bounded(event.clientY - bounds.top, 0, bounds.height),
    };
    setSelection(null);
    setDragRect(null);
    setError(null);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* The selection also works without pointer capture. */ }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = event.currentTarget.getBoundingClientRect();
    const endX = bounded(event.clientX - bounds.left, 0, bounds.width);
    const endY = bounded(event.clientY - bounds.top, 0, bounds.height);
    if (Math.hypot(endX - drag.startX, endY - drag.startY) < MIN_DRAG_PX) return;
    setDragRect(pointerRect(drag.startX, drag.startY, endX, endY));
  };

  const selectionStyle = (rect: PixelRect) => ({
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  });

  if (!active) return null;
  const rootWidth = rootRef.current?.clientWidth ?? 0;
  const rootHeight = rootRef.current?.clientHeight ?? 0;
  const actionRect = selection ?? dragRect;
  const actionLeft = actionRect && rootWidth
    ? bounded(actionRect.left, 8, Math.max(8, rootWidth - ACTIONS_WIDTH - 8))
    : 8;
  const actionTop = actionRect && rootHeight
    ? (actionRect.top >= ACTIONS_HEIGHT + 12
      ? actionRect.top - ACTIONS_HEIGHT - 8
      : bounded(actionRect.top + actionRect.height + 8, 8, Math.max(8, rootHeight - ACTIONS_HEIGHT - 8)))
    : 8;

  return (
    <div
      ref={rootRef}
      data-testid={`pdf-text-selection-layer-${pageNumber}`}
      data-pdf-text-selection
      aria-label={t('تحديد منطقة من ملف PDF', 'Select an area of the PDF')}
      className="absolute inset-0 z-[12] pointer-events-auto select-none"
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishSelection}
      onPointerCancel={() => { dragRef.current = null; setDragRect(null); }}
      onLostPointerCapture={() => { dragRef.current = null; setDragRect(null); }}
    >
      <div
        ref={textLayerRef}
        className="pdf-translation-text-layer textLayer absolute inset-0 pointer-events-none"
        style={{
          ['--scale-factor' as string]: scale,
          ['--total-scale-factor' as string]: scale,
          ['--user-unit' as string]: 1,
          ['--scale-round-x' as string]: '1px',
          ['--scale-round-y' as string]: '1px',
        }}
      />
      <div
        data-selection-actions
        className="absolute left-2 top-2 z-20 flex items-center gap-2 rounded-lg border border-border bg-background/95 px-2 py-1 text-xs text-foreground shadow-lg"
      >
        <span>{t('اسحب حول النص المطلوب', 'Drag around the text')}</span>
        <button
          type="button"
          data-testid="button-stop-pdf-region-selection"
          className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary"
          onClick={(event) => { event.stopPropagation(); onStop(); }}
          aria-label={t('إنهاء التحديد', 'Stop selecting')}
        ><X className="size-4" /></button>
      </div>
      {(dragRect || selection) && (
        <div
          data-testid="pdf-selection-region"
          className={`pointer-events-none absolute rounded-sm border-2 shadow-[0_0_0_9999px_rgba(8,15,28,0.08)] ${
            selection ? 'border-teal-500 bg-teal-400/10' : 'border-amber-500 bg-amber-300/10'
          }`}
          style={selectionStyle(selection ?? dragRect!)}
        />
      )}
      {ocrRunning && (
        <div
          role="status"
          aria-live="polite"
          data-testid="status-region-ocr-running"
          className="absolute z-10 flex max-w-[min(20rem,90%)] items-center gap-2 rounded-lg border border-primary/35 bg-background/95 px-3 py-2 text-xs text-foreground shadow-lg"
          style={{ left: actionLeft, top: actionTop }}
        >
          <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
          {ocrProgress?.status === 'loading-models'
            ? t('تحميل OCR محليًا…', 'Loading local OCR…')
            : t('قراءة المنطقة المحددة…', 'Reading the selected area…')}
          <button
            type="button"
            className="ms-1 rounded p-1 text-muted-foreground hover:bg-secondary"
            onClick={() => { ocrAbortRef.current?.abort(); }}
            aria-label={t('إلغاء OCR', 'Cancel OCR')}
          ><X className="size-3.5" /></button>
        </div>
      )}
      {selection && !ocrRunning && (
        <div
          data-selection-actions
          data-testid="pdf-selection-actions"
          dir="rtl"
          className="absolute z-20 flex w-[244px] items-center gap-1 rounded-xl border border-border bg-background/95 p-1 shadow-xl backdrop-blur"
          style={{ left: actionLeft, top: actionTop }}
        >
          <button
            type="button"
            data-testid="button-selection-dictionary"
            className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg bg-primary px-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            onClick={(event) => { event.stopPropagation(); onUseDictionary(selection.text, selection.source); }}
          ><BookOpen className="size-4 shrink-0" />{t('القاموس', 'Dictionary')}</button>
          <button
            type="button"
            data-testid="button-selection-google"
            className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border border-border bg-card px-2 text-xs font-semibold text-foreground hover:bg-secondary"
            onClick={(event) => { event.stopPropagation(); onUseGoogle(selection.text, selection.source); }}
          ><ExternalLink className="size-4 shrink-0" />{t('ترجمة', 'Translate')}</button>
          <button
            type="button"
            data-testid="button-selection-cancel"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary"
            onClick={(event) => { event.stopPropagation(); onStop(); }}
            aria-label={t('إلغاء التحديد', 'Cancel selection')}
          ><X className="size-4" /></button>
        </div>
      )}
      {error && (
        <div
          role="alert"
          data-testid="status-region-ocr-error"
          className="absolute z-20 flex max-w-[min(24rem,95%)] items-center gap-2 rounded-lg border border-destructive/40 bg-background/95 px-3 py-2 text-xs text-foreground shadow-lg"
          style={{ left: actionLeft, top: actionTop }}
        >
          <span className="min-w-0 flex-1">{error}</span>
          <button
            type="button"
            className="grid size-8 shrink-0 place-items-center rounded text-muted-foreground hover:bg-secondary"
            onClick={(event) => { event.stopPropagation(); onStop(); }}
            aria-label={t('إنهاء التحديد', 'Stop selecting')}
          ><X className="size-4" /></button>
        </div>
      )}
      <span className="sr-only" data-selection-page-height={pageHeight}>{t('اسحب حول كلمة أو سطر أو فقرة.', 'Drag around a word, line, or paragraph.')}</span>
    </div>
  );
}

export default PdfTextSelectionLayer;
