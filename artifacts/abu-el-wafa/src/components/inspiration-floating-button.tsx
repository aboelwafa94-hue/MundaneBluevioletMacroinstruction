import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Sparkles } from 'lucide-react';
import {
  readAdviceDisplaySettings,
  saveAdviceDisplaySettings,
  subscribeAdviceLibrary,
  type AdviceDisplaySettings,
} from '@/lib/advice-library';
import { edgeTuckSide, tuckedLeft, EDGE_TUCK_IDLE_MS, type TuckSide } from '@/lib/edge-tuck';
import { useSettings } from '@/lib/settings';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

type Point = { x: number; y: number };
type DragState = { pointerId: number; startX: number; startY: number; origin: Point; moved: boolean };
type Viewport = { width: number; height: number };

const HIT_TARGET_EXTRA = 12;
const EDGE_GAP = 8;

function clampPoint(point: Point, viewport: Viewport, size: number): Point {
  const hitSize = size + HIT_TARGET_EXTRA;
  return {
    x: Math.max(EDGE_GAP, Math.min(viewport.width - hitSize - EDGE_GAP, point.x)),
    y: Math.max(EDGE_GAP, Math.min(viewport.height - hitSize - EDGE_GAP, point.y)),
  };
}

function defaultPoint(viewport: Viewport, settings: AdviceDisplaySettings): Point {
  const saved = settings.floatingButtonPosition;
  const size = settings.floatingButtonSize;
  const hitSize = size + HIT_TARGET_EXTRA;
  const extent = {
    width: Math.max(0, viewport.width - hitSize - EDGE_GAP * 2),
    height: Math.max(0, viewport.height - hitSize - EDGE_GAP * 2),
  };
  return clampPoint(saved
    ? { x: EDGE_GAP + saved.x * extent.width, y: EDGE_GAP + saved.y * extent.height }
    : { x: viewport.width * 0.72, y: viewport.height * 0.56 },
  viewport, size);
}

