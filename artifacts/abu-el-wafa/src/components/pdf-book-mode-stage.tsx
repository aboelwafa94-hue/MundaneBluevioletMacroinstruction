import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { BookSnapshot, FlipBookHandle, FlippingState, Point } from '@gullabs/react-flipbook';
import './pdf-book-mode-stage.css';

const HTMLFlipBook = lazy(() => import('@gullabs/react-flipbook').then((module) => ({ default: module.default })));

export type PdfBookPageContent = {
  pageNumber: number;
  content: ReactNode;
};

type PageContentMap = ReadonlyMap<number, ReactNode>;
const PdfBookPageContentContext = createContext<PageContentMap>(new Map());

function PdfBookPageLeaf({ pageNumber }: { pageNumber: number }) {
  const pages = useContext(PdfBookPageContentContext);
  return <>{pages.get(pageNumber) ?? null}</>;
}

const NO_POINTER_INPUT: readonly ('mouse' | 'touch' | 'pen')[] = [];
const MIN_DRAG_DISTANCE = 6;

export function PdfBookModeStage({
  documentId,
  currentPage,
  pageCount,
  width,
  height,
  pages,
  onPageChange,
  pageLabel,
}: {
  documentId: string;
  currentPage: number;
  pageCount: number;
  width: number;
  height: number;
  pages: PdfBookPageContent[];
  onPageChange: (pageNumber: number) => void;
  pageLabel: (pageNumber: number, totalPages: number) => string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<FlipBookHandle | null>(null);
  const activePointerRef = useRef<{
    pointerId: number;
    start: Point;
    latest: Point;
  } | null>(null);
  const pendingPageRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const pageChangeRef = useRef(onPageChange);
  pageChangeRef.current = onPageChange;

  const contentByPage = useMemo(
    () => new Map(pages.map(({ pageNumber, content }) => [pageNumber, content])),
    [pages],
  );
  const pageNumbers = useMemo(
    () => pages.map(({ pageNumber }) => pageNumber),
    [pages],
  );
  const initialIndex = Math.max(0, pageNumbers.indexOf(currentPage));
  const leaves = useMemo(
    () => pageNumbers.map((pageNumber) => (
      <div key={pageNumber} className="pdf-book-leaf" data-density="soft">
        <PdfBookPageLeaf pageNumber={pageNumber} />
      </div>
    )),
    [pageNumbers.join(',')],
  );

  const commitPendingPage = useCallback(() => {
    if (fallbackTimerRef.current != null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    const target = pendingPageRef.current;
    pendingPageRef.current = null;
    if (target != null && target !== currentPage) pageChangeRef.current(target);
  }, [currentPage]);

  const onPageChanged = useCallback((snapshot: BookSnapshot) => {
    const target = pageNumbers[snapshot.page];
    if (target == null || target === currentPage) return;
    pendingPageRef.current = target;
    if (fallbackTimerRef.current != null) window.clearTimeout(fallbackTimerRef.current);
    if (bookRef.current?.pageFlip()?.getState() === 'read') {
      window.requestAnimationFrame(commitPendingPage);
    } else {
      fallbackTimerRef.current = window.setTimeout(commitPendingPage, 900);
    }
  }, [commitPendingPage, currentPage, pageNumbers]);

  const onBookStateChanged = useCallback((event: { state: FlippingState }) => {
    if (event.state === 'read' && pendingPageRef.current != null) {
      window.requestAnimationFrame(commitPendingPage);
    }
  }, [commitPendingPage]);

  useEffect(() => () => {
    if (fallbackTimerRef.current != null) window.clearTimeout(fallbackTimerRef.current);
    const active = activePointerRef.current;
    if (active) bookRef.current?.pageFlip()?.userStop(active.latest, true);
    activePointerRef.current = null;
    bookRef.current?.cancelTurn();
  }, []);

  const eventPoint = useCallback((event: ReactPointerEvent<HTMLDivElement>): Point | null => {
    const host = hostRef.current;
    if (!host) return null;
    const rect = host.getBoundingClientRect();
    const scaleX = host.offsetWidth > 0 && rect.width > 0 ? rect.width / host.offsetWidth : 1;
    const scaleY = host.offsetHeight > 0 && rect.height > 0 ? rect.height / host.offsetHeight : 1;
    return {
      x: (event.clientX - rect.left) / scaleX,
      y: (event.clientY - rect.top) / scaleY,
    };
  }, []);

  const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    if (!event.isPrimary || (event.pointerType === 'pen' && event.button !== 0)) return;
    const readyPage = hostRef.current?.querySelector('[data-current-page="true"][data-book-snapshot-ready="true"]');
    if (!readyPage) return;
    const point = eventPoint(event);
    const engine = bookRef.current?.pageFlip();
    if (!point || !engine?.isReady() || activePointerRef.current) return;

    event.preventDefault();
    event.stopPropagation();
    activePointerRef.current = {
      pointerId: event.pointerId,
      start: point,
      latest: point,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture improves edge drags, but the engine can still settle without it.
    }
    engine.startUserTouch(point);
  }, [eventPoint]);

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = activePointerRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const point = eventPoint(event);
    const engine = bookRef.current?.pageFlip();
    if (!point || !engine) return;
    event.preventDefault();
    event.stopPropagation();
    gesture.latest = point;
    engine.userMove(point, true);
  }, [eventPoint]);

  const finishPointer = useCallback((event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const gesture = activePointerRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const point = eventPoint(event) ?? gesture.latest;
    const handle = bookRef.current;
    const engine = handle?.pageFlip();
    activePointerRef.current = null;
    event.preventDefault();
    event.stopPropagation();

    const moved = Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) >= MIN_DRAG_DISTANCE;
    if (cancelled) {
      engine?.userStop(point, true);
      handle?.cancelTurn();
    } else if (moved) {
      engine?.userStop(point, false);
    } else {
      engine?.userStop(point, true);
      handle?.cancelTurn();
    }

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // The platform may have released capture before this event.
    }
  }, [eventPoint]);

  const handleLostPointerCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current?.pointerId === event.pointerId) finishPointer(event, true);
  }, [finishPointer]);

  const rightDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => handlePointerDown(event), [handlePointerDown]);
  const leftDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => handlePointerDown(event), [handlePointerDown]);
  const rightHandlers = {
    onPointerDown: rightDown,
    onPointerMove: handlePointerMove,
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => finishPointer(event, false),
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => finishPointer(event, true),
    onLostPointerCapture: handleLostPointerCapture,
  };
  const leftHandlers = {
    onPointerDown: leftDown,
    onPointerMove: handlePointerMove,
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => finishPointer(event, false),
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => finishPointer(event, true),
    onLostPointerCapture: handleLostPointerCapture,
  };

  return (
    <div
      ref={hostRef}
      className="pdf-book-mode-stage absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      style={{ width, height }}
      data-testid="pdf-book-mode-stage"
      data-book-current-page={currentPage}
      data-book-page-count={pageCount}
    >
      <PdfBookPageContentContext.Provider value={contentByPage}>
        <Suspense fallback={
          <div className="pdf-book-loading-page" style={{ width, height }}>
            {contentByPage.get(currentPage) ?? null}
          </div>
        }>
          <HTMLFlipBook
            key={`${documentId}:${currentPage}:${width}:${height}`}
            ref={bookRef}
            width={Math.max(1, width)}
            height={Math.max(1, height)}
            initialPage={initialIndex}
            usePortrait
            autoSize={false}
            sizing="fixed"
            hardCovers={false}
            drawShadow
            maxShadowOpacity={0.52}
            flippingTime={520}
            pageBackground="#ffffff"
            readingDirection="rtl"
            pointerInput={NO_POINTER_INPUT}
            foldCornerOnHover={false}
            flipOnClick="never"
            respectInteractiveContent
            respectReducedMotion
            lazyRadius={1}
            useKeyboard={false}
            controls="none"
            liveRegion={false}
            aria-label={pageLabel(currentPage, pageCount)}
            onPageChange={onPageChanged}
            onChangeState={onBookStateChanged}
            className="pdf-book-flipbook"
            style={{ width, height }}
          >
            {leaves}
          </HTMLFlipBook>
        </Suspense>
      </PdfBookPageContentContext.Provider>

      <div
        {...leftHandlers}
        data-book-flip-zone="left"
        aria-hidden="true"
        className="pdf-book-edge-zone pdf-book-edge-zone-left"
      />
      <div
        {...rightHandlers}
        data-book-flip-zone="right"
        aria-hidden="true"
        className="pdf-book-edge-zone pdf-book-edge-zone-right"
      />
    </div>
  );
}
