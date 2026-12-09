import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { BookOpen, Calculator, FileText, X } from 'lucide-react';
import { readJSON, writeJSON } from '@/lib/settings';
import { cn } from '@/lib/utils';
import type { CalculatorTheme } from '@/lib/calculator-theme';
import { clampFloatingBubblePosition, floatingBubblesShouldGroup, separateFloatingBubblePositions } from '@/lib/floating-bubble-layout.mjs';

export type FloatingBubbleId = 'calculator' | 'pdf';
export type FloatingBubbleKind = FloatingBubbleId;
export type FloatingBubbleRegistration = {
  id: FloatingBubbleId;
  kind: FloatingBubbleKind;
  label: string;
  visible: boolean;
  onOpen: () => void;
  visualTheme?: CalculatorTheme;
  thumbnail?: string | null;
};

type Point = { x: number; y: number };
type BubbleLayout = {
  positions: Partial<Record<FloatingBubbleId, Point>>;
  grouped: boolean;
  groupPosition: Point | null;
};
type DragState = {
  id: FloatingBubbleId | 'group';
  pointerId: number;
  startX: number;
  startY: number;
  origin: Point;
  moved: boolean;
};
type BubbleContextValue = {
  register: (bubble: FloatingBubbleRegistration) => void;
  unregister: (id: FloatingBubbleId) => void;
};

const LAYOUT_KEY = 'aew:floating-bubble-layout';
const BUBBLE_SIZE = 48;
const CONTEXT = createContext<BubbleContextValue | null>(null);
const MINI_CALCULATOR_KEYS = [
  'function', 'function', 'function', 'operator',
  'clear', 'function', 'number', 'operator',
  'number', 'number', 'number', 'operator',
  'number', 'number', 'number', 'equal',
] as const;

function readBubbleLayout(): BubbleLayout {
  const saved = readJSON<Partial<BubbleLayout>>(LAYOUT_KEY, {});
  const normalizePoint = (value: unknown): Point | null => {
    if (!value || typeof value !== 'object') return null;
    const point = value as Partial<Point>;
    return Number.isFinite(point.x) && Number.isFinite(point.y)
      ? { x: Math.round(point.x!), y: Math.round(point.y!) }
      : null;
  };
  return {
    positions: {
      ...(normalizePoint(saved.positions?.calculator) ? { calculator: normalizePoint(saved.positions?.calculator)! } : {}),
      ...(normalizePoint(saved.positions?.pdf) ? { pdf: normalizePoint(saved.positions?.pdf)! } : {}),
    },
    grouped: saved.grouped === true,
    groupPosition: normalizePoint(saved.groupPosition),
  };
}

function BubbleVisual({ bubble }: { bubble: FloatingBubbleRegistration }) {
  if (bubble.kind === 'pdf') return bubble.thumbnail
    ? <span aria-hidden="true" className="floating-mini-document-cover">
        <img src={bubble.thumbnail} alt="" draggable={false} />
      </span>
    : <BookOpen aria-hidden="true" className="size-7 text-[hsl(var(--gold))]" />;
  if (bubble.kind !== 'calculator') return <FileText aria-hidden="true" className="size-5 text-[hsl(var(--gold))]" />;
  return (
    <span aria-hidden="true" className="floating-bubble-visual">
      <span
        className="floating-mini-calculator"
        data-testid="floating-mini-calculator"
        data-calculator-theme={bubble.visualTheme ?? 'neutral'}
      >
        <span className="floating-mini-calculator-topline">
          <span className="floating-mini-calculator-brand-mark" />
          <span className="floating-mini-calculator-status-dots"><i /><i /><i /></span>
        </span>
        <span className="floating-mini-calculator-screen">
          <span className="floating-mini-calculator-mode">DEG</span>
          <span className="floating-mini-calculator-reading">123</span>
        </span>
        <span className="floating-mini-calculator-keys">
          {MINI_CALCULATOR_KEYS.map((kind, index) => (
            <span key={index} className={`floating-mini-calculator-key is-${kind}`} />
          ))}
        </span>
      </span>
    </span>
  );
}

