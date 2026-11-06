import { useEffect, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Move, Pencil, Trash2 } from 'lucide-react';
import type { BoardExamCard, SolutionCover } from '@/lib/whiteboard-model';
import { normalizeSelectionPoints, moveSolutionCover, resizeSolutionCover } from '@/lib/teaching-tools.mjs';
import { useSettings } from '@/lib/settings';

export type TeachingSelectionMode = 'cover-rect' | 'cover-freeform' | 'crop-rect' | 'crop-freeform' | null;
export interface TeachingSelection {
  kind: 'rect' | 'freeform';
  x: number;
  y: number;
  width: number;
  height: number;
  points?: number[];
}

export function TeachingSelectionOverlay({
  mode, pageWidth, pageHeight, onComplete, onCancel,
}: {
  mode: TeachingSelectionMode;
  pageWidth: number;
  pageHeight: number;
  onComplete: (selection: TeachingSelection) => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!mode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [mode, onCancel]);

  const { t } = useSettings();
  const svgRef = useRef<SVGSVGElement>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const pointsRef = useRef<number[]>([]);
  const [draft, setDraft] = useState<number[]>([]);
  if (!mode) return null;
  const freeform = mode.endsWith('freeform');
  const toPage = (event: { clientX: number; clientY: number }) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const matrix = svg.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const mapped = point.matrixTransform(matrix.inverse());
    return { x: mapped.x, y: mapped.y };
  };
  const finish = () => {
    const points = pointsRef.current;
    startRef.current = null;
    pointsRef.current = [];
    setDraft([]);
    const normalized = normalizeSelectionPoints(points, pageWidth, pageHeight);
    if (!normalized) return;
    onComplete({
      kind: freeform ? 'freeform' : 'rect',
      x: normalized.x, y: normalized.y, width: normalized.width, height: normalized.height,
      ...(freeform ? { points: normalized.points } : {}),
    });
  };
  const label = mode.startsWith('cover')
    ? t('حدّد منطقة الحل المغطاة', 'Select the solution area to cover')
    : t('حدّد جزء السؤال المراد إرساله', 'Select the question crop to send');
  let drawPoints = draft;
  if (!freeform && draft.length >= 4) {
    const [x1, y1, x2, y2] = draft;
    drawPoints = [x1, y1, x2, y1, x2, y2, x1, y2];
  }
  return (
    <svg ref={svgRef} viewBox={`0 0 ${pageWidth} ${pageHeight}`} preserveAspectRatio="none"
      data-testid="teaching-selection-overlay" aria-label={label}
      className="absolute inset-0 z-40 size-full touch-none cursor-crosshair"
      onPointerDown={(event) => {
        if (!event.isPrimary || (event.button !== 0 && event.pointerType !== 'pen')) return;
        event.preventDefault();
        event.stopPropagation();
        const point = toPage(event);
        startRef.current = point;
        pointsRef.current = [point.x, point.y];
        setDraft(freeform ? [point.x, point.y] : [point.x, point.y, point.x, point.y]);
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!startRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        const point = toPage(event);
        if (freeform) {
          const next = [...pointsRef.current, point.x, point.y];
          pointsRef.current = next;
          setDraft(next);
        } else {
          pointsRef.current = [startRef.current.x, startRef.current.y, point.x, point.y];
          setDraft(pointsRef.current);
        }
      }}
      onPointerUp={(event) => { if (startRef.current) { event.preventDefault(); event.stopPropagation(); finish(); } }}
      onPointerCancel={() => { startRef.current = null; pointsRef.current = []; setDraft([]); }}
    >
      <rect width={pageWidth} height={pageHeight} fill="hsl(190 80% 30% / .08)" />
      {drawPoints.length >= 4 && <polygon points={Array.from({ length: drawPoints.length / 2 }, (_, index) => `${drawPoints[index * 2]},${drawPoints[index * 2 + 1]}`).join(' ')}
        fill="hsl(184 72% 40% / .12)" stroke="hsl(184 75% 36%)" strokeWidth={2} strokeDasharray="7 4" />}
      <text x={pageWidth / 2} y={22} textAnchor="middle" fill="white" stroke="hsl(221 46% 7% / .75)" strokeWidth="5" paintOrder="stroke" fontSize="14">{label}</text>
      <foreignObject x={pageWidth - 164} y={30} width="154" height="38">
        <button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onCancel(); }}
          className="h-8 rounded-lg border border-white/30 bg-slate-950/85 px-3 text-xs font-semibold text-white shadow">{t('إلغاء', 'Cancel')}</button>
      </foreignObject>
    </svg>
  );
}

