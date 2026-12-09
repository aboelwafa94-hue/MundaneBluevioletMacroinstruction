import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, CornerDownLeft, GripVertical, X } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import {
  clampPdfScrubberPanelPosition,
  computePdfPageScrubberInsets,
  pageAtScrubberProgress,
  pageScrubberProgress,
  positionPdfScrubberPanel,
  type PdfScrubberPanelPosition,
} from '@/lib/pdf-page-scrubber';

type PdfPageScrubberProps = {
  page: number;
  pageCount: number;
  axis: 'horizontal' | 'vertical';
  insetTop: number;
  insetRight: number;
  insetBottom: number;
  insetLeft: number;
  readerRef: { current: HTMLDivElement | null };
  isFullscreen: boolean;
  // Vertical rail only: extra distance from the reader's right edge, used when another
  // right-edge control (the PPTX slide arrows) occupies the edge itself.
  rightOffset?: number;
  revealOnPageChange?: boolean;
  label: (page: number, pageCount: number) => string;
  onNavigate: (page: number) => void;
};

export function PdfPageScrubber({
  page,
  pageCount,
  axis,
  insetTop,
  insetRight,
  insetBottom,
  insetLeft,
  readerRef,
  isFullscreen,
  rightOffset = 0,
  revealOnPageChange = true,
  label,
  onNavigate,
}: PdfPageScrubberProps) {
  const { t } = useSettings();
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [previewPage, setPreviewPage] = useState(page);
  const [measuredInsets, setMeasuredInsets] = useState({ top: insetTop, right: insetRight, bottom: insetBottom, left: insetLeft });
  const [pageInputOpen, setPageInputOpen] = useState(false);
  const [pageInputValue, setPageInputValue] = useState(String(page));
  const [pageInputError, setPageInputError] = useState('');
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const [panelPosition, setPanelPosition] = useState<PdfScrubberPanelPosition>();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const pageInputRef = useRef<HTMLInputElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const pointerStartRef = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const pageInputOpenRef = useRef(false);
  const panelDragRef = useRef<{ pointerId: number; startX: number; startY: number; origin: PdfScrubberPanelPosition } | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const closePageInput = useCallback(() => {
    pageInputOpenRef.current = false;
    setPageInputOpen(false);
    setPageInputError('');
  }, []);

  const openPageInput = useCallback(() => {
    clearHideTimer();
    pageInputOpenRef.current = true;
    setExpanded(true);
    setPageInputValue(String(previewPage));
    setPageInputError('');
    setPanelPosition(undefined);
    setPortalHost(document.fullscreenElement instanceof HTMLElement
      ? document.fullscreenElement
      : document.body);
    setPageInputOpen(true);
  }, [clearHideTimer, previewPage]);

  const revealTemporarily = useCallback(() => {
    clearHideTimer();
    setExpanded(true);
    hideTimerRef.current = window.setTimeout(() => {
      if (pointerIdRef.current === null && !pageInputOpenRef.current) setExpanded(false);
      hideTimerRef.current = null;
    }, 1000);
  }, [clearHideTimer]);

  useEffect(() => {
    setPreviewPage(page);
    if (!pageInputOpenRef.current) setPageInputValue(String(page));
    if (revealOnPageChange) revealTemporarily();
  }, [page, revealOnPageChange, revealTemporarily]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

  useLayoutEffect(() => {
    if (!pageInputOpen || !portalHost) return;
    const panel = panelRef.current;
    const anchor = thumbRef.current?.getBoundingClientRect();
    if (!panel || !anchor) return;

    const size = {
      panelWidth: panel.offsetWidth || 232,
      panelHeight: panel.offsetHeight || 340,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
    setPanelPosition((current) => current
      ? clampPdfScrubberPanelPosition({ position: current, ...size })
      : positionPdfScrubberPanel({
        axis,
        anchor: { left: anchor.left, top: anchor.top, right: anchor.right, bottom: anchor.bottom },
        ...size,
      }));
    pageInputRef.current?.focus({ preventScroll: true });
    pageInputRef.current?.select();

    const clampCurrentPosition = () => {
      const currentPanel = panelRef.current;
      if (!currentPanel) return;
      setPanelPosition((current) => current
        ? clampPdfScrubberPanelPosition({
          position: current,
          panelWidth: currentPanel.offsetWidth,
          panelHeight: currentPanel.offsetHeight,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
        })
        : current);
    };
    window.addEventListener('resize', clampCurrentPosition);
    return () => window.removeEventListener('resize', clampCurrentPosition);
  }, [axis, pageInputOpen, portalHost]);

  useEffect(() => {
    if (!pageInputOpen) return;
    const onOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node
        && (panelRef.current?.contains(target) || hostRef.current?.contains(target))) return;
      closePageInput();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePageInput();
    };
    document.addEventListener('pointerdown', onOutsidePointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onOutsidePointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [closePageInput, pageInputOpen]);

  useLayoutEffect(() => {
    const host = hostRef.current?.parentElement;
    const reader = readerRef.current;
    if (!host || !reader) return;

    let frame = 0;
    const topObstructionSelector = [
      '[data-testid="button-fullscreen-toggle-pinned"]',
      '[data-testid="floating-toolbar"][data-toolbar-style="compact"]',
      '[data-testid="fullscreen-top-utility-controls"]',
      '[data-testid="fullscreen-right-utility-controls"]',
    ].join(', ');
    const bottomObstructionSelector = [
      '[data-testid="floating-toolbar"][data-toolbar-style="compact"]',
      '[data-testid="fullscreen-reader-controls"]',
      '[data-testid="fullscreen-page-counter"]',
      '[data-testid="button-add-whiteboard-page-gesture"]',
    ].join(', ');
    const allObstructionSelectors = `${topObstructionSelector}, ${bottomObstructionSelector}`;
    const readRects = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector))
      .filter((element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
      });
    const measure = () => {
      const hostRect = host.getBoundingClientRect();
      const readerRect = reader.getBoundingClientRect();
      const next = computePdfPageScrubberInsets({
        axis,
        host: { left: hostRect.left, top: hostRect.top, right: hostRect.right, bottom: hostRect.bottom },
        reader: { left: readerRect.left, top: readerRect.top, right: readerRect.right, bottom: readerRect.bottom },
        fallback: { top: insetTop, right: insetRight, bottom: insetBottom, left: insetLeft },
        topObstructions: readRects(topObstructionSelector),
        bottomObstructions: readRects(bottomObstructionSelector),
        trackMargin: 44,
      });
      setMeasuredInsets((current) => (
        Math.abs(current.top - next.top) < 1
        && Math.abs(current.right - next.right) < 1
        && Math.abs(current.bottom - next.bottom) < 1
        && Math.abs(current.left - next.left) < 1
          ? current
          : next
      ));
    };
    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(host);
    resizeObserver.observe(reader);
    document.querySelectorAll<HTMLElement>(allObstructionSelectors).forEach((element) => resizeObserver.observe(element));
    const onTransitionEnd = (event: Event) => {
      if (event.target instanceof Element && event.target.matches(allObstructionSelectors)) scheduleMeasure();
    };
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);
    window.addEventListener('pointerup', scheduleMeasure);
    window.addEventListener('pointercancel', scheduleMeasure);
    window.addEventListener('aew:floating-toolbar-state-change', scheduleMeasure);
    document.addEventListener('fullscreenchange', scheduleMeasure);
    document.addEventListener('transitionend', onTransitionEnd, true);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
      window.removeEventListener('pointerup', scheduleMeasure);
      window.removeEventListener('pointercancel', scheduleMeasure);
      window.removeEventListener('aew:floating-toolbar-state-change', scheduleMeasure);
      document.removeEventListener('fullscreenchange', scheduleMeasure);
      document.removeEventListener('transitionend', onTransitionEnd, true);
    };
  }, [axis, insetBottom, insetLeft, insetRight, insetTop, isFullscreen, readerRef]);

  const pageAtPointer = useCallback((clientX: number, clientY: number) => {
    const track = trackRef.current;
    if (!track) return previewPage;
    const rect = track.getBoundingClientRect();
    const progress = axis === 'vertical'
      ? (clientY - rect.top) / Math.max(1, rect.height)
      : (clientX - rect.left) / Math.max(1, rect.width);
    return pageAtScrubberProgress(progress, pageCount);
  }, [axis, pageCount, previewPage]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    event.stopPropagation();
    if (pageInputOpenRef.current) closePageInput();
    pointerIdRef.current = event.pointerId;
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
    movedRef.current = false;
    suppressClickRef.current = false;
    setDragging(true);
    clearHideTimer();
    setExpanded(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    const dx = event.clientX - pointerStartRef.current.x;
    const dy = event.clientY - pointerStartRef.current.y;
    if (Math.hypot(dx, dy) > 4) movedRef.current = true;
    setPreviewPage(pageAtPointer(event.clientX, event.clientY));
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    const nextPage = pageAtPointer(event.clientX, event.clientY);
    const didMove = movedRef.current;
    pointerIdRef.current = null;
    setDragging(false);
    setPreviewPage(nextPage);
    if (didMove) {
      suppressClickRef.current = true;
      onNavigate(nextPage);
    }
    revealTemporarily();
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    pointerIdRef.current = null;
    setDragging(false);
    setPreviewPage(page);
    revealTemporarily();
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    openPageInput();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    let nextPage: number | null = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 'PageDown') {
      nextPage = Math.min(pageCount, previewPage + (event.key === 'PageDown' ? 10 : 1));
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.key === 'PageUp') {
      nextPage = Math.max(1, previewPage - (event.key === 'PageUp' ? 10 : 1));
    } else if (event.key === 'Home') nextPage = 1;
    else if (event.key === 'End') nextPage = pageCount;
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPageInput();
      return;
    }
    if (nextPage !== null) {
      event.preventDefault();
      setPreviewPage(nextPage);
      onNavigate(nextPage);
      revealTemporarily();
    }
  };

  const submitPageInput = () => {
    const requestedPage = Number.parseInt(pageInputValue, 10);
    if (!Number.isFinite(requestedPage) || requestedPage < 1 || requestedPage > pageCount) {
      setPageInputError(t(`أدخل رقمًا من 1 إلى ${pageCount}.`, `Enter a page from 1 to ${pageCount}.`));
      return;
    }
    setPreviewPage(requestedPage);
    setPageInputValue(String(requestedPage));
    closePageInput();
    onNavigate(requestedPage);
  };

  const editPageInput = (insert: string, removeSelection = false) => {
    const input = pageInputRef.current;
    if (!input) return;
    const start = input.selectionStart ?? pageInputValue.length;
    const end = input.selectionEnd ?? start;
    let next: string;
    let caret: number;
    if (removeSelection) {
      if (start !== end) {
        next = pageInputValue.slice(0, start) + pageInputValue.slice(end);
        caret = start;
      } else if (start > 0) {
        next = pageInputValue.slice(0, start - 1) + pageInputValue.slice(end);
        caret = start - 1;
      } else return;
    } else {
      next = pageInputValue.slice(0, start) + insert + pageInputValue.slice(end);
      caret = start + insert.length;
    }
    setPageInputValue(next);
    setPageInputError('');
    requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(caret, caret);
    });
  };

  const startPanelDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (!panelPosition) return;
    event.preventDefault();
    event.stopPropagation();
    panelDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: panelPosition,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const movePanel = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = panelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const panel = panelRef.current;
    setPanelPosition(clampPdfScrubberPanelPosition({
      position: {
        left: drag.origin.left + event.clientX - drag.startX,
        top: drag.origin.top + event.clientY - drag.startY,
      },
      panelWidth: panel?.offsetWidth ?? 232,
      panelHeight: panel?.offsetHeight ?? 340,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    }));
  };

  const endPanelDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (panelDragRef.current?.pointerId === event.pointerId) panelDragRef.current = null;
  };

  if (pageCount <= 1) return null;

  const progress = pageScrubberProgress(previewPage, pageCount) * 100;
  const positionStyle = axis === 'vertical'
    ? { top: `${progress}%`, right: 0, transform: 'translateY(-50%)' }
    : { left: `${progress}%`, bottom: 0, transform: 'translateX(-50%)' };
  const placementStyle = axis === 'vertical'
    ? {
      top: measuredInsets.top,
      bottom: measuredInsets.bottom,
      right: measuredInsets.right + Math.max(0, rightOffset),
    }
    : {
      left: measuredInsets.left,
      right: measuredInsets.right,
      bottom: measuredInsets.bottom,
    };

  return (
    <>
    <div
      ref={hostRef}
      data-testid="pdf-page-scrubber"
      data-axis={axis}
      data-inset-top={measuredInsets.top}
      data-inset-right={measuredInsets.right}
      data-inset-bottom={measuredInsets.bottom}
      data-inset-left={measuredInsets.left}
      data-expanded={expanded ? 'true' : 'false'}
      data-dragging={dragging ? 'true' : 'false'}
      className={`pointer-events-none absolute z-[48] ${axis === 'vertical' ? 'w-14' : 'h-14'}`}
      style={placementStyle}
    >
      <div
        ref={trackRef}
        aria-hidden="true"
        className={`absolute ${axis === 'vertical' ? 'inset-y-0 right-[3px] w-1' : 'inset-x-0 bottom-[3px] h-1'}`}
      >
        <div className={`absolute rounded-full transition-colors duration-200 ${expanded ? 'bg-foreground/15' : 'bg-transparent'} ${axis === 'vertical' ? 'inset-y-0 left-1/2 w-1 -translate-x-1/2' : 'inset-x-0 top-0 h-1'}`} />
        {expanded && <div className={`absolute rounded-full bg-[hsl(var(--gold)/0.58)] shadow-[0_0_10px_hsl(var(--gold)/0.4)] ${axis === 'vertical' ? 'inset-y-0 left-1/2 w-1 -translate-x-1/2' : 'inset-x-0 top-0 h-1'}`} />}
      </div>
      <button
        ref={thumbRef}
        type="button"
        role="slider"
        data-testid="pdf-page-scrubber-thumb"
        aria-haspopup="dialog"
        aria-expanded={pageInputOpen}
        aria-label={label(previewPage, pageCount)}
        aria-valuemin={1}
        aria-valuemax={pageCount}
        aria-valuenow={previewPage}
        aria-valuetext={`${previewPage} / ${pageCount}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handlePointerCancel}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={`pointer-events-auto absolute touch-none select-none rounded-full text-xs font-semibold text-card-foreground transition-[width,height,background-color,box-shadow] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))] ${
          axis === 'vertical'
            ? expanded ? 'h-10 w-[4.75rem] border border-[hsl(var(--gold))] bg-card shadow-[var(--shadow-md)] backdrop-blur-sm' : 'h-11 w-8 border border-transparent bg-transparent shadow-none'
            : expanded ? 'h-10 w-[4.75rem] border border-[hsl(var(--gold))] bg-card shadow-[var(--shadow-md)] backdrop-blur-sm' : 'h-8 w-11 border border-transparent bg-transparent shadow-none'
        } ${dragging && expanded ? 'scale-110 bg-[hsl(var(--gold)/0.24)] shadow-[0_0_14px_hsl(var(--gold)/0.52)]' : ''}`}
        style={positionStyle}
        title={expanded ? label(previewPage, pageCount) : label(page, pageCount)}
      >
        {expanded
          ? <span dir="ltr" className="whitespace-nowrap font-mono-num">{previewPage} / {pageCount}</span>
          : <span aria-hidden="true" className={`pointer-events-none absolute grid place-items-center rounded-full border border-[hsl(var(--gold))] bg-card shadow-[var(--shadow-md)] ${axis === 'vertical' ? 'inset-y-0 right-0 w-3' : 'inset-x-0 bottom-0 h-3'}`}>
            <span className={`rounded-full bg-[hsl(var(--gold))] ${axis === 'vertical' ? 'h-3.5 w-1' : 'h-1 w-3.5'}`} />
          </span>}
      </button>
    </div>
    {pageInputOpen && portalHost && createPortal(
      <div
        ref={panelRef}
        data-testid="pdf-scrubber-page-keypad"
        role="dialog"
        aria-label={t('إدخال رقم الصفحة من شريط التنقل', 'Enter a page from the scrubber')}
        dir="rtl"
        className="fixed z-[120] max-h-[min(82dvh,24rem)] w-[min(14.5rem,calc(100vw-1rem))] overflow-y-auto rounded-xl border border-border bg-card p-3 text-card-foreground shadow-xl backdrop-blur-md"
        style={{ top: panelPosition?.top ?? -1000, left: panelPosition?.left ?? 8 }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="mb-2 flex items-center gap-2 border-b border-border/70 pb-2">
          <button
            type="button"
            aria-label={t('تحريك لوحة رقم الصفحة', 'Move page number keypad')}
            title={t('اسحب لتحريك اللوحة', 'Drag to move')}
            onPointerDown={startPanelDrag}
            onPointerMove={movePanel}
            onPointerUp={endPanelDrag}
            onPointerCancel={endPanelDrag}
            onLostPointerCapture={endPanelDrag}
            className="grid size-8 shrink-0 touch-none place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground active:cursor-grabbing"
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
          <span className="min-w-0 flex-1 text-xs font-semibold">{t('رقم الصفحة', 'Page number')} · {pageCount}</span>
          <button
            type="button"
            aria-label={t('إغلاق لوحة رقم الصفحة', 'Close page number keypad')}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => { closePageInput(); pageInputRef.current?.blur(); }}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <form
          onSubmit={(event) => { event.preventDefault(); submitPageInput(); }}
          className="mb-2 flex items-center gap-2"
        >
          <label htmlFor="pdf-scrubber-page-value" className="sr-only">{t('اكتب رقم الصفحة', 'Enter page number')}</label>
          <input
            ref={pageInputRef}
            id="pdf-scrubber-page-value"
            data-testid="input-pdf-scrubber-page"
            type="text"
            inputMode="none"
            dir="ltr"
            autoComplete="off"
            value={pageInputValue}
            onChange={(event) => {
              setPageInputValue(event.target.value.replace(/[^0-9]/g, ''));
              setPageInputError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                closePageInput();
              }
            }}
            className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-center font-mono-num text-base text-foreground outline-none focus:border-ring"
          />
          <span dir="ltr" className="shrink-0 text-xs font-mono-num text-muted-foreground">/ {pageCount}</span>
        </form>
        {pageInputError && <p role="alert" className="mb-2 text-xs text-destructive">{pageInputError}</p>}
        <div className="grid grid-cols-3 gap-1.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              aria-label={digit}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => editPageInput(digit)}
              className="grid h-10 min-w-0 place-items-center rounded-lg border border-border/80 bg-background text-base font-semibold text-foreground shadow-sm hover:bg-secondary active:scale-[.98]"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            aria-label={t('مسح الرقم', 'Clear number')}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => { setPageInputValue(''); setPageInputError(''); }}
            className="grid h-10 min-w-0 place-items-center rounded-lg border border-border/80 bg-background text-xs font-semibold text-foreground shadow-sm hover:bg-secondary active:scale-[.98]"
          >
            {t('مسح', 'Clear')}
          </button>
          <button
            type="button"
            aria-label="0"
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => editPageInput('0')}
            className="grid h-10 min-w-0 place-items-center rounded-lg border border-border/80 bg-background text-base font-semibold text-foreground shadow-sm hover:bg-secondary active:scale-[.98]"
          >
            0
          </button>
          <button
            type="button"
            aria-label={t('حذف آخر رقم', 'Delete last digit')}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => editPageInput('', true)}
            className="grid h-10 min-w-0 place-items-center rounded-lg border border-border/80 bg-background text-base font-semibold text-foreground shadow-sm hover:bg-secondary active:scale-[.98]"
          >
            ⌫
          </button>
        </div>
        <button
          type="button"
          data-testid="button-pdf-scrubber-page-submit"
          onPointerDown={(event) => event.preventDefault()}
          onClick={submitPageInput}
          disabled={!pageInputValue.trim() || Number(pageInputValue) < 1 || Number(pageInputValue) > pageCount}
          className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {t('انتقال إلى الصفحة', 'Go to page')}
          <CornerDownLeft className="size-4" aria-hidden="true" />
        </button>
      </div>,
      portalHost,
    )}
    </>
  );
}
