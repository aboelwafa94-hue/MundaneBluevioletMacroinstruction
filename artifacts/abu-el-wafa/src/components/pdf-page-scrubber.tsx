import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { computePdfPageScrubberInsets, pageAtScrubberProgress, pageScrubberProgress } from '@/lib/pdf-page-scrubber';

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
  label: (page: number, pageCount: number) => string;
  onNavigate: (page: number) => void;
  onRequestPageInput: (page: number) => void;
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
  label,
  onNavigate,
  onRequestPageInput,
}: PdfPageScrubberProps) {
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [previewPage, setPreviewPage] = useState(page);
  const [measuredInsets, setMeasuredInsets] = useState({ top: insetTop, right: insetRight, bottom: insetBottom, left: insetLeft });
  const hostRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const pointerStartRef = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const expandedAtPointerDownRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealTemporarily = useCallback(() => {
    clearHideTimer();
    setExpanded(true);
    hideTimerRef.current = window.setTimeout(() => {
      if (pointerIdRef.current === null) setExpanded(false);
      hideTimerRef.current = null;
    }, 1000);
  }, [clearHideTimer]);

  useEffect(() => {
    setPreviewPage(page);
    revealTemporarily();
  }, [page, revealTemporarily]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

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
    pointerIdRef.current = event.pointerId;
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
    movedRef.current = false;
    suppressClickRef.current = false;
    expandedAtPointerDownRef.current = expanded;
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
    if (expandedAtPointerDownRef.current) onRequestPageInput(previewPage);
    else revealTemporarily();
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
      onRequestPageInput(previewPage);
      return;
    }
    if (nextPage !== null) {
      event.preventDefault();
      setPreviewPage(nextPage);
      onNavigate(nextPage);
      revealTemporarily();
    }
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
        type="button"
        role="slider"
        data-testid="pdf-page-scrubber-thumb"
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
  );
}
