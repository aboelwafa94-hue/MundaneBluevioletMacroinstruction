import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { rangeKeyValue, rangeValueAt, snapRangeValue, type RangeDirection } from '@/lib/capture-range';

/**
 * A slider that owns its pointer stream: pointerdown captures the pointer and moves
 * commit while the capture holds, the same pattern the colour square already uses.
 * Native <input type="range"> delegates the drag to the WebView, which drops and
 * re-anchors stylus drags on some Android/HarmonyOS runtimes; this control treats
 * pen, touch and mouse identically. Keyboard (arrows, PageUp/PageDown, Home/End)
 * and ARIA match the native control.
 */
export function CaptureRange({ value, min, max, step, onChange, testId, label, className = '', children, fillClassName, thumbClassName, hideThumb = false }: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  testId: string;
  label: string;
  className?: string;
  /** Background layers (track, gradient, wedge), rendered under the fill and thumb. */
  children?: ReactNode;
  /** When set, a fill bar of the chosen width is drawn from the inline start. */
  fillClassName?: string;
  thumbClassName?: string;
  hideThumb?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const [direction, setDirection] = useState<RangeDirection>('ltr');
  useLayoutEffect(() => {
    const el = trackRef.current;
    if (el) setDirection(getComputedStyle(el).direction === 'rtl' ? 'rtl' : 'ltr');
  }, []);
  const safe = snapRangeValue(min, max, step, value);
  const pct = max > min ? Math.max(0, Math.min(100, ((safe - min) / (max - min)) * 100)) : 0;
  const currentDirection = (): RangeDirection => {
    const el = trackRef.current;
    return el && getComputedStyle(el).direction === 'rtl' ? 'rtl' : 'ltr';
  };
  const valueAtClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return safe;
    return rangeValueAt(clientX, rect.left, rect.width, min, max, step, currentDirection());
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || activePointerRef.current !== null) return;
    activePointerRef.current = event.pointerId;
    try { trackRef.current?.setPointerCapture(event.pointerId); } catch { /* Synthetic pointers may not capture. */ }
    onChange(valueAtClientX(event.clientX));
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== event.pointerId) return;
    if (!trackRef.current?.hasPointerCapture(event.pointerId)) return;
    onChange(valueAtClientX(event.clientX));
  };
  const endPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current === event.pointerId) activePointerRef.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = rangeKeyValue(safe, min, max, step, event.key, currentDirection());
    if (next === null) return;
    event.preventDefault();
    onChange(next);
  };
  const thumbLeft = direction === 'rtl' ? 100 - pct : pct;
  return (
    <div ref={trackRef} role="slider" tabIndex={0} data-testid={testId} aria-label={label}
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={safe}
      className={cn('relative touch-none select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring', className)}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endPointer}
      onPointerCancel={endPointer} onKeyDown={onKeyDown}>
      {children}
      {fillClassName && (
        <span aria-hidden className={cn('pointer-events-none absolute', fillClassName)} style={{ insetInlineStart: 0, width: `${pct}%` }} />
      )}
      {!hideThumb && (
        <span aria-hidden
          className={cn('pointer-events-none absolute top-1/2 block size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/50 bg-background shadow', thumbClassName)}
          style={{ left: `${thumbLeft}%` }} />
      )}
    </div>
  );
}
