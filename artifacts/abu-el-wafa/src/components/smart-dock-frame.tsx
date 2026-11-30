import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type KeyboardEvent } from 'react';
import { ArrowLeftRight, Grip, Maximize2, Minimize2, PanelTopClose, PanelTopOpen } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import { shouldStartToolbarPan, toolbarPanPosition, toolbarWheelDelta } from '@/lib/toolbar-scroll';
import { toolbarBottomObstructionOffset } from '@/lib/toolbar-position';

export type SmartDockEdge = 'top' | 'bottom' | 'left' | 'right';
export type SmartDockState = 'expanded' | 'compact' | 'collapsed';
export type SmartDockSize = 'small' | 'medium' | 'large';

export interface SmartDockFrameProps {
  theme: 'dark' | 'light';
  edge: SmartDockEdge;
  position: { x: number; y: number };
  state: SmartDockState;
  autoHide: boolean;
  locked: boolean;
  opacity: number;
  size: SmartDockSize;
  spacing: number;
  iconSize: number;
  topInset?: number;
  avoidBottomControls?: boolean;
  children: ReactNode;
  onDock?: (edge: SmartDockEdge, x: number, y: number) => void;
  onMove?: (x: number, y: number) => void;
  onState?: (state: SmartDockState) => void;
  onReveal?: () => void;
}

type Position = { x: number; y: number };
type Drag = { pointerId: number; offsetX: number; offsetY: number };
type Pan = { pointerId: number; startX: number; startScrollLeft: number; direction: 'ltr' | 'rtl'; dragging: boolean };

const EDGES: SmartDockEdge[] = ['top', 'right', 'bottom', 'left'];

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function edgeStyle(edge: SmartDockEdge, topInset = 0): CSSProperties {
  if (edge === 'top') return { top: topInset, left: '50%', transform: 'translateX(-50%)' };
  if (edge === 'bottom') return { bottom: 0, left: '50%', transform: 'translateX(-50%)' };
  if (edge === 'left') return { left: 0, top: '50%', transform: 'translateY(-50%)' };
  return { right: 0, top: '50%', transform: 'translateY(-50%)' };
}

/**
 * A presentational, overlay-only dock shell. Child controls own their menus and
 * interaction lifetime; this frame never dismisses or intercepts them.
 */
