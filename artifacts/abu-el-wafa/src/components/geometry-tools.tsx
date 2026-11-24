import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Circle, Compass, Eye, EyeOff, Lock, Move, Redo2, Ruler, Undo2, Unlock, X } from 'lucide-react';
import type { AnnObj, Brush } from '@/lib/annotations';
import type { InputMode } from '@/hooks/use-input-mode';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import {
  canLockGeometryTool, canStartGeometryPointer, clientToPagePoint, compassPoints, createRulerStroke, geometryLockChange, isGeometryDrawEnabled,
  projectToGuide, rulerLengthFromPoint, shortestAngleDelta, snapDegrees,
} from '@/lib/geometry-tools.mjs';

export type GeometryToolName = 'ruler' | 'protractor' | 'compass';
export type GeometryMode = 'adjust' | 'draw';
export type GeometryPlacement = 'vertex' | 'center' | 'radius' | null;
type Point = { x: number; y: number };

export interface GeometryToolState {
  tool: GeometryToolName | null;
  mode: GeometryMode;
  locked: boolean;
  visible: boolean;
  opacity: number;
  snap: boolean;
  snapStep: 5 | 15 | 30 | 45 | 90;
  showAngle: boolean;
  placement: GeometryPlacement;
  ruler: { x: number; y: number; length: number; angle: number };
  protractor: { x: number; y: number; angle: number; vertexReady: boolean; rays: number[] };
  compass: { x: number; y: number; radius: number; centerReady: boolean; radiusReady: boolean; drawType: 'circle' | 'arc' };
}

export function createGeometryToolState(tool: GeometryToolName, pageW: number, pageH: number): GeometryToolState {
  const center = { x: pageW / 2, y: pageH / 2 };
  return {
    tool, mode: 'adjust', locked: false, visible: true, opacity: 68, snap: true, snapStep: 15, showAngle: true, placement: null,
    ruler: { ...center, length: pageW * 0.46, angle: 0 },
    protractor: { ...center, angle: 0, vertexReady: true, rays: [] },
    compass: { ...center, radius: Math.min(pageW, pageH) * 0.18, centerReady: false, radiusReady: false, drawType: 'circle' },
  };
}

type PanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: GeometryToolState | null;
  onChange: (state: GeometryToolState | null) => void;
  pageW: number;
  pageH: number;
  t: (ar: string, en: string) => string;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
};

