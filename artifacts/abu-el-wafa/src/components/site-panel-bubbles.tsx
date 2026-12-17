import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Globe2, Sparkles } from 'lucide-react';

type PanelKind = 'assistant' | 'browser';
type Point = { x: number; y: number };
type DragState = { pointerId: number; startX: number; startY: number; origin: Point; moved: boolean };
type PanelBubble = { kind: PanelKind; visible: boolean; onOpen: () => void };

const SIZE = 52;
const MARGIN = 8;
const STORAGE_KEY = 'aew:site-panel-bubble-positions';

function clamp(point: Point, width: number, height: number): Point {
  return {
    x: Math.max(MARGIN, Math.min(width - SIZE - MARGIN, point.x)),
    y: Math.max(MARGIN, Math.min(height - SIZE - MARGIN, point.y)),
  };
}

function readPositions(): Record<PanelKind, Point | null> {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Record<PanelKind, Point>>;
    const valid = (point: Point | undefined): point is Point =>
      !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
    return {
      assistant: valid(value.assistant) ? value.assistant : null,
      browser: valid(value.browser) ? value.browser : null,
    };
  } catch {
    return { assistant: null, browser: null };
  }
}

export function SitePanelBubbles({ bubbles }: { bubbles: PanelBubble[] }) {
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 1024 : window.innerWidth,
    height: typeof window === 'undefined' ? 768 : window.innerHeight,
  }));
  const [positions, setPositions] = useState(readPositions);
  const [drag, setDrag] = useState<{ kind: PanelKind; point: Point } | null>(null);
  const dragRef = useRef<(DragState & { kind: PanelKind }) | null>(null);
  const ignoreClick = useRef(false);

  useEffect(() => {
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  const defaultPoint = (kind: PanelKind, index: number) => clamp({
    x: viewport.width - SIZE - MARGIN,
    y: Math.max(MARGIN, Math.round(viewport.height * 0.46) + index * (SIZE + 10) - SIZE / 2),
  }, viewport.width, viewport.height);
  const pointFor = (kind: PanelKind, index: number) =>
    clamp(drag?.kind === kind ? drag.point : positions[kind] ?? defaultPoint(kind, index), viewport.width, viewport.height);

  const startDrag = (kind: PanelKind, event: ReactPointerEvent<HTMLButtonElement>, origin: Point) => {
    if (event.button > 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      kind, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, origin, moved: false,
    };
  };
  const moveDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (!current.moved && Math.hypot(dx, dy) < 7) return;
    current.moved = true;
    const point = clamp({ x: current.origin.x + dx, y: current.origin.y + dy }, viewport.width, viewport.height);
    setDrag({ kind: current.kind, point });
  };
  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!current.moved || !drag) return;
    const next = clamp(drag.kind === current.kind ? drag.point : current.origin, viewport.width, viewport.height);
    setPositions((previous) => {
      const updated = { ...previous, [current.kind]: next };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)); } catch { /* Position persistence is optional. */ }
      return updated;
    });
    setDrag(null);
    ignoreClick.current = true;
    window.setTimeout(() => { ignoreClick.current = false; }, 0);
  };

  return (
    <>
      {bubbles.filter((bubble) => bubble.visible).map((bubble) => {
        const index = bubbles.filter((item) => item.visible).findIndex((item) => item.kind === bubble.kind);
        const point = pointFor(bubble.kind, index);
        const assistant = bubble.kind === 'assistant';
        const label = assistant ? 'المساعد' : 'المتصفح';
        const Icon = assistant ? Sparkles : Globe2;
        return (
          <button
            key={bubble.kind}
            type="button"
            data-testid={`site-panel-bubble-${bubble.kind}`}
            aria-label={`استعادة ${label}`}
            title={`${label} · اسحب لنقل الفقاعة`}
            onPointerDown={(event) => startDrag(bubble.kind, event, point)}
            onPointerMove={moveDrag}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onClick={() => {
              if (ignoreClick.current) return;
              bubble.onOpen();
            }}
            className="fixed z-[160] grid size-[52px] touch-none place-items-center rounded-full border border-[hsl(var(--gold)/.55)] bg-[hsl(221_46%_8%/.96)] text-[hsl(var(--petrol))] shadow-xl backdrop-blur-sm"
            style={{ left: point.x, top: point.y }}
          >
            <Icon aria-hidden="true" className="size-6" />
          </button>
        );
      })}
    </>
  );
}