export function FloatingBubbleProvider({ children }: { children: ReactNode }) {
  const [bubbles, setBubbles] = useState<Partial<Record<FloatingBubbleId, FloatingBubbleRegistration>>>({});
  const [layout, setLayout] = useState<BubbleLayout>(readBubbleLayout);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 1024 : window.innerWidth,
    height: typeof window === 'undefined' ? 768 : window.innerHeight,
  }));
  const [expanded, setExpanded] = useState(false);
  const [dragPosition, setDragPosition] = useState<Point | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState<FloatingBubbleId | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const ignoreClickRef = useRef(false);

  const register = useCallback((bubble: FloatingBubbleRegistration) => {
    setBubbles((current) => {
      const existing = current[bubble.id];
      if (existing?.kind === bubble.kind && existing.label === bubble.label
        && existing.visible === bubble.visible && existing.onOpen === bubble.onOpen
        && existing.visualTheme === bubble.visualTheme && existing.thumbnail === bubble.thumbnail) return current;
      return { ...current, [bubble.id]: bubble };
    });
  }, []);
  const unregister = useCallback((id: FloatingBubbleId) => {
    setBubbles((current) => {
      if (!current[id]) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);
  const context = useMemo(() => ({ register, unregister }), [register, unregister]);
  const visibleBubbles = useMemo(
    () => (Object.values(bubbles).filter((bubble): bubble is FloatingBubbleRegistration => !!bubble?.visible)),
    [bubbles],
  );
  const isGrouped = layout.grouped && visibleBubbles.length === 2;

  useEffect(() => writeJSON(LAYOUT_KEY, layout), [layout]);
  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const clamp = useCallback((point: Point): Point =>
    clampFloatingBubblePosition(point, viewport, BUBBLE_SIZE, 8), [viewport]);
  const defaultPosition = useCallback((id: FloatingBubbleId): Point => clamp({
    x: id === 'calculator' ? 8 : viewport.width - BUBBLE_SIZE - 16,
    y: viewport.height - BUBBLE_SIZE - 22,
  }), [clamp, viewport.height, viewport.width]);
  const positionFor = useCallback((id: FloatingBubbleId): Point => {
    if (layout.grouped && layout.groupPosition) return clamp(layout.groupPosition);
    return clamp(layout.positions[id] ?? defaultPosition(id));
  }, [clamp, defaultPosition, layout.groupPosition, layout.grouped, layout.positions]);

  const startDrag = (id: FloatingBubbleId | 'group', event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button > 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const origin = id === 'group'
      ? clamp(layout.groupPosition ?? positionFor(visibleBubbles[0]?.id ?? 'calculator'))
      : positionFor(id);
    dragRef.current = {
      id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, origin, moved: false,
    };
  };
  const moveDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 7) return;
    drag.moved = true;
    const nextPosition = clamp({ x: drag.origin.x + dx, y: drag.origin.y + dy });
    setDragPosition(nextPosition);
    const other = drag.id === 'group' ? null : visibleBubbles.find((bubble) => bubble.id !== drag.id);
    const otherPosition = other ? positionFor(other.id) : null;
    setMergeTargetId(other && floatingBubblesShouldGroup(nextPosition, otherPosition, 58) ? other.id : null);
  };
  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved || !dragPosition) { setMergeTargetId(null); return; }
    const finalPosition = clamp(dragPosition);
    if (drag.id === 'group') {
      setLayout((current) => ({ ...current, groupPosition: finalPosition }));
    } else {
      const other = visibleBubbles.find((bubble) => bubble.id !== drag.id);
      const otherPosition = other ? positionFor(other.id) : null;
      const merge = floatingBubblesShouldGroup(finalPosition, otherPosition, 58);
      if (merge) {
        setLayout((current) => ({ ...current, grouped: true, groupPosition: finalPosition }));
        setExpanded(false);
      } else {
        setLayout((current) => ({
          ...current, positions: { ...current.positions, [drag.id as FloatingBubbleId]: finalPosition },
        }));
      }
    }
    setDragPosition(null);
    setMergeTargetId(null);
    ignoreClickRef.current = true;
    window.setTimeout(() => { ignoreClickRef.current = false; }, 0);
  };

  const restoreBubble = (bubble: FloatingBubbleRegistration) => {
    setExpanded(false);
    bubble.onOpen();
  };
  const groupedPosition = clamp(dragPosition ?? layout.groupPosition ?? positionFor(visibleBubbles[0]?.id ?? 'calculator'));
  const expandedLeft = Math.max(8, Math.min(viewport.width - 190, groupedPosition.x - 68));
  const expandedTop = Math.max(8, Math.min(viewport.height - 74, groupedPosition.y - 64));

  return (
    <CONTEXT.Provider value={context}>
      {children}
      {isGrouped ? (
        <>
          <button
            type="button"
            data-testid="floating-bubble-group"
            aria-label="الملفات والأدوات المطوية"
            aria-expanded={expanded}
            title="اضغط لاختيار أداة أو ملف"
            onPointerDown={(event) => startDrag('group', event)}
            onPointerMove={moveDrag}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onClick={() => {
              if (ignoreClickRef.current) return;
              setExpanded((value) => !value);
            }}
            className="theme-chrome fixed z-[100] grid size-12 touch-none place-items-center rounded-full border border-[hsl(var(--gold)/.65)] bg-[hsl(221_46%_8%/.94)] text-foreground shadow-xl backdrop-blur-sm"
            style={{ left: groupedPosition.x, top: groupedPosition.y }}
          >
            <span className="relative flex size-8 items-center justify-center">
              <Calculator className="absolute left-0 top-0 size-[18px] rounded-full bg-[hsl(221_46%_8%)] p-0.5" />
              <FileText className="absolute bottom-0 right-0 size-[18px] rounded-full bg-[hsl(221_46%_8%)] p-0.5" />
            </span>
            <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[hsl(var(--gold))] text-[9px] font-bold text-black">2</span>
          </button>
          {expanded && (
            <div
              data-testid="floating-bubble-group-menu"
              className="theme-chrome fixed z-[101] flex items-center gap-1.5 rounded-2xl border border-border bg-[hsl(221_46%_8%/.96)] p-2 text-foreground shadow-2xl backdrop-blur-md"
              style={{ left: expandedLeft, top: expandedTop }}
            >
              {visibleBubbles.map((bubble) => {
                return (
                  <button key={bubble.id} type="button" data-testid={`floating-bubble-open-${bubble.id}`}
                    onClick={() => restoreBubble(bubble)}
                    className="grid min-w-14 place-items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] hover:bg-secondary">
                    <span className="grid size-10 place-items-center rounded-full border border-border bg-secondary/70"><BubbleVisual bubble={bubble} /></span>
                    <span className="max-w-20 truncate">{bubble.label}</span>
                  </button>
                );
              })}
              <button type="button" data-testid="floating-bubble-ungroup" aria-label="فك تجميع الفقاعات"
                title="فك التجميع" onClick={() => {
                  setLayout((current) => {
                    const point = current.groupPosition ?? groupedPosition;
                    const first = visibleBubbles[0]?.id;
                    const second = visibleBubbles[1]?.id;
                    if (!first || !second) return { ...current, grouped: false };
                    const [firstPosition, secondPosition] = separateFloatingBubblePositions(point, viewport, BUBBLE_SIZE, 6, 8);
                    return {
                      ...current,
                      grouped: false,
                      positions: {
                        ...current.positions,
                        [first]: firstPosition,
                        [second]: secondPosition,
                      },
                    };
                  });
                  setExpanded(false);
                }}
                className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground">
                <X className="size-4" />
              </button>
            </div>
          )}
        </>
      ) : visibleBubbles.map((bubble) => {
        const point = dragRef.current?.id === bubble.id && dragPosition ? dragPosition : positionFor(bubble.id);
        const bubbleEdge = point.x + BUBBLE_SIZE / 2 < viewport.width / 2 ? 'left' : 'right';
        const dockedSide = point.x <= 32 ? 'left' : point.x + BUBBLE_SIZE >= viewport.width - 32 ? 'right' : 'false';
        const isCalculatorBubble = bubble.kind === 'calculator';
        const isPdfBubble = bubble.kind === 'pdf';
        const isEdgeBubble = isCalculatorBubble || isPdfBubble;
        return (
          <button key={bubble.id} type="button" data-testid={`floating-bubble-${bubble.id}`}
            data-bubble-kind={bubble.kind}
            data-bubble-edge={bubbleEdge}
            data-bubble-docked={dockedSide}
            data-bubble-merge-target={mergeTargetId === bubble.id ? 'true' : 'false'}
            aria-label={`استعادة ${bubble.label}`} title={`${bubble.label} · اسحب لنقل الفقاعة`}
            onPointerDown={(event) => startDrag(bubble.id, event)}
            onPointerMove={moveDrag}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onClick={() => {
              if (ignoreClickRef.current) return;
              restoreBubble(bubble);
            }}
            className={cn(
              'floating-bubble-button fixed z-[100] grid size-12 touch-none place-items-center rounded-full text-foreground',
              !isEdgeBubble && 'theme-chrome',
              isEdgeBubble
                ? 'overflow-visible border-transparent bg-transparent shadow-none'
                : 'overflow-hidden border border-[hsl(var(--gold)/.55)] bg-[hsl(221_46%_8%/.94)] shadow-xl backdrop-blur-sm transition-[box-shadow,transform] hover:scale-105 hover:shadow-2xl',
              mergeTargetId === bubble.id && (isEdgeBubble
                ? 'ring-4 ring-[hsl(var(--gold)/.35)]'
                : 'scale-110 ring-4 ring-[hsl(var(--gold)/.35)]'),
            )}
            style={{ left: point.x, top: point.y }}
          >
            <span className={cn(
              isCalculatorBubble && 'floating-bubble-shell-calculator',
              isPdfBubble && 'floating-bubble-shell-pdf',
            )}>
              <BubbleVisual bubble={bubble} />
            </span>
          </button>
        );
      })}
    </CONTEXT.Provider>
  );
}

export function useFloatingBubble(bubble: FloatingBubbleRegistration) {
  const context = useContext(CONTEXT);
  if (!context) throw new Error('FloatingBubbleProvider missing');
  useEffect(() => {
    context.register(bubble);
    return () => context.unregister(bubble.id);
  }, [context, bubble.id, bubble.kind, bubble.label, bubble.visible, bubble.onOpen, bubble.visualTheme, bubble.thumbnail]);
}