export function GeometryToolPanel({ open, onOpenChange, state, onChange, pageW, pageH, t, canUndo, canRedo, onUndo, onRedo }: PanelProps) {
  if (!open) return null;
  const choose = (tool: GeometryToolName) => {
    onChange(state?.tool === tool ? state : createGeometryToolState(tool, pageW, pageH));
  };
  const update = (patch: Partial<GeometryToolState>) => state && onChange({ ...state, ...patch });
  const canLock = canLockGeometryTool(state);
  const mode = (value: GeometryMode) => update({ mode: value, placement: null });

  return (
    <ToolSettingsPanel asChild variant="floating">
    <section data-testid="geometry-tools-panel" dir="rtl"
      className="theme-chrome absolute end-3 top-3 z-[48] w-[min(92vw,23rem)] border border-[hsl(var(--gold)/.35)] bg-[hsl(40_30%_99%/.97)] text-[hsl(221_46%_10%)] shadow-2xl backdrop-blur-xl">
      <header className="mb-3 flex items-center justify-between gap-2 border-b border-[hsl(220_20%_85%)] pb-2">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-xl bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]"><Ruler className="size-5" /></span>
          <div>
            <h2 className="text-sm font-bold">{t('أدوات القياس بالقلم', 'Pen Geometry Tools')}</h2>
            <p className="text-[11px] text-slate-600">{t('القلم أو الماوس؛ واللمس حسب إعداد الكتابة الحالي', 'Stylus or mouse; touch follows the current writing setting')}</p>
          </div>
        </div>
        <button type="button" data-testid="button-geometry-panel-close" onClick={() => onOpenChange(false)} aria-label={t('إغلاق أدوات القياس', 'Close geometry tools')}
          className="grid size-8 shrink-0 place-items-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"><X className="size-4" /></button>
      </header>

      <div className="grid grid-cols-3 gap-1.5">
        {([
          ['ruler', Ruler, 'المسطرة', 'Ruler'],
          ['protractor', Compass, 'المنقلة', 'Protractor'],
          ['compass', Circle, 'الفرجار', 'Compass'],
        ] as const).map(([tool, Icon, ar, en]) => (
          <button key={tool} type="button" data-testid={`button-geometry-${tool}`} aria-pressed={state?.tool === tool}
            onClick={() => choose(tool)}
            className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors ${state?.tool === tool ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]' : 'border-slate-300 bg-white hover:bg-slate-50'}`}>
            <Icon className="size-4" />{t(ar, en)}
          </button>
        ))}
      </div>

      {state && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" data-testid="button-geometry-adjust-mode" aria-pressed={state.mode === 'adjust'} onClick={() => mode('adjust')}
              className={`min-h-10 rounded-lg border px-3 text-xs font-semibold ${state.mode === 'adjust' ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] text-[hsl(var(--petrol))]' : 'border-slate-300 bg-white'}`}>
              <Move className="me-1 inline size-3.5" />{t('تحريك وضبط', 'Move / Adjust')}
            </button>
            <button type="button" data-testid="button-geometry-draw-mode" aria-pressed={state.mode === 'draw'} disabled={!state.locked} onClick={() => mode('draw')}
              className={`min-h-10 rounded-lg border px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${state.mode === 'draw' ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.18)] text-slate-900' : 'border-slate-300 bg-white'}`}>
              <Ruler className="me-1 inline size-3.5" />{t('رسم', 'Draw')}
            </button>
            <button type="button" data-testid="button-geometry-lock" disabled={!state.locked && !canLock} aria-pressed={state.locked}
              onClick={() => { const change = geometryLockChange(state.locked, canLock); if (change) update(change); }}
              className={`ms-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${state.locked ? 'border-amber-500 bg-amber-100 text-amber-900' : 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol))] text-white'}`}>
              {state.locked ? <Unlock className="size-4" /> : <Lock className="size-4" />}
               {state.locked ? t('مقفل · القلم يرسم', 'Locked · pen draws') : t('اقفل قبل الرسم', 'Lock to draw')}
            </button>
          </div>
          <p data-testid="geometry-mode-hint" className="rounded-lg bg-slate-100 px-2.5 py-2 text-[11px] leading-relaxed text-slate-700">
            {state.locked
              ? state.tool === 'protractor' && state.protractor.rays.length === 1
                ? t('الأداة ثابتة. اسحب الضلع الثاني من رأس المنقلة لقياس الزاوية ورسمه.', 'Guide locked. Drag the second ray from the protractor vertex to measure and draw the angle.')
                : t('الأداة ثابتة. اسحب القلم أو إصبعك في وضع الكتابة للرسم؛ افتح القفل لتحريكها.', 'Guide locked. Drag the stylus or finger in Write mode to draw; unlock to adjust it.')
              : t('حرّك الأداة واضبطها، ثم اضغط «اقفل قبل الرسم». وضع SCROLL يظل للتمرير.', 'Position the guide, then choose “Lock to draw.” SCROLL mode remains available for panning.')}
          </p>
          <p data-testid="geometry-tool-instructions" className="rounded-lg border border-[hsl(var(--petrol)/.18)] bg-[hsl(var(--petrol)/.06)] px-2.5 py-2 text-[11px] leading-relaxed text-slate-700">
            {state.tool === 'ruler'
              ? t('المسطرة: اضبط طولها وميلها، اقفلها، ثم اسحب بمحاذاة الحافة لرسم خط مستقيم.', 'Ruler: set its length and angle, lock it, then drag along the edge to draw a straight line.')
              : state.tool === 'protractor'
                ? t('المنقلة: اضبط موضع رأسها، اقفلها من زر القفل، ثم اسحب الضلع الأول والثاني من الرأس.', 'Protractor: position its vertex, lock it with the lock button, then draw both rays from the vertex.')
                : t('الفرجار: حدّد المركز ونصف القطر، اقفل الأداة، ثم اسحب حول المركز لرسم دائرة أو قوس.', 'Compass: set the center and radius, lock it, then drag around the center to draw a circle or arc.')}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" data-testid="button-geometry-undo" onClick={onUndo} disabled={!canUndo}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40">
              <Undo2 className="size-4" />{t('تراجع', 'Undo')}
            </button>
            <button type="button" data-testid="button-geometry-redo" onClick={onRedo} disabled={!canRedo}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40">
              <Redo2 className="size-4" />{t('إعادة', 'Redo')}
            </button>
          </div>

          {state.tool === 'protractor' && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" data-testid="button-geometry-place-vertex" onClick={() => update({ locked: false, mode: 'adjust', placement: 'vertex' })}
                  className={`min-h-10 rounded-lg border px-2 text-xs font-semibold ${state.placement === 'vertex' ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.16)]' : 'border-slate-300 bg-white'}`}>
                  {state.protractor.vertexReady ? t('تغيير رأس الزاوية', 'Change angle vertex') : t('ضع رأس الزاوية', 'Place angle vertex')}
                </button>
                <div data-testid="geometry-angle-readout" className="flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-[hsl(var(--petrol))]">
                  <Compass className="size-3.5" />{angleReadout(state.protractor.rays, state.showAngle) ?? t('لا توجد زاوية', 'No angle yet')}
                </div>
              </div>
              <label className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold">
                <input data-testid="toggle-geometry-angle-readout" type="checkbox" checked={state.showAngle}
                  onChange={(event) => update({ showAngle: event.target.checked })} className="size-4 accent-[hsl(var(--petrol))]" />
                {t('إظهار قراءة الزاوية', 'Show angle readout')}
              </label>
            </div>
          )}

          {state.tool === 'compass' && (
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" data-testid="button-geometry-set-center" disabled={state.locked}
                onClick={() => update({ compass: { ...state.compass, centerReady: false, radiusReady: false }, placement: 'center', mode: 'adjust' })}
                className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold disabled:opacity-40">
                {state.compass.centerReady ? t('إعادة تحديد المركز', 'Reset center') : t('1 · حدد المركز', '1 · Set center')}
              </button>
              <button type="button" data-testid="button-geometry-set-radius" disabled={state.locked || !state.compass.centerReady}
                onClick={() => update({ compass: { ...state.compass, radiusReady: false }, placement: 'radius', mode: 'adjust' })}
                className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold disabled:opacity-40">
                {state.compass.radiusReady ? t('إعادة تحديد نصف القطر', 'Reset radius') : t('2 · حدد نصف القطر', '2 · Set radius')}
              </button>
              <label className="col-span-2 flex min-h-10 items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold">
                <span>{t('طريقة الرسم', 'Draw')}</span>
                <select data-testid="select-geometry-compass-shape" value={state.compass.drawType}
                  onChange={(event) => update({ compass: { ...state.compass, drawType: event.target.value as 'circle' | 'arc' } })}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2">
                  <option value="circle">{t('دائرة كاملة', 'Full circle')}</option>
                  <option value="arc">{t('قوس يتبع حركة القلم', 'Pen-traced arc')}</option>
                </select>
              </label>
            </div>
          )}

          {(state.tool === 'ruler' || state.tool === 'protractor') && (
            <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold">
              <span>{t('التقاط الزوايا', 'Snap angles')}</span>
              <div className="flex items-center gap-2">
                <input data-testid="toggle-geometry-snap" type="checkbox" checked={state.snap} onChange={(event) => update({ snap: event.target.checked })} className="size-4 accent-[hsl(var(--petrol))]" />
                <select data-testid="select-geometry-snap-step" disabled={!state.snap} value={state.snapStep}
                  onChange={(event) => update({ snapStep: Number(event.target.value) as GeometryToolState['snapStep'] })}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2 disabled:opacity-40">
                  {[5, 15, 30, 45, 90].map((step) => <option key={step} value={step}>{step}°</option>)}
                </select>
              </div>
            </label>
          )}

          <label className="block rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold">
            <span className="flex justify-between"><span>{t('شفافية الأداة', 'Tool transparency')}</span><span>{state.opacity}%</span></span>
            <input data-testid="range-geometry-opacity" type="range" min="10" max="100" value={state.opacity}
              onChange={(event) => update({ opacity: Number(event.target.value) })} className="mt-2 w-full accent-[hsl(var(--petrol))]" />
          </label>

          <div className="flex items-center gap-1.5">
            <button type="button" data-testid="button-geometry-visibility" onClick={() => update({ visible: !state.visible })}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold">
              {state.visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              {state.visible ? t('إخفاء سريع', 'Hide guide') : t('إظهار الأداة', 'Show guide')}
            </button>
            <button type="button" data-testid="button-geometry-finish" onClick={() => onChange(null)}
              className="ms-auto min-h-10 rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-800">
              {t('إنهاء الأداة', 'Finish tool')}
            </button>
          </div>
        </div>
      )}
    </section>
    </ToolSettingsPanel>
  );
}