export function SmartDockFrame({
  theme,
  edge,
  position,
  state,
  autoHide,
  locked,
  opacity,
  size,
  spacing,
  iconSize,
  topInset = 0,
  avoidBottomControls = false,
  children,
  onDock,
  onMove,
  onState,
  onReveal,
}: SmartDockFrameProps) {
  const { t } = useSettings();
  const frameRef = useRef<HTMLDivElement>(null);
  const gripRef = useRef<HTMLButtonElement>(null);
  const childrenRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const panRef = useRef<Pan | null>(null);
  const panCleanupRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);
  const [dragPosition, setDragPosition] = useState<Position | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scrollDragging, setScrollDragging] = useState(false);
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false);
  const [bottomObstructionOffset, setBottomObstructionOffset] = useState(0);
  const [penHoveredControl, setPenHoveredControl] = useState<string | null>(null);
  const bottomObstructionOffsetRef = useRef(0);
  const isVertical = edge === 'left' || edge === 'right';
  const alpha = clamp(Number.isFinite(opacity) ? opacity : 100, 0, 100) / 100;
  const safeTop = Math.max(0, Number.isFinite(topInset) ? topInset : 0);
  const savedVerticalTop = safeTop > 0
    ? `max(${safeTop}px, min(${position.y}px, calc(100dvh - 100%)))`
    : `min(${position.y}px, calc(100dvh - 100%))`;
  const savedEdgeStyle: CSSProperties = edge === 'top' && position.x > 0
    ? { top: safeTop, left: `min(${position.x}px, calc(100vw - 100%))`, transform: 'none' }
    : edge === 'bottom' && position.x > 0
      ? { bottom: 0, left: `min(${position.x}px, calc(100vw - 100%))`, transform: 'none' }
      : (edge === 'left' || edge === 'right') && position.y > 0
        ? { [edge]: 0, top: savedVerticalTop, transform: 'none' }
        : edgeStyle(edge, safeTop);
  const dockStyle: CSSProperties = {
    '--dock-alpha': alpha,
    '--dock-gap': `${Math.max(0, spacing)}px`,
    '--dock-icon-size': `${Math.max(12, iconSize)}px`,
    '--dock-tools-window': `${Math.ceil((Math.max(12, iconSize) + Math.max(0, spacing)) * 8 + 12)}px`,
    '--dock-pad': state === 'compact' ? '2px' : size === 'large' ? '4px' : '3px',
    '--dock-radius': size === 'large' ? '12px' : '10px',
    '--dock-control-scale': state === 'compact' ? 0.88 : size === 'small' ? 0.94 : size === 'large' ? 1.08 : 1,
    ...(dragPosition
      ? { left: dragPosition.x, top: dragPosition.y, transform: 'none' }
      : savedEdgeStyle),
    ...(!dragPosition && edge === 'bottom' && bottomObstructionOffset > 0
      ? { bottom: bottomObstructionOffset }
      : {}),
  } as CSSProperties;
  const markPenHover = (id: string, event: PointerEvent<HTMLButtonElement>) => {
    setPenHoveredControl(event.pointerType === 'pen' && event.buttons === 0 ? id : null);
  };
  const penHoverProps = (id: string) => ({
    'data-pen-hovered': penHoveredControl === id ? 'true' : undefined,
    onPointerEnter: (event: PointerEvent<HTMLButtonElement>) => markPenHover(id, event),
    onPointerMove: (event: PointerEvent<HTMLButtonElement>) => markPenHover(id, event),
    onPointerLeave: () => setPenHoveredControl((current) => current === id ? null : current),
  });

  useEffect(() => {
    // The parent remains the source of truth for docking; clear an intermediate
    // free-drag position when it accepts a new edge.
    setDragPosition(null);
  }, [edge]);
  useEffect(() => () => panCleanupRef.current?.(), []);

  useEffect(() => {
    const frame = frameRef.current;
    const controls = avoidBottomControls
      ? document.querySelector<HTMLElement>('[data-testid="fullscreen-reader-controls"]')
      : null;
    const updateOffset = () => {
      if (!frame || !avoidBottomControls || edge !== 'bottom' || dragging || !controls) {
        bottomObstructionOffsetRef.current = 0;
        setBottomObstructionOffset((current) => current === 0 ? current : 0);
        return;
      }
      const offset = toolbarBottomObstructionOffset({
        toolbar: frame.getBoundingClientRect(),
        obstruction: controls.getBoundingClientRect(),
        currentOffset: bottomObstructionOffsetRef.current,
        gap: 12,
        safeTop: safeTop + 8,
      });
      if (Math.abs(offset - bottomObstructionOffsetRef.current) < 1) return;
      bottomObstructionOffsetRef.current = offset;
      setBottomObstructionOffset(offset);
    };

    updateOffset();
    if (!frame || !controls || !avoidBottomControls || edge !== 'bottom') return;
    const resizeObserver = new ResizeObserver(updateOffset);
    resizeObserver.observe(frame);
    resizeObserver.observe(controls);
    window.addEventListener('resize', updateOffset);
    window.visualViewport?.addEventListener('resize', updateOffset);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateOffset);
      window.visualViewport?.removeEventListener('resize', updateOffset);
    };
  }, [avoidBottomControls, dragging, edge, safeTop]);

  const updateHorizontalOverflow = useCallback(() => {
    const viewport = childrenRef.current;
    setHasHorizontalOverflow(Boolean(
      !isVertical && viewport && viewport.scrollWidth > viewport.clientWidth + 1,
    ));
  }, [isVertical]);

  useEffect(() => {
    const viewport = childrenRef.current;
    if (!viewport || isVertical) {
      setHasHorizontalOverflow(false);
      return;
    }
    updateHorizontalOverflow();
    const resizeObserver = new ResizeObserver(updateHorizontalOverflow);
    resizeObserver.observe(viewport);
    for (const child of Array.from(viewport.children)) resizeObserver.observe(child);
    const mutationObserver = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (node instanceof Element) resizeObserver.observe(node);
        }
      }
      updateHorizontalOverflow();
    });
    mutationObserver.observe(viewport, { childList: true });
    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [isVertical, updateHorizontalOverflow]);

  const onChildrenPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const isFormControl = Boolean(target?.closest('input, select, textarea, [contenteditable="true"], [data-toolbar-no-pan]'));
    const viewport = event.currentTarget;
    if (isVertical || viewport.scrollWidth <= viewport.clientWidth + 1 || !shouldStartToolbarPan({
      pointerType: event.pointerType,
      button: event.button,
      isPrimary: event.isPrimary,
      isInteractiveTarget: isFormControl,
      allowInteractiveTargets: true,
      allowTouch: true,
    })) return;
    suppressClickRef.current = false;
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: viewport.scrollLeft,
      direction: getComputedStyle(viewport).direction === 'rtl' ? 'rtl' : 'ltr',
      dragging: false,
    };

    const move = (nativeEvent: globalThis.PointerEvent) => {
      const pan = panRef.current;
      const current = childrenRef.current;
      if (!pan || pan.pointerId !== nativeEvent.pointerId || !current) return;
      const next = toolbarPanPosition({
        startX: pan.startX,
        currentX: nativeEvent.clientX,
        startScrollLeft: pan.startScrollLeft,
        direction: pan.direction,
        threshold: 6,
        alreadyDragging: pan.dragging,
      });
      if (!next.dragging) return;
      if (!pan.dragging) {
        pan.dragging = true;
        setScrollDragging(true);
      }
      current.scrollLeft = next.scrollLeft;
      nativeEvent.preventDefault();
      nativeEvent.stopPropagation();
    };
    const finish = (nativeEvent: globalThis.PointerEvent) => {
      const pan = panRef.current;
      if (!pan || pan.pointerId !== nativeEvent.pointerId) return;
      if (pan.dragging) {
        suppressClickRef.current = true;
        window.setTimeout(() => { suppressClickRef.current = false; }, 500);
        nativeEvent.preventDefault();
        nativeEvent.stopPropagation();
      }
      panRef.current = null;
      setScrollDragging(false);
      panCleanupRef.current?.();
      panCleanupRef.current = null;
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', finish, true);
    };
    panCleanupRef.current?.();
    panCleanupRef.current = cleanup;
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', finish, true);
  };

  const onChildrenClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const onChildrenWheel = useCallback((event: globalThis.WheelEvent) => {
    const viewport = childrenRef.current;
    if (!viewport) return;
    if (isVertical || viewport.scrollWidth <= viewport.clientWidth + 1) return;
    const rawDelta = toolbarWheelDelta({
      deltaX: event.deltaX,
      deltaY: event.deltaY,
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
    });
    if (rawDelta === null) return;
    const unitScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientWidth : 1;
    const delta = rawDelta * unitScale;
    const isRtl = getComputedStyle(viewport).direction === 'rtl';
    const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const minScroll = isRtl ? -maxScroll : 0;
    const maxScrollLeft = isRtl ? 0 : maxScroll;
    const nextScrollLeft = Math.max(
      minScroll,
      Math.min(maxScrollLeft, viewport.scrollLeft + (isRtl ? -delta : delta)),
    );
    if (nextScrollLeft === viewport.scrollLeft) return;
    viewport.scrollLeft = nextScrollLeft;
    event.preventDefault();
    event.stopPropagation();
  }, [isVertical]);
  useEffect(() => {
    if (isVertical) return;
    const viewport = childrenRef.current;
    if (!viewport) return;
    viewport.addEventListener('wheel', onChildrenWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onChildrenWheel);
  }, [isVertical, onChildrenWheel]);

  const currentRect = () => frameRef.current?.getBoundingClientRect();

  const startDrag = (event: PointerEvent<HTMLButtonElement>) => {
    setPenHoveredControl(null);
    if (locked || state === 'collapsed' || event.button !== 0) return;
    const rect = currentRect();
    if (!rect) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
    setDragPosition({ x: rect.left, y: rect.top });
    setDragging(true);
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    markPenHover('grip', event);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = currentRect();
    if (!rect) return;
    const x = clamp(event.clientX - drag.offsetX, 0, window.innerWidth - rect.width);
    const y = clamp(event.clientY - drag.offsetY, safeTop, window.innerHeight - rect.height);
    setDragPosition({ x, y });
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    markPenHover('grip', event);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = currentRect();
    dragRef.current = null;
    setDragging(false);
    if (!rect) return;

    const distances = [
      { edge: 'top' as const, distance: Math.max(0, rect.top - safeTop) },
      { edge: 'right' as const, distance: window.innerWidth - rect.right },
      { edge: 'bottom' as const, distance: window.innerHeight - rect.bottom },
      { edge: 'left' as const, distance: rect.left },
    ];
    const nearest = distances.reduce((best, item) => item.distance < best.distance ? item : best);
    const x = nearest.edge === 'left' ? 0 : nearest.edge === 'right' ? window.innerWidth - rect.width : clamp(rect.left, 0, window.innerWidth - rect.width);
    const y = nearest.edge === 'top' ? safeTop : nearest.edge === 'bottom'
      ? window.innerHeight - rect.height
      : clamp(rect.top, safeTop, window.innerHeight - rect.height);
    setDragPosition({ x, y });
    onDock?.(nearest.edge, x, y);
  };

  const cancelDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    setDragPosition(null);
  };

  const snapTo = (nextEdge: SmartDockEdge) => {
    const rect = currentRect();
    const x = nextEdge === 'left' ? 0 : nextEdge === 'right' ? Math.max(0, window.innerWidth - (rect?.width ?? 0)) : Math.max(0, rect?.left ?? 0);
    const y = nextEdge === 'top' ? safeTop : nextEdge === 'bottom'
      ? Math.max(0, window.innerHeight - (rect?.height ?? 0))
      : safeTop > 0
        ? clamp(rect?.top ?? safeTop, safeTop, window.innerHeight - (rect?.height ?? 0))
        : Math.max(0, rect?.top ?? 0);
    setDragPosition({ x, y });
    onDock?.(nextEdge, x, y);
  };

  const onGripKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (locked || state === 'collapsed') return;
    const rect = currentRect();
    if (!rect) return;
    const step = event.shiftKey ? 32 : 12;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const next = EDGES[(EDGES.indexOf(edge) + 1) % EDGES.length];
      snapTo(next);
      return;
    }
    const deltas: Record<string, Position> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const delta = deltas[event.key];
    if (!delta) return;
    event.preventDefault();
    const x = clamp(rect.left + delta.x, 0, window.innerWidth - rect.width);
    const y = clamp(rect.top + delta.y, safeTop, window.innerHeight - rect.height);
    setDragPosition({ x, y });
    onMove?.(x, y);
  };

  const reveal = () => {
    onReveal?.();
    onState?.('expanded');
  };

  const setExpandedState = () => onState?.(state === 'expanded' ? 'compact' : 'expanded');

  const frameContent = state === 'collapsed' ? (
    <button
      type="button"
      className="smart-dock-reveal"
      data-testid="smart-dock-reveal"
      {...penHoverProps('reveal')}
        aria-label={t('إظهار شريط الأدوات', 'Reveal annotation dock')}
        title={t('إظهار الشريط', 'Reveal dock')}
      onClick={reveal}
    >
      <PanelTopOpen aria-hidden="true" />
      <span className="smart-dock-reveal-mark" />
    </button>
  ) : (
    <>
      <button
        ref={gripRef}
        type="button"
        className="smart-dock-grip"
        data-testid="smart-dock-grip"
        {...penHoverProps('grip')}
        aria-label={locked ? t('موضع الشريط مقفول', 'Dock is locked') : t('اسحب لتحريك الشريط أو استخدم الأسهم، ثم Enter للتثبيت على الحافة', 'Move annotation dock with arrows; Enter snaps to the next edge')}
        aria-disabled={locked}
        title={locked ? t('موضع الشريط مقفول', 'Dock locked') : t('اسحب للتحريك · Enter للتثبيت', 'Drag to move · Enter to snap')}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        onKeyDown={onGripKeyDown}
      >
        <Grip aria-hidden="true" />
      </button>
      <div
        ref={childrenRef}
        className={`smart-dock-children${!isVertical ? ' is-horizontal-scroll' : ''}${scrollDragging ? ' is-panning' : ''}`}
        data-testid="smart-dock-children"
        data-horizontal-scroll={!isVertical ? 'true' : 'false'}
        data-overflowing={hasHorizontalOverflow ? 'true' : 'false'}
        data-panning={scrollDragging ? 'true' : 'false'}
        aria-label={!isVertical ? t('اسحب أو مرّر أفقيًا للوصول إلى بقية الأدوات', 'Drag or scroll horizontally to reach more tools') : undefined}
        onPointerDown={onChildrenPointerDown}
        onClickCapture={onChildrenClickCapture}
      >
        {children}
      </div>
      {!isVertical && hasHorizontalOverflow && (
        <span className="smart-dock-scroll-hint" aria-hidden="true">
          <ArrowLeftRight />
        </span>
      )}
      <span className="smart-dock-divider" aria-hidden="true" />
      <div className="smart-dock-frame-actions">
        <button
          type="button"
          className="smart-dock-action"
          data-testid="smart-dock-toggle-size"
          {...penHoverProps('size')}
          onPointerDown={() => setPenHoveredControl(null)}
          aria-label={state === 'expanded' ? t('طي الشريط للوضع المدمج', 'Use compact dock') : t('توسيع الشريط', 'Expand dock')}
          title={state === 'expanded' ? t('وضع مدمج', 'Compact dock') : t('توسيع', 'Expand dock')}
          onClick={setExpandedState}
        >
          {state === 'expanded' ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="smart-dock-action smart-dock-collapse"
          data-testid="smart-dock-collapse"
          {...penHoverProps('collapse')}
          onPointerDown={() => setPenHoveredControl(null)}
          aria-label={t('إخفاء الشريط وإظهار المقبض', 'Collapse dock')}
          title={t('طي الشريط', 'Collapse dock')}
          onClick={() => onState?.('collapsed')}
        >
          <PanelTopClose aria-hidden="true" />
        </button>
      </div>
    </>
  );

  return (
    <div
      ref={frameRef}
      className={`dark-fixed-surface smart-dock-frame${isVertical ? ' is-vertical' : ''}${dragging ? ' is-dragging' : ''}${state === 'compact' ? ' is-compact' : ''}${state === 'collapsed' ? ' is-collapsed' : ''}`}
      data-testid="smart-dock-frame"
      data-toolbar-theme={theme}
      data-edge={edge}
      data-state={state}
      data-auto-hide={autoHide ? 'true' : 'false'}
      data-locked={locked ? 'true' : 'false'}
      data-size={size}
      dir="rtl"
      style={dockStyle}
    >
      <style>{`
        .smart-dock-frame {
          position: fixed;
          z-index: 1200;
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: var(--dock-gap);
          padding: var(--dock-pad);
          max-width: calc(100vw - 12px);
          max-height: calc(100dvh - 12px);
          border: 1px solid hsl(190 24% 36% / .62);
          border-radius: var(--dock-radius);
          background: hsl(219 39% 11% / var(--dock-alpha));
          color: hsl(42 28% 92%);
          box-shadow: 0 6px 18px hsl(220 48% 3% / .32), inset 0 1px 0 hsl(0 0% 100% / .055);
          transform-origin: center;
          touch-action: auto;
          transition: opacity 120ms ease, border-color 120ms ease, box-shadow 120ms ease, bottom 140ms ease;
        }
        .smart-dock-frame.is-vertical { flex-direction: column; }
        .smart-dock-frame.is-dragging { cursor: grabbing; border-color: hsl(41 55% 57% / .85); }
        .smart-dock-grip, .smart-dock-action, .smart-dock-reveal {
          display: inline-flex;
          flex: 0 0 auto;
          align-items: center;
          justify-content: center;
          border: 1px solid transparent;
          padding: 0;
          color: hsl(41 44% 70%);
          background: transparent;
          cursor: pointer;
          touch-action: none;
          transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
        }
        .smart-dock-grip {
          width: 22px;
          height: 30px;
          border-radius: 7px;
          cursor: grab;
        }
        .smart-dock-frame.is-vertical .smart-dock-grip { width: 30px; height: 22px; }
        .smart-dock-grip:active { cursor: grabbing; }
        .smart-dock-grip svg { width: 14px; height: 14px; }
        .smart-dock-children {
          display: flex;
          flex: 0 1 auto;
          align-items: center;
          justify-content: center;
          flex-direction: row;
          flex-wrap: wrap;
          gap: var(--dock-gap);
          min-width: 0;
          zoom: var(--dock-control-scale);
          max-width: calc(100vw - 48px);
          max-height: calc(100dvh - 48px);
          overflow: visible;
        }
        .smart-dock-children.is-horizontal-scroll {
          flex-wrap: nowrap;
          justify-content: flex-start;
          overflow-x: auto;
          overflow-y: hidden;
          max-width: min(var(--dock-tools-window), calc(100vw - 112px));
          overscroll-behavior-x: contain;
          touch-action: none;
          user-select: none;
          cursor: grab;
          scrollbar-width: auto;
          scrollbar-color: hsl(41 62% 64% / .82) hsl(41 55% 57% / .12);
        }
        .smart-dock-children.is-horizontal-scroll.is-panning { cursor: grabbing; }
        .smart-dock-children.is-horizontal-scroll > * { flex: 0 0 auto; }
        .smart-dock-children.is-horizontal-scroll::-webkit-scrollbar { height: 4px; }
        .smart-dock-children.is-horizontal-scroll::-webkit-scrollbar-thumb {
          border-radius: 3px;
          background: hsl(41 62% 64% / .82);
        }
        .smart-dock-children.is-horizontal-scroll::-webkit-scrollbar-track {
          border-radius: 3px;
          background: hsl(41 55% 57% / .12);
        }
        .smart-dock-scroll-hint {
          display: inline-flex;
          flex: 0 0 auto;
          align-items: center;
          justify-content: center;
          width: 14px;
          height: 18px;
          color: hsl(41 62% 68% / .9);
          pointer-events: none;
        }
        .smart-dock-scroll-hint svg { width: 12px; height: 12px; }
        .smart-dock-frame.is-vertical .smart-dock-children { flex-flow: column wrap; }
        .smart-dock-frame.is-vertical .smart-dock-children { max-height: calc(100dvh - 48px); max-width: calc(100vw - 48px); }
        .smart-dock-children > * { flex: 0 0 auto; }
        .smart-dock-frame .toolbar-action { width: var(--dock-icon-size); height: var(--dock-icon-size); }
        .smart-dock-frame .smart-dock-3d-icon { width: calc(var(--dock-icon-size) * .92); height: calc(var(--dock-icon-size) * .92); object-fit: contain; pointer-events: none; }
        .smart-dock-frame .toolbar-action > svg { width: calc(var(--dock-icon-size) * .78); height: calc(var(--dock-icon-size) * .78); }
        .smart-dock-divider {
          display: block;
          flex: 0 0 auto;
          width: 1px;
          height: 20px;
          margin: 0 1px;
          background: hsl(190 24% 42% / .62);
        }
        .smart-dock-frame.is-vertical .smart-dock-divider { width: 20px; height: 1px; margin: 1px 0; }
        .smart-dock-frame-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 1px; }
        .smart-dock-frame.is-vertical .smart-dock-frame-actions { flex-direction: column; }
        .smart-dock-action { width: 28px; height: 28px; border-radius: 8px; }
        .smart-dock-action svg { width: 13px; height: 13px; }
        .smart-dock-reveal {
          position: relative;
          width: 34px;
          height: 10px;
          border-radius: 0 0 7px 7px;
          border-color: hsl(190 24% 36% / .72);
          border-top: 0;
          background: hsl(219 39% 11% / var(--dock-alpha));
        }
        .smart-dock-frame[data-edge="bottom"] .smart-dock-reveal { border-radius: 7px 7px 0 0; border-top: 1px solid hsl(190 24% 36% / .72); border-bottom: 0; }
        .smart-dock-frame.is-vertical .smart-dock-reveal { width: 10px; height: 34px; border-radius: 0 7px 7px 0; border: 1px solid hsl(190 24% 36% / .72); border-left: 0; }
        .smart-dock-frame[data-edge="right"].is-vertical .smart-dock-reveal { border-radius: 7px 0 0 7px; border: 1px solid hsl(190 24% 36% / .72); border-right: 0; }
        .smart-dock-reveal svg { display: none; }
        .smart-dock-reveal-mark { width: 12px; height: 2px; border-radius: 2px; background: hsl(41 55% 57% / .88); }
        @media (hover: hover) and (pointer: fine) {
          .smart-dock-frame button:hover { color: hsl(42 54% 82%); background-color: hsl(184 42% 28% / .36); border-color: hsl(41 50% 57% / .36); }
        }
        .smart-dock-frame button:focus-visible { outline: 2px solid hsl(41 60% 62%); outline-offset: 2px; }
        .smart-dock-frame button[aria-disabled="true"] { cursor: not-allowed; opacity: .55; }
        .smart-dock-frame.is-compact { --dock-gap: max(1px, calc(var(--dock-gap) * .65)); }
        .smart-dock-frame.is-compact .smart-dock-divider { height: 16px; }
        .smart-dock-frame.is-compact.is-vertical .smart-dock-divider { width: 16px; height: 1px; }
        .smart-dock-frame .smart-dock-config-divider {
          display: block; flex: 0 0 auto; width: 1px; height: 18px;
          margin: 0 1px; background: hsl(190 24% 42% / .62);
        }
        .smart-dock-frame.is-vertical .smart-dock-config-divider {
          width: 18px; height: 1px; margin: 1px 0;
        }
        .smart-dock-frame .smart-dock-config-divider.is-group {
          background: hsl(41 55% 57% / .72);
        }
        .smart-dock-frame[data-toolbar-theme="light"] {
          border-color: hsl(218 20% 70% / .84);
          background: hsl(42 33% 98% / var(--dock-alpha));
          color: hsl(220 40% 14%);
          box-shadow: 0 6px 18px hsl(220 40% 14% / .12), inset 0 1px 0 hsl(0 0% 100% / .82);
        }
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-grip,
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-action {
          color: hsl(220 35% 30%);
        }
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-divider,
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-config-divider {
          background: hsl(218 18% 72% / .82);
        }
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-config-divider.is-group {
          background: hsl(41 52% 48% / .78);
        }
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-scroll-hint {
          color: hsl(41 63% 38% / .92);
        }
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-children.is-horizontal-scroll {
          scrollbar-color: hsl(41 52% 45% / .78) hsl(41 40% 50% / .12);
        }
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-children.is-horizontal-scroll::-webkit-scrollbar-thumb {
          background: hsl(41 52% 45% / .78);
        }
        .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-reveal {
          border-color: hsl(218 20% 70% / .92);
          background: hsl(42 33% 98% / var(--dock-alpha));
        }
        @media (hover: hover) and (pointer: fine) {
          .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-frame-actions button:hover,
          .smart-dock-frame[data-toolbar-theme="light"] .smart-dock-grip:hover {
            color: hsl(184 64% 26%);
            background-color: hsl(184 45% 91%);
            border-color: hsl(184 45% 70%);
          }
        }
        @media (prefers-reduced-motion: reduce) { .smart-dock-frame, .smart-dock-frame button { transition: none; } }
      `}</style>
      {frameContent}
    </div>
  );
}

export default SmartDockFrame;