export function InspirationFloatingButton({ onOpen, hidden = false }: { onOpen(): void; hidden?: boolean }) {
  const { t } = useSettings();
  const [settings, setSettings] = useState(() => readAdviceDisplaySettings());
  const [viewport, setViewport] = useState<Viewport>(() => ({
    width: typeof window === 'undefined' ? 1024 : window.innerWidth,
    height: typeof window === 'undefined' ? 768 : window.innerHeight,
  }));
  const [point, setPoint] = useState<Point>(() => defaultPoint(
    { width: typeof window === 'undefined' ? 1024 : window.innerWidth, height: typeof window === 'undefined' ? 768 : window.innerHeight },
    readAdviceDisplaySettings(),
  ));
  const [labelVisible, setLabelVisible] = useState(false);
  // Edge tuck: near a side edge the button hides half off-screen; a tap slides it out, then it tucks back when idle.
  const [tuckSide, setTuckSide] = useState<TuckSide | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const tuckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
  };

  useEffect(() => () => {
    clearLongPressTimer();
    if (tuckTimerRef.current) clearTimeout(tuckTimerRef.current);
  }, []);
  const hitSizeNow = settings.floatingButtonSize + HIT_TARGET_EXTRA;
  const scheduleRetuck = () => {
    if (tuckTimerRef.current) clearTimeout(tuckTimerRef.current);
    tuckTimerRef.current = setTimeout(() => setExpanded(false), EDGE_TUCK_IDLE_MS);
  };
  useEffect(() => {
    if (dragging) return;
    setTuckSide(edgeTuckSide(point.x, viewport.width, hitSizeNow, EDGE_GAP));
  }, [point.x, viewport.width, hitSizeNow, dragging]);
  const tucked = tuckSide !== null && !expanded && !dragging;

  const refreshSettings = useCallback(() => {
    const next = readAdviceDisplaySettings();
    setSettings(next);
    setPoint(defaultPoint(viewport, next));
  }, [viewport]);

  useEffect(() => subscribeAdviceLibrary(refreshSettings), [refreshSettings]);
  useEffect(() => {
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => {
    setPoint((current) => clampPoint(current, viewport, settings.floatingButtonSize));
  }, [settings.floatingButtonSize, viewport]);

  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button > 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (tuckTimerRef.current) clearTimeout(tuckTimerRef.current);
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, origin: point, moved: false };
    if (settings.floatingButtonLongPressLabel) {
      clearLongPressTimer();
      longPressTimerRef.current = setTimeout(() => {
        if (dragRef.current && !dragRef.current.moved) {
          setLabelVisible(true);
          suppressClickRef.current = true;
        }
      }, 650);
    }
  };
  const moveDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    clearLongPressTimer();
    setLabelVisible(false);
    if (!drag.moved) setDragging(true);
    drag.moved = true;
    setPoint(clampPoint({ x: drag.origin.x + dx, y: drag.origin.y + dy }, viewport, settings.floatingButtonSize));
  };
  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    clearLongPressTimer();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) return;
    setDragging(false);
    setExpanded(false);
    suppressClickRef.current = true;
    const finalPoint = clampPoint({
      x: drag.origin.x + event.clientX - drag.startX,
      y: drag.origin.y + event.clientY - drag.startY,
    }, viewport, settings.floatingButtonSize);
    setPoint(finalPoint);
    const size = settings.floatingButtonSize + HIT_TARGET_EXTRA;
    const availableWidth = Math.max(1, viewport.width - size - EDGE_GAP * 2);
    const availableHeight = Math.max(1, viewport.height - size - EDGE_GAP * 2);
    const current = readAdviceDisplaySettings();
    saveAdviceDisplaySettings({
      ...current,
      floatingButtonPosition: {
        x: Math.max(0, Math.min(1, (finalPoint.x - EDGE_GAP) / availableWidth)),
        y: Math.max(0, Math.min(1, (finalPoint.y - EDGE_GAP) / availableHeight)),
      },
    });
    window.setTimeout(() => { suppressClickRef.current = false; }, 350);
  };
  const cancelDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    clearLongPressTimer();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (drag.moved) { setPoint(drag.origin); setDragging(false); }
    suppressClickRef.current = true;
    window.setTimeout(() => { suppressClickRef.current = false; }, 350);
  };

  if (!settings.floatingButtonEnabled || hidden) return null;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          data-testid="inspiration-floating-button"
          data-edge-tucked={tucked ? tuckSide : undefined}
          dir="rtl"
          type="button"
          aria-label={t('لحظة إلهام', 'Inspiration moment')}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={finishDrag}
          onPointerCancel={cancelDrag}
          onContextMenu={(event) => event.preventDefault()}
          onClick={(event) => {
            if (suppressClickRef.current) {
              event.preventDefault();
              event.stopPropagation();
              suppressClickRef.current = false;
              setLabelVisible(false);
              return;
            }
            if (tucked) {
              event.preventDefault();
              setExpanded(true);
              scheduleRetuck();
              return;
            }
            if (tuckSide) scheduleRetuck();
            onOpen();
          }}
          className="fixed z-[49] grid place-items-center rounded-full border border-[hsl(var(--petrol)/.55)] bg-transparent text-[hsl(var(--petrol))] shadow-lg outline-none transition-[transform,left] duration-200 active:scale-95 focus-visible:ring-2 focus-visible:ring-[hsl(var(--gold))]"
          style={{
            left: tucked && tuckSide ? tuckedLeft(tuckSide, viewport.width, hitSizeNow) : point.x, top: point.y,
            width: settings.floatingButtonSize + HIT_TARGET_EXTRA,
            height: settings.floatingButtonSize + HIT_TARGET_EXTRA,
            touchAction: 'none',
            opacity: settings.floatingButtonOpacity / 100,
          }}
        >
          <span className="grid place-items-center rounded-full bg-[hsl(var(--petrol))] text-white shadow-sm"
            style={{ width: settings.floatingButtonSize - 8, height: settings.floatingButtonSize - 8 }}>
            <Sparkles aria-hidden="true" className="size-5" />
          </span>
          {labelVisible && <span className="pointer-events-none absolute bottom-full mb-1 whitespace-nowrap rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-xl">
            {t('لحظة إلهام', 'Inspiration moment')}
          </span>}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">{t('لحظة إلهام', 'Inspiration moment')}</TooltipContent>
    </Tooltip>
  );
}