export function GeometryToolDrawToggle({
  state, onChange, testId, t,
}: {
  state: GeometryToolState;
  onChange: (state: GeometryToolState) => void;
  testId: string;
  t: (ar: string, en: string) => string;
}) {
  const canLock = canLockGeometryTool(state);
  const unavailableLabel = state.tool === 'protractor'
    ? t('ضع رأس الزاوية من لوحة المنقلة أولًا', 'Set the protractor vertex in its panel first')
    : t('حدّد المركز ونصف القطر من لوحة الفرجار أولًا', 'Set the compass center and radius in its panel first');
  const label = state.locked
    ? t('إلغاء قفل أداة القياس', 'Unlock the geometry guide')
    : canLock
      ? t('قفل الأداة وفعّل الرسم بالقلم', 'Lock the guide and enable pen drawing')
      : unavailableLabel;
  const change = geometryLockChange(state.locked, canLock);

  return (
    <button type="button" data-testid={testId} aria-label={label} title={label}
      aria-pressed={isGeometryDrawEnabled(state)} disabled={!state.locked && !canLock}
      onClick={() => { if (change) onChange({ ...state, ...change }); }}
      className={`theme-chrome grid size-9 shrink-0 place-items-center rounded-lg border border-[hsl(var(--gold)/.4)] bg-[hsl(221_46%_7%/.82)] text-foreground shadow-sm backdrop-blur-md transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40 ${isGeometryDrawEnabled(state) ? 'border-primary bg-primary/20 text-primary' : ''}`}>
      {state.locked ? <Unlock className="size-4" /> : <Lock className="size-4" />}
    </button>
  );
}