export function SolutionCoverOverlay({
  covers, pageWidth, pageHeight, scale, onChange, onDelete,
}: {
  covers: SolutionCover[];
  pageWidth: number;
  pageHeight: number;
  scale: number;
  onChange: (cover: SolutionCover) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useSettings();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pointer = useRef<{ id: string; cover: SolutionCover; x: number; y: number; resizing: boolean; pointerId: number } | null>(null);
  const [draft, setDraft] = useState<SolutionCover | null>(null);
  const activeCovers = covers.map((cover) => draft?.id === cover.id ? draft : cover);
  const startDrag = (event: React.PointerEvent<HTMLButtonElement>, cover: SolutionCover, resizing: boolean) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(cover.id);
    pointer.current = { id: cover.id, cover, x: event.clientX, y: event.clientY, resizing, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = pointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.x) / Math.max(0.1, scale);
    const dy = (event.clientY - drag.y) / Math.max(0.1, scale);
    setDraft(drag.resizing
       ? resizeSolutionCover(drag.cover, drag.cover.width + dx, drag.cover.height + dy, pageWidth, pageHeight)
              : moveSolutionCover(drag.cover, dx, dy, pageWidth, pageHeight));
  };
  const endDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!pointer.current || pointer.current.pointerId !== event.pointerId) return;
    if (draft) onChange(draft);
    pointer.current = null;
    setDraft(null);
  };
  return (
    <div className="pointer-events-none absolute inset-0" data-testid="solution-covers-layer">
      <svg viewBox={`0 0 ${pageWidth} ${pageHeight}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-10 size-full">
        {activeCovers.map((cover) => !cover.revealed && (cover.kind === 'freeform' && cover.points?.length
          ? <polygon key={cover.id} data-testid={`solution-cover-${cover.id}`} points={Array.from({ length: cover.points.length / 2 }, (_, index) => `${cover.points![index * 2]},${cover.points![index * 2 + 1]}`).join(' ')} fill="#fff" stroke={selectedId === cover.id ? '#0f8587' : '#e4e9e9'} strokeWidth={selectedId === cover.id ? 2 : 0.8} />
          : <rect key={cover.id} data-testid={`solution-cover-${cover.id}`} x={cover.x} y={cover.y} width={cover.width} height={cover.height} fill="#fff" stroke={selectedId === cover.id ? '#0f8587' : '#e4e9e9'} strokeWidth={selectedId === cover.id ? 2 : 0.8} />))}
      </svg>
      {activeCovers.map((cover) => {
        const selected = selectedId === cover.id;
        const left = Math.max(0, Math.min(pageWidth - 56, cover.x)) * scale;
        const top = Math.max(0, cover.y - 30) * scale;
        const right = Math.max(0, Math.min(pageWidth - 16, cover.x + cover.width)) * scale;
        const bottom = Math.max(0, Math.min(pageHeight - 16, cover.y + cover.height)) * scale;
        return <div key={cover.id} className="pointer-events-none absolute z-30" style={{ left, top, width: Math.max(24, cover.width * scale), height: Math.max(24, cover.height * scale) }}>
          {!cover.revealed && <button type="button" data-testid={`button-reveal-solution-${cover.id}`}
            onClick={() => onChange({ ...cover, revealed: true })}
            className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-400 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-slate-800 shadow-md">
            <span className="flex items-center gap-1"><Eye className="size-3.5" />{t('إظهار الحل', 'Show solution')}</span>
          </button>}
          {cover.revealed && <button type="button" data-testid={`button-hide-solution-${cover.id}`} onClick={() => onChange({ ...cover, revealed: false })}
            className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-400 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-slate-800 shadow-md">
            <span className="flex items-center gap-1"><EyeOff className="size-3.5" />{t('إخفاء الحل', 'Hide solution')}</span>
          </button>}
          <div className="pointer-events-none absolute -top-7 end-0 flex gap-1">
            {selected && <button type="button" aria-label={t('تحريك الغطاء', 'Move cover')} data-testid={`button-move-cover-${cover.id}`}
              onPointerDown={(event) => startDrag(event, cover, false)} onPointerMove={move} onPointerUp={endDrag} onPointerCancel={endDrag}
              className="pointer-events-auto grid size-7 touch-none place-items-center rounded-md bg-slate-900/90 text-white shadow"><Move className="size-3.5" /></button>}
            <button type="button" data-testid={`button-select-cover-${cover.id}`}
              aria-label={selected ? t('إلغاء تحديد الغطاء', 'Unselect cover') : t('تحديد الغطاء', 'Select cover')} onClick={() => setSelectedId(selected ? null : cover.id)}
              className="pointer-events-auto grid size-7 place-items-center rounded-md bg-slate-900/90 text-white shadow"><Pencil className="size-3.5" /></button>
            {selected && <button type="button" aria-label={t('حذف الغطاء', 'Delete cover')} data-testid={`button-delete-cover-${cover.id}`} onClick={() => { onDelete(cover.id); setSelectedId(null); }}
              className="pointer-events-auto grid size-7 place-items-center rounded-md bg-red-700/90 text-white shadow"><Trash2 className="size-3.5" /></button>}
          </div>
          {selected && <button type="button" aria-label={t('تغيير حجم الغطاء', 'Resize cover')} data-testid={`button-resize-cover-${cover.id}`}
            onPointerDown={(event) => startDrag(event, cover, true)} onPointerMove={move} onPointerUp={endDrag} onPointerCancel={endDrag}
            style={{ left: right - left - 13, top: bottom - top - 13 }}
             className="pointer-events-auto absolute grid size-6 touch-none place-items-center rounded-full border-2 border-white bg-[hsl(var(--petrol))] text-white shadow"><Move className="size-3" /></button>}
        </div>;
      })}
    </div>
  );
}

export function ExamCardOverlay({
  card, onChange, onEdit,
}: {
  card: BoardExamCard;
  onChange: (card: BoardExamCard) => void;
  onEdit: () => void;
}) {
  const { t } = useSettings();
  if (!card.question.trim()) return null;
  return <section data-testid="interactive-exam-card" dir="rtl" className="absolute end-3 top-3 z-30 max-h-[75%] w-[min(21rem,calc(100%-1.5rem))] overflow-y-auto rounded-xl border border-[hsl(var(--gold)/.55)] bg-white/95 p-3 text-slate-900 shadow-xl backdrop-blur-sm">
    <div className="mb-2 flex items-start gap-2">
      <h3 className="min-w-0 flex-1 whitespace-pre-wrap text-sm font-bold">{card.question}</h3>
      <button type="button" data-testid="button-edit-exam-card" onClick={onEdit} aria-label={t('تعديل السؤال', 'Edit question')} className="grid size-7 shrink-0 place-items-center rounded-md border border-slate-200 hover:bg-slate-100"><Pencil className="size-3.5" /></button>
    </div>
    <div className="space-y-1.5">
      {card.choices.map((choice, index) => <button type="button" key={`${index}-${choice}`} data-testid={`button-exam-choice-${index}`}
        onClick={() => onChange({ ...card, selectedIndex: card.selectedIndex === index ? null : index })}
        className={`flex min-h-9 w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-start text-xs ${card.selectedIndex === index ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.10)]' : 'border-slate-200 hover:bg-slate-50'} ${card.revealed && card.correctIndex === index ? 'border-green-600 bg-green-50 text-green-900' : ''}`}>
        <span className="grid size-5 shrink-0 place-items-center rounded-full border border-current text-[10px]">{String.fromCharCode(65 + index)}</span>
        <span className="min-w-0 flex-1">{choice}</span>
        {card.revealed && card.correctIndex === index && <Check className="size-4 text-green-700" />}
      </button>)}
    </div>
    <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
      <span className="text-[10px] text-slate-500">{card.revealed && card.correctIndex === null ? t('لم تُحدّد إجابة صحيحة', 'No correct choice set') : ''}</span>
      <button type="button" data-testid="button-reveal-exam-answer" onClick={() => onChange({ ...card, revealed: !card.revealed })}
        className="flex h-8 items-center gap-1.5 rounded-lg bg-[hsl(var(--petrol))] px-3 text-xs font-semibold text-white hover:opacity-90">
        {card.revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}{card.revealed ? t('إخفاء الإجابة', 'Hide answer') : t('إظهار الإجابة', 'Show answer')}
      </button>
    </div>
  </section>;
}
