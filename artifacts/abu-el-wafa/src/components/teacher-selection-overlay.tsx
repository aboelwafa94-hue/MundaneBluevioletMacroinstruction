import { useEffect, useRef, useState } from 'react';
import { canStartTeacherSelectionPointer, normalizeSelection, selectionBounds } from '@/lib/teacher-tools.mjs';

type SelectionShape = 'rectangle' | 'freehand';
interface Props {
  purpose: 'crop' | 'cover';
  pageWidth: number;
  pageHeight: number;
  rotation: number;
  allowTouch?: boolean;
  allowWindowsTabletFallback?: boolean;
  onComplete: (points: number[]) => void;
  onCancel: () => void;
}
interface ActiveSelection { pointerId: number; points: number[] }

function visualToPage(clientX: number, clientY: number, rect: DOMRect, pageWidth: number, pageHeight: number, rotation: number) {
  const u = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  const v = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
  switch (((rotation % 360) + 360) % 360) {
    case 90: return { x: v * pageWidth, y: (1 - u) * pageHeight };
    case 180: return { x: (1 - u) * pageWidth, y: (1 - v) * pageHeight };
    case 270: return { x: (1 - v) * pageWidth, y: u * pageHeight };
    default: return { x: u * pageWidth, y: v * pageHeight };
  }
}

export function TeacherSelectionOverlay({
  purpose, pageWidth, pageHeight, rotation, allowTouch = false, allowWindowsTabletFallback = false, onComplete, onCancel,
}: Props) {
  const [shape, setShape] = useState<SelectionShape>('rectangle');
  const [points, setPoints] = useState<number[]>([]);
  const active = useRef<ActiveSelection | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    // On Windows, some tablet drivers expose the active pen through the touch
    // pointer stream. Keep all page input inside this modal selection surface.
    if (allowTouch) {
      event.preventDefault();
      event.stopPropagation();
      if (!canStartTeacherSelectionPointer(event.pointerType, event.button, event.isPrimary, true, event.buttons, allowWindowsTabletFallback) || active.current) return;
    } else if (!canStartTeacherSelectionPointer(event.pointerType, event.button, event.isPrimary, false, event.buttons, allowWindowsTabletFallback) || active.current) {
      return;
    }
    event.preventDefault(); event.stopPropagation();
    const point = visualToPage(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), pageWidth, pageHeight, rotation);
    active.current = { pointerId: event.pointerId, points: [point.x, point.y] };
    setPoints([point.x, point.y]);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic pointer input may not support capture. */ }
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (active.current?.pointerId !== event.pointerId) return;
    event.preventDefault(); event.stopPropagation();
    const point = visualToPage(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), pageWidth, pageHeight, rotation);
    const current = active.current;
    if (shape === 'rectangle') current.points = [current.points[0], current.points[1], point.x, point.y];
    else if (Math.hypot(point.x - current.points[current.points.length - 2], point.y - current.points[current.points.length - 1]) > 1.5) {
      current.points = [...current.points, point.x, point.y];
    }
    setPoints(current.points);
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (active.current?.pointerId !== event.pointerId) return;
    event.preventDefault(); event.stopPropagation();
    const current = active.current;
    active.current = null;
    let polygon = current.points;
    if (shape === 'rectangle' && polygon.length >= 4) {
      const x1 = polygon[0], y1 = polygon[1], x2 = polygon[polygon.length - 2], y2 = polygon[polygon.length - 1];
      polygon = [x1, y1, x2, y1, x2, y2, x1, y2];
    } else if (shape === 'freehand' && polygon.length > 2400) {
      polygon = polygon.filter((_, index) => index % 6 < 2);
      polygon.push(current.points[current.points.length - 2], current.points[current.points.length - 1]);
    }
    const normalized = normalizeSelection(polygon, pageWidth, pageHeight, 16);
    if (!normalized || !selectionBounds(normalized.points)) { setPoints([]); return; }
    onComplete(normalized.points);
  };
  const onPointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    if (active.current?.pointerId !== event.pointerId) return;
    active.current = null;
    setPoints([]);
    // A canceled Windows tablet contact must not leave the transparent
    // selection layer covering the PDF with no active gesture.
    if (allowTouch) onCancel();
  };

  const currentBounds = selectionBounds(points);
  const previewPoints = shape === 'rectangle' && points.length >= 4 && currentBounds
    ? `${currentBounds.x},${currentBounds.y} ${currentBounds.x + currentBounds.w},${currentBounds.y} ${currentBounds.x + currentBounds.w},${currentBounds.y + currentBounds.h} ${currentBounds.x},${currentBounds.y + currentBounds.h}`
    : Array.from({ length: Math.floor(points.length / 2) }, (_, index) => `${points[index * 2]},${points[index * 2 + 1]}`).join(' ');

  return (
    <div data-testid="teacher-selection-overlay" className="absolute inset-0 z-[35] touch-none select-none bg-[hsl(221_46%_7%/.08)]"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel} onLostPointerCapture={onPointerCancel}>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${pageWidth} ${pageHeight}`} preserveAspectRatio="none">
        {points.length >= 4 && <polygon points={previewPoints} fill="hsl(184 64% 33% / .12)" stroke="#c9a03f" strokeWidth="2" strokeDasharray="8 5" />}
      </svg>
      <div dir="rtl" className="absolute start-2 top-2 flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-1 rounded-xl border border-border/80 bg-card/95 p-1.5 text-xs shadow-lg backdrop-blur"
        onPointerDown={(event) => event.stopPropagation()}>
        <span className="px-2 font-semibold">{purpose === 'crop' ? 'حدد السؤال' : 'حدد منطقة الحل'}</span>
        <button type="button" data-testid="button-selection-rectangle" aria-pressed={shape === 'rectangle'} onClick={() => { active.current = null; setPoints([]); setShape('rectangle'); }}
          className={`rounded-md px-2.5 py-1.5 ${shape === 'rectangle' ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary'}`}>مستطيل</button>
        <button type="button" data-testid="button-selection-freehand" aria-pressed={shape === 'freehand'} onClick={() => { active.current = null; setPoints([]); setShape('freehand'); }}
          className={`rounded-md px-2.5 py-1.5 ${shape === 'freehand' ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary'}`}>حر بالقلم</button>
        <button type="button" data-testid="button-selection-cancel" onClick={onCancel} className="rounded-md px-2.5 py-1.5 text-destructive hover:bg-destructive/10">إلغاء Esc</button>
      </div>
      {points.length < 4 && <div className="pointer-events-none absolute bottom-3 start-1/2 -translate-x-1/2 rounded-full bg-[hsl(221_46%_7%/.88)] px-3 py-1.5 text-xs text-white shadow">{shape === 'rectangle' ? 'اسحب لتحديد المنطقة' : 'ارسم حول السؤال بالقلم أو الماوس'}</div>}
    </div>
  );
}