type Gesture =
  | { kind: 'place'; start: Point }
  | { kind: 'move-ruler'; start: Point; x: number; y: number }
  | { kind: 'rotate-ruler'; origin: Point }
  | { kind: 'length-ruler'; origin: Point; angle: number }
  | { kind: 'move-protractor'; start: Point; x: number; y: number }
  | { kind: 'rotate-protractor'; origin: Point }
  | { kind: 'move-compass'; start: Point; x: number; y: number }
  | { kind: 'radius-compass'; origin: Point }
  | { kind: 'draw-ruler'; start: Point; end: Point; points: number[] }
  | { kind: 'draw-protractor'; start: Point; end: Point }
  | { kind: 'draw-compass'; startAngle: number; lastAngle: number; sweep: number; points: number[] };

type OverlayProps = {
  state: GeometryToolState | null;
  inputMode: InputMode;
  allowTouch: boolean;
  onChange: (state: GeometryToolState) => void;
  pageW: number;
  pageH: number;
  scale: number;
  color: string;
  width: number;
  brush: Brush;
  highlight: boolean;
  opacity: number;
  roundness: number;
  onCommit: (object: AnnObj) => void;
};

function rulerGuide(ruler: GeometryToolState['ruler'], scale: number): Point {
  const angle = ruler.angle * Math.PI / 180;
  const offset = 12 / Math.max(scale, 0.25);
  return { x: ruler.x - Math.sin(angle) * offset, y: ruler.y + Math.cos(angle) * offset };
}

