import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { BookOpen, Calculator, FileText, Trash2, X } from 'lucide-react';
import { readJSON, useSettings, writeJSON } from '@/lib/settings';
import { cn } from '@/lib/utils';
import type { CalculatorTheme } from '@/lib/calculator-theme';
import { clampFloatingBubblePosition, floatingBubblesShouldGroup } from '@/lib/floating-bubble-layout.mjs';
import { ConfirmDialog } from '@/components/dialogs';

export type FloatingBubbleId = 'calculator' | `pdf:${string}`;
export type FloatingBubbleKind = 'calculator' | 'pdf';
export type FloatingBubbleRegistration = {
  id: FloatingBubbleId;
  kind: FloatingBubbleKind;
  label: string;
  visible: boolean;
  onOpen: () => void;
  onDismiss?: () => void | Promise<void>;
  visualTheme?: CalculatorTheme;
  thumbnail?: string | null;
};

type Point = { x: number; y: number };
type BubbleLayout = {
  positions: Partial<Record<FloatingBubbleId, Point>>;
  grouped: boolean;
  groupPosition: Point | null;
  legacyPdfPosition: Point | null;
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
  const savedPositions = saved.positions as (Partial<Record<FloatingBubbleId, Point>> & { pdf?: Point }) | undefined;
  const positions: Partial<Record<FloatingBubbleId, Point>> = {};
  for (const [id, value] of Object.entries(savedPositions ?? {})) {
    if ((id === 'calculator' || id.startsWith('pdf:')) && normalizePoint(value)) {
      positions[id as FloatingBubbleId] = normalizePoint(value)!;
    }
  }
  return {
    positions,
    grouped: saved.grouped === true,
    groupPosition: normalizePoint(saved.groupPosition),
    legacyPdfPosition: normalizePoint(savedPositions?.pdf),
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
  const [pendingDismiss, setPendingDismiss] = useState<FloatingBubbleRegistration[] | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const ignoreClickRef = useRef(false);
  const { t } = useSettings();

  const register = useCallback((bubble: FloatingBubbleRegistration) => {
    setBubbles((current) => {
      const existing = current[bubble.id];
      if (existing?.kind === bubble.kind && existing.label === bubble.label
        && existing.visible === bubble.visible && existing.onOpen === bubble.onOpen
        && existing.onDismiss === bubble.onDismiss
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
  const isGrouped = layout.grouped && visibleBubbles.length > 1;

  useEffect(() => writeJSON(LAYOUT_KEY, layout), [layout]);
  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const clamp = useCallback((point: Point): Point =>
    clampFloatingBubblePosition(point, viewport, BUBBLE_SIZE, 8), [viewport]);
  const defaultPosition = useCallback((id: FloatingBubbleId): Point => {
    if (id === 'calculator') return clamp({ x: 8, y: viewport.height - BUBBLE_SIZE - 22 });
    const pdfIndex = Math.max(0, visibleBubbles.filter((bubble) => bubble.kind === 'pdf').findIndex((bubble) => bubble.id === id));
    return clamp({
      x: viewport.width - BUBBLE_SIZE - 16 - Math.floor(pdfIndex / 4) * (BUBBLE_SIZE + 6),
      y: viewport.height - BUBBLE_SIZE - 22 - (pdfIndex % 4) * (BUBBLE_SIZE + 6),
    });
  }, [clamp, viewport.height, viewport.width, visibleBubbles]);
  const positionFor = useCallback((id: FloatingBubbleId): Point => {
    if (layout.grouped && layout.groupPosition) return clamp(layout.groupPosition);
    const firstPdfId = visibleBubbles.find((bubble) => bubble.kind === 'pdf')?.id;
    const stored = layout.positions[id] ?? (id === firstPdfId ? layout.legacyPdfPosition ?? undefined : undefined);
    return clamp(stored ?? defaultPosition(id));
  }, [clamp, defaultPosition, layout.groupPosition, layout.grouped, layout.legacyPdfPosition, layout.positions, visibleBubbles]);

  const trashBounds = {
    left: Math.max(8, (viewport.width - 160) / 2),
    top: Math.max(8, viewport.height - 88),
    width: Math.min(160, viewport.width - 16),
    height: 72,
  };
  const isOverTrash = (point: Point) => {
    const centerX = point.x + BUBBLE_SIZE / 2;
    const centerY = point.y + BUBBLE_SIZE / 2;
    return centerX >= trashBounds.left && centerX <= trashBounds.left + trashBounds.width
      && centerY >= trashBounds.top && centerY <= trashBounds.top + trashBounds.height;
  };
  const dragOverTrash = dragPosition ? isOverTrash(dragPosition) : false;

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
    if (isOverTrash(finalPosition)) {
      const dismissTargets = drag.id === 'group'
        ? visibleBubbles
        : [bubbles[drag.id as FloatingBubbleId]].filter((bubble): bubble is FloatingBubbleRegistration => !!bubble);
      setDragPosition(null);
      setMergeTargetId(null);
      ignoreClickRef.current = true;
      window.setTimeout(() => { ignoreClickRef.current = false; }, 0);
      if (drag.id === 'group') {
        setPendingDismiss(dismissTargets);
      } else {
        const bubble = dismissTargets[0];
        if (bubble?.onDismiss) void bubble.onDismiss();
      }
      return;
    }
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
  const confirmGroupDismissal = async () => {
    const targets = pendingDismiss;
    if (!targets?.length) return;
    setPendingDismiss(null);
    setExpanded(false);
    setLayout((current) => {
      const positions = { ...current.positions };
      for (const bubble of targets) delete positions[bubble.id];
      return { ...current, positions, grouped: false, groupPosition: null };
    });
    for (const bubble of targets) await bubble.onDismiss?.();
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
              {visibleBubbles.slice(0, 2).map((bubble, index) => {
                const Icon = bubble.kind === 'calculator' ? Calculator : BookOpen;
                return <Icon key={bubble.id} className={cn(
                  'absolute size-[18px] rounded-full bg-[hsl(221_46%_8%)] p-0.5',
                  index === 0 ? 'left-0 top-0' : 'bottom-0 right-0',
                )} />;
              })}
            </span>
            <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[hsl(var(--gold))] text-[9px] font-bold text-black">{visibleBubbles.length}</span>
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
                    const positions = { ...current.positions };
                    visibleBubbles.forEach((bubble, index) => {
                      const offsetX = (index % 2) * (BUBBLE_SIZE + 6);
                      const offsetY = Math.floor(index / 2) * (BUBBLE_SIZE + 6);
                      positions[bubble.id] = clampFloatingBubblePosition(
                        { x: point.x + offsetX, y: point.y + offsetY },
                        viewport, BUBBLE_SIZE, 8,
                      );
                    });
                    return {
                      ...current,
                      grouped: false,
                      groupPosition: null,
                      positions,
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
      {dragPosition && (
        <div
          data-testid="floating-bubble-trash-drop-zone"
          data-trash-active={dragOverTrash ? 'true' : 'false'}
          aria-hidden="true"
          className={cn(
            'pointer-events-none fixed z-[120] flex flex-col items-center justify-center gap-1 rounded-2xl border px-4 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md transition-all',
            dragOverTrash
              ? 'scale-110 border-destructive bg-destructive text-destructive-foreground'
              : 'border-border/60 bg-[hsl(221_46%_8%/.68)] text-muted-foreground',
          )}
          style={{ left: trashBounds.left, top: trashBounds.top, width: trashBounds.width, height: trashBounds.height }}
        >
          <Trash2 className="size-5" />
          <span>{dragOverTrash ? t('أفلت للإغلاق', 'Release to close') : t('اسحب هنا للإغلاق', 'Drag here to close')}</span>
        </div>
      )}
      <ConfirmDialog
        open={!!pendingDismiss}
        onOpenChange={(open) => { if (!open) setPendingDismiss(null); }}
        title={t('تأكيد إغلاق العناصر المطوية', 'Confirm closing collapsed items')}
        description={t(
          `سيتم إغلاق ${pendingDismiss?.length ?? 0} من العناصر المطوية فقط، ولن تُحذف ملفات المكتبة أو التعليقات. هل تريد المتابعة؟`,
          `This closes ${pendingDismiss?.length ?? 0} collapsed items only. Library files and annotations will not be deleted. Continue?`,
        )}
        confirmLabel={t('إغلاق العناصر', 'Close items')}
        onConfirm={() => { void confirmGroupDismissal(); }}
      />
    </CONTEXT.Provider>
  );
}

export function useFloatingBubble(bubble: FloatingBubbleRegistration) {
  const bubbles = useMemo(() => [bubble], [bubble]);
  useFloatingBubbles(bubbles);
}

export function useFloatingBubbles(bubbles: FloatingBubbleRegistration[]) {
  const context = useContext(CONTEXT);
  if (!context) throw new Error('FloatingBubbleProvider missing');
  useEffect(() => {
    for (const bubble of bubbles) context.register(bubble);
    return () => { for (const bubble of bubbles) context.unregister(bubble.id); };
  }, [context, bubbles]);
}