export function GeometryToolOverlay({ state, inputMode, allowTouch, onChange, pageW, pageH, scale, color, width, brush, highlight, opacity, roundness, onCommit }: OverlayProps) {
  const gesture = useRef<Gesture | null>(null);
  const pointerId = useRef<number | null>(null);
  const positionedTool = useRef<GeometryToolName | null>(null);
  const [draft, setDraft] = useState<AnnObj | null>(null);
  useLayoutEffect(() => {
    if (!state?.tool || positionedTool.current === state.tool) return;
    positionedTool.current = state.tool;
    const svg = document.querySelector<SVGSVGElement>('[data-testid="geometry-overlay"]');
    const scroll = document.querySelector<HTMLElement>('[data-testid="workspace-scroll"]');
    if (!svg) return;
    const page = svg.getBoundingClientRect();
    const viewport = scroll?.getBoundingClientRect();
    const left = Math.max(page.left, viewport?.left ?? page.left);
    const right = Math.min(page.right, viewport?.right ?? page.right);
    const top = Math.max(page.top, viewport?.top ?? page.top);
    const bottom = Math.min(page.bottom, viewport?.bottom ?? page.bottom);
    const clientX = left < right ? (left + right) / 2 : page.left + page.width / 2;
    const clientY = top < bottom ? (top + bottom) / 2 : page.top + page.height / 2;
    const x = Math.max(0, Math.min(pageW, ((clientX - page.left) / Math.max(1, page.width)) * pageW));
    const y = Math.max(0, Math.min(pageH, ((clientY - page.top) / Math.max(1, page.height)) * pageH));
    const positioned = {
      ...state,
      ruler: { ...state.ruler, x, y },
      protractor: { ...state.protractor, x, y },
      compass: { ...state.compass, x, y },
    };
    onChange(positioned);
  }, [state?.tool, pageW, pageH, onChange]);
  if (!state?.tool || !state.visible) return null;
  const drawing = isGeometryDrawEnabled(state);
  const placement = !!state.placement;
  const handleRadius = 16 / Math.max(scale, 0.25);
  const lineWidth = 1.5 / Math.max(scale, 0.25);
  const toPage = (event: ReactPointerEvent<SVGSVGElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return clientToPagePoint(event.clientX, event.clientY, rect, pageW, pageH);
  };
  const capture = (event: ReactPointerEvent<SVGSVGElement>) => {
    pointerId.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Browser may not support capture on a synthetic event. */ }
  };
  const start = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!canStartGeometryPointer(event.pointerType, event.button, pointerId.current, allowTouch, event.isPrimary)) return;
    const point = toPage(event);
    const handle = (event.target as Element).closest?.('[data-geometry-handle]')?.getAttribute('data-geometry-handle') ?? '';

    if (placement) {
      event.preventDefault(); event.stopPropagation(); capture(event);
      gesture.current = { kind: 'place', start: point };
      return;
    }

    if (drawing) {
      event.preventDefault(); event.stopPropagation(); capture(event);
      if (state.tool === 'ruler') {
        const guide = rulerGuide(state.ruler, scale);
        const projected = projectToGuide(point, guide, state.ruler.angle * Math.PI / 180);
        gesture.current = { kind: 'draw-ruler', start: projected, end: projected, points: [projected.x, projected.y] };
        setDraft({ id: 'geometry-preview', type: 'line', color, width, x1: projected.x, y1: projected.y, x2: projected.x, y2: projected.y });
      } else if (state.tool === 'protractor' && state.protractor.vertexReady) {
        gesture.current = { kind: 'draw-protractor', start: { x: state.protractor.x, y: state.protractor.y }, end: point };
      } else if (state.tool === 'compass' && state.compass.centerReady && state.compass.radiusReady) {
        const startAngle = Math.atan2(point.y - state.compass.y, point.x - state.compass.x);
        gesture.current = { kind: 'draw-compass', startAngle, lastAngle: startAngle, sweep: 0, points: [point.x, point.y] };
      }
      return;
    }

    if (state.locked || state.mode !== 'adjust' || !handle) return;
    event.preventDefault(); event.stopPropagation(); capture(event);
    const angle = (state.tool === 'ruler' ? state.ruler.angle : state.tool === 'protractor' ? state.protractor.angle : 0) * Math.PI / 180;
    if (state.tool === 'ruler') {
      if (handle === 'ruler-body') gesture.current = { kind: 'move-ruler', start: point, x: state.ruler.x, y: state.ruler.y };
      if (handle === 'ruler-rotate') gesture.current = { kind: 'rotate-ruler', origin: { x: state.ruler.x, y: state.ruler.y } };
      if (handle === 'ruler-length') gesture.current = { kind: 'length-ruler', origin: { x: state.ruler.x, y: state.ruler.y }, angle };
    } else if (state.tool === 'protractor') {
      if (handle === 'protractor-body') gesture.current = { kind: 'move-protractor', start: point, x: state.protractor.x, y: state.protractor.y };
      if (handle === 'protractor-rotate') gesture.current = { kind: 'rotate-protractor', origin: { x: state.protractor.x, y: state.protractor.y } };
      if (handle === 'protractor-vertex') gesture.current = { kind: 'move-protractor', start: point, x: state.protractor.x, y: state.protractor.y };
    } else if (state.tool === 'compass') {
      if (handle === 'compass-body' || handle === 'compass-center') gesture.current = { kind: 'move-compass', start: point, x: state.compass.x, y: state.compass.y };
      if (handle === 'compass-radius') gesture.current = { kind: 'radius-compass', origin: { x: state.compass.x, y: state.compass.y } };
    }
  };

  const move = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (pointerId.current !== event.pointerId) return;
    const active = gesture.current;
    if (!active) return;
    event.preventDefault(); event.stopPropagation();
    const point = toPage(event);
    if (active.kind === 'place') return;
    if (active.kind === 'move-ruler') onChange({ ...state, ruler: { ...state.ruler, x: active.x + point.x - active.start.x, y: active.y + point.y - active.start.y } });
    else if (active.kind === 'rotate-ruler') {
      const degree = Math.atan2(point.y - active.origin.y, point.x - active.origin.x) * 180 / Math.PI;
      onChange({ ...state, ruler: { ...state.ruler, angle: state.snap ? snapDegrees(degree, state.snapStep) : degree } });
    } else if (active.kind === 'length-ruler') {
      const length = rulerLengthFromPoint(point, active.origin, active.angle, 70 / Math.max(scale, 0.25));
      onChange({ ...state, ruler: { ...state.ruler, length } });
    } else if (active.kind === 'move-protractor') {
      const x = active.x + point.x - active.start.x, y = active.y + point.y - active.start.y;
      onChange({ ...state, protractor: { ...state.protractor, x, y } });
    } else if (active.kind === 'rotate-protractor') {
      const degree = Math.atan2(point.y - active.origin.y, point.x - active.origin.x) * 180 / Math.PI + 90;
      onChange({ ...state, protractor: { ...state.protractor, angle: state.snap ? snapDegrees(degree, state.snapStep) : degree } });
    } else if (active.kind === 'move-compass') {
      onChange({ ...state, compass: { ...state.compass, x: active.x + point.x - active.start.x, y: active.y + point.y - active.start.y } });
    } else if (active.kind === 'radius-compass') {
      onChange({ ...state, compass: { ...state.compass, radius: Math.max(12 / Math.max(scale, 0.25), Math.hypot(point.x - active.origin.x, point.y - active.origin.y)), radiusReady: true } });
    } else if (active.kind === 'draw-ruler') {
      const end = projectToGuide(point, rulerGuide(state.ruler, scale), state.ruler.angle * Math.PI / 180);
      active.end = end;
      const previous = { x: active.points[active.points.length - 2]!, y: active.points[active.points.length - 1]! };
      if (Math.hypot(end.x - previous.x, end.y - previous.y) >= 1 / Math.max(scale, 0.25)) {
        active.points.push(end.x, end.y);
      }
      setDraft({ id: 'geometry-preview', type: 'line', color, width, x1: active.start.x, y1: active.start.y, x2: end.x, y2: end.y });
    } else if (active.kind === 'draw-protractor') {
      const dx = point.x - active.start.x, dy = point.y - active.start.y;
      const distance = Math.hypot(dx, dy);
      let angle = Math.atan2(dy, dx) - state.protractor.angle * Math.PI / 180;
      let degrees = ((-angle * 180 / Math.PI) % 360 + 360) % 360;
      if (degrees > 180) degrees = 360 - degrees;
      if (state.snap) degrees = snapDegrees(degrees, state.snapStep);
      angle = state.protractor.angle * Math.PI / 180 - degrees * Math.PI / 180;
      const end = { x: active.start.x + Math.cos(angle) * distance, y: active.start.y + Math.sin(angle) * distance };
      active.end = end;
      setDraft({ id: 'geometry-preview', type: 'line', color, width, x1: active.start.x, y1: active.start.y, x2: end.x, y2: end.y });
    } else if (active.kind === 'draw-compass') {
      const current = Math.atan2(point.y - state.compass.y, point.x - state.compass.x);
      active.sweep += shortestAngleDelta(active.lastAngle, current);
      active.lastAngle = current;
      const path = compassPoints({ x: state.compass.x, y: state.compass.y }, state.compass.radius, active.startAngle, active.sweep, Math.max(12, Math.ceil(Math.abs(active.sweep) * 20)));
      active.points = path;
      setDraft({ id: 'geometry-preview', type: 'polyline', color, width, points: path });
    }
  };

  const finish = (event: ReactPointerEvent<SVGSVGElement>, cancelled = false) => {
    if (pointerId.current !== event.pointerId) return;
    pointerId.current = null;
    const active = gesture.current;
    gesture.current = null;
    event.stopPropagation();
    if (!active) return;
    if (cancelled) { setDraft(null); return; }
    const point = toPage(event);
    if (active.kind === 'place') {
      if (state.placement === 'vertex') onChange({ ...state, placement: null, protractor: { ...state.protractor, x: point.x, y: point.y, vertexReady: true, rays: [] } });
      else if (state.placement === 'center') onChange({ ...state, placement: null, compass: { ...state.compass, x: point.x, y: point.y, centerReady: true, radiusReady: false } });
      else if (state.placement === 'radius') onChange({ ...state, placement: null, compass: { ...state.compass, radius: Math.max(12 / Math.max(scale, 0.25), Math.hypot(point.x - state.compass.x, point.y - state.compass.y)), radiusReady: true } });
      return;
    }
    if (active.kind === 'draw-ruler') {
      const end = projectToGuide(point, rulerGuide(state.ruler, scale), state.ruler.angle * Math.PI / 180);
      const points = [...active.points];
      const last = { x: points[points.length - 2]!, y: points[points.length - 1]! };
      if (Math.hypot(end.x - last.x, end.y - last.y) > 0.01) points.push(end.x, end.y);
      if (Math.hypot(end.x - active.start.x, end.y - active.start.y) > 2 / scale) {
        onCommit(createRulerStroke({
          id: crypto.randomUUID(), points, color, width, brush, highlight, opacity, roundness,
        }) as AnnObj);
      }
    } else if (active.kind === 'draw-protractor') {
      const preview = draft;
      if (preview && 'x1' in preview && Math.hypot(preview.x2 - preview.x1, preview.y2 - preview.y1) > 2 / scale) {
        const degrees = Math.atan2(preview.y2 - preview.y1, preview.x2 - preview.x1) * 180 / Math.PI;
        const nextRays = [...state.protractor.rays.slice(-1), Math.round(degrees)];
        onChange({ ...state, protractor: { ...state.protractor, rays: nextRays } });
        onCommit({ id: crypto.randomUUID(), type: 'line', color, width, x1: preview.x1, y1: preview.y1, x2: preview.x2, y2: preview.y2 });
      }
    } else if (active.kind === 'draw-compass' && Math.abs(active.sweep) > 0.08) {
      if (state.compass.drawType === 'circle') {
        const r = state.compass.radius;
        onCommit({ id: crypto.randomUUID(), type: 'ellipse', color, width, x1: state.compass.x - r, y1: state.compass.y - r, x2: state.compass.x + r, y2: state.compass.y + r });
      } else if (active.points.length >= 4) {
        onCommit({ id: crypto.randomUUID(), type: 'polyline', color, width, points: active.points });
      }
    }
    setDraft(null);
  };

  const stop = (event: ReactPointerEvent<SVGSVGElement>) => finish(event, true);
  const center = (x: number, y: number) => `${x},${y}`;
  const protractorRadius = Math.min(pageW, pageH) * 0.23;
  const protractorTicks = Array.from({ length: 37 }, (_, index) => index * 5);
  const rulerMarks = Array.from({ length: Math.min(101, Math.floor(state.ruler.length * scale / 25) + 1) }, (_, index) => index);
  const compassPreview = state.tool === 'compass' && gesture.current?.kind === 'draw-compass' ? gesture.current : null;
  const visibleDraft = draft;
  // Keep SVG child hit targets active in adjust mode too. Setting pointer-events
  // to none on the root made the ruler's endpoint handle unreachable in some
  // Chromium/WebView pointer paths, even though the handle itself was visible.
  const instrumentPointerEvents = 'all';

  return (
    <svg data-testid="geometry-overlay" data-geometry-tool={state.tool} data-geometry-locked={state.locked ? 'true' : 'false'}
      className="absolute inset-0 z-10 h-full w-full touch-none select-none" viewBox={`0 0 ${pageW} ${pageH}`} preserveAspectRatio="none"
      style={{ opacity: state.opacity / 100, pointerEvents: inputMode === 'write' ? instrumentPointerEvents : 'none', cursor: drawing || placement ? 'crosshair' : 'default' }}
      onPointerDown={start} onPointerMove={move} onPointerUp={(event) => finish(event)} onPointerCancel={stop} onLostPointerCapture={stop}>
      {state.tool === 'ruler' && (
        <g transform={`translate(${state.ruler.x} ${state.ruler.y}) rotate(${state.ruler.angle})`} data-geometry-handle="ruler-body" pointerEvents={!state.locked && state.mode === 'adjust' ? 'all' : 'none'}>
          <rect x={-state.ruler.length / 2} y={-23 / scale} width={state.ruler.length} height={46 / scale} rx={7 / scale} fill="hsl(43 75% 93% / .82)" stroke="#0f6e73" strokeWidth={lineWidth} />
          <line x1={-state.ruler.length / 2} y1={12 / scale} x2={state.ruler.length / 2} y2={12 / scale} stroke="#0f6e73" strokeWidth={lineWidth} />
          {rulerMarks.map((index) => {
            const x = -state.ruler.length / 2 + index * 25 / scale;
            const major = index % 4 === 0;
            return <g key={index} pointerEvents="none"><line x1={x} y1={-20 / scale} x2={x} y2={(major ? 8 : -4) / scale} stroke="#315c61" strokeWidth={lineWidth} />{major && <text x={x + 2 / scale} y={-7 / scale} fill="#315c61" fontSize={9 / scale}>{index / 4}</text>}</g>;
          })}
          <rect data-geometry-handle="ruler-body" x={-state.ruler.length / 2} y={-23 / scale} width={state.ruler.length} height={46 / scale} fill="transparent" />
          {!state.locked && state.mode === 'adjust' && <>
            <circle data-geometry-handle="ruler-length" cx={state.ruler.length / 2} cy="0" r={24 / scale} fill="transparent" pointerEvents="all" />
            <circle data-geometry-handle="ruler-length" cx={state.ruler.length / 2} cy="0" r={handleRadius} fill="#0f6e73" stroke="white" strokeWidth={lineWidth} pointerEvents="all" />
            <g data-geometry-handle="ruler-rotate" transform={`translate(0 ${-42 / scale})`} pointerEvents="all">
              <circle r={24 / scale} fill="transparent" />
              <circle r={handleRadius} fill="#c9a03f" stroke="white" strokeWidth={lineWidth} />
              <path d={`M${-5 / scale} 0 A${5 / scale} ${5 / scale} 0 1 1 ${4 / scale} ${-3 / scale}`} fill="none" stroke="white" strokeWidth={lineWidth} pointerEvents="none" />
            </g>
          </>}
        </g>
      )}

      {state.tool === 'protractor' && (
        <g transform={`translate(${state.protractor.x} ${state.protractor.y}) rotate(${state.protractor.angle})`}>
          <path data-geometry-handle="protractor-body" pointerEvents={!state.locked && state.mode === 'adjust' ? 'all' : 'none'}
            d={`M${-protractorRadius} 0 A${protractorRadius} ${protractorRadius} 0 0 1 ${protractorRadius} 0 L${-protractorRadius} 0 Z`}
            fill="hsl(185 35% 95% / .76)" stroke="#0f6e73" strokeWidth={lineWidth} />
          <line x1={-protractorRadius} y1="0" x2={protractorRadius} y2="0" stroke="#0f6e73" strokeWidth={lineWidth} />
          {protractorTicks.map((degrees) => {
            const angle = degrees * Math.PI / 180;
            const outerX = protractorRadius * Math.cos(angle), outerY = -protractorRadius * Math.sin(angle);
            const inner = protractorRadius - (degrees % 30 === 0 ? 15 : degrees % 10 === 0 ? 10 : 6) / scale;
            return <g key={degrees} pointerEvents="none">
              <line x1={inner * Math.cos(angle)} y1={-inner * Math.sin(angle)} x2={outerX} y2={outerY} stroke="#315c61" strokeWidth={lineWidth} />
              {degrees % 30 === 0 && <text x={(protractorRadius - 29 / scale) * Math.cos(angle)} y={-(protractorRadius - 29 / scale) * Math.sin(angle) + 3 / scale} textAnchor="middle" fill="#24484c" fontSize={10 / scale}>{degrees}</text>}
            </g>;
          })}
          {!state.locked && state.mode === 'adjust' && <>
            <circle data-geometry-handle="protractor-vertex" cx="0" cy="0" r={handleRadius} fill="#c9a03f" stroke="white" strokeWidth={lineWidth} />
            <circle data-geometry-handle="protractor-body" cx="0" cy={-protractorRadius * 0.52} r={handleRadius} fill="transparent" stroke="none" />
            <circle data-geometry-handle="protractor-rotate" cx="0" cy={-protractorRadius - 24 / scale} r={handleRadius} fill="#0f6e73" stroke="white" strokeWidth={lineWidth} />
          </>}
          {state.protractor.rays.length > 0 && state.showAngle && (
            <text x="0" y={-protractorRadius * 0.45} textAnchor="middle" fill="#9a6a00" fontSize={16 / scale} fontWeight="700">
              {angleReadout(state.protractor.rays, true)}
            </text>
          )}
        </g>
      )}

      {state.tool === 'compass' && (
        <g>
          <circle data-geometry-handle="compass-body" cx={state.compass.x} cy={state.compass.y} r={state.compass.radius}
            fill="hsl(185 35% 95% / .12)" stroke="#0f6e73" strokeWidth={lineWidth} strokeDasharray={`${5 / scale} ${4 / scale}`}
            pointerEvents={!state.locked && state.mode === 'adjust' ? 'stroke' : 'none'} />
          <line x1={state.compass.x - 14 / scale} y1={state.compass.y} x2={state.compass.x + 14 / scale} y2={state.compass.y} stroke="#0f6e73" strokeWidth={lineWidth} pointerEvents="none" />
          <line x1={state.compass.x} y1={state.compass.y - 14 / scale} x2={state.compass.x} y2={state.compass.y + 14 / scale} stroke="#0f6e73" strokeWidth={lineWidth} pointerEvents="none" />
          {!state.locked && state.mode === 'adjust' && <>
            <circle data-geometry-handle="compass-center" cx={state.compass.x} cy={state.compass.y} r={handleRadius} fill="#c9a03f" stroke="white" strokeWidth={lineWidth} />
            <circle data-geometry-handle="compass-radius" cx={state.compass.x + state.compass.radius} cy={state.compass.y} r={handleRadius} fill="#0f6e73" stroke="white" strokeWidth={lineWidth} />
          </>}
          {state.compass.centerReady && <circle cx={state.compass.x} cy={state.compass.y} r={3 / scale} fill="#0f6e73" pointerEvents="none" />}
          {state.compass.radiusReady && <circle cx={state.compass.x} cy={state.compass.y} r={state.compass.radius} fill="none" stroke="#0f6e73" strokeWidth={lineWidth} opacity=".45" pointerEvents="none" />}
          {compassPreview && state.compass.drawType === 'circle' && <circle cx={state.compass.x} cy={state.compass.y} r={state.compass.radius} fill="none" stroke={color} strokeWidth={width} />}
        </g>
      )}
      {visibleDraft && <g opacity=".85">{visibleDraft.type === 'line' ? <line x1={visibleDraft.x1} y1={visibleDraft.y1} x2={visibleDraft.x2} y2={visibleDraft.y2} stroke={visibleDraft.color} strokeWidth={visibleDraft.width} strokeDasharray={`${5 / scale} ${4 / scale}`} /> : visibleDraft.type === 'polyline' ? <polyline points={Array.from({ length: visibleDraft.points.length / 2 }, (_, index) => `${visibleDraft.points[index * 2]},${visibleDraft.points[index * 2 + 1]}`).join(' ')} fill="none" stroke={visibleDraft.color} strokeWidth={visibleDraft.width} /> : null}</g>}
    </svg>
  );
}

function angleReadout(rays: number[], enabled: boolean) {
  if (!enabled || rays.length < 2) return null;
  const difference = Math.abs(((rays[rays.length - 1] - rays[rays.length - 2] + 540) % 360) - 180);
  return `${Math.round(difference)}°`;
}
