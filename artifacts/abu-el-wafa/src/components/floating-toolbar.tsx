import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Brush as BrushIcon, Circle, Eraser, Eye, GripVertical, Hand, Highlighter, Minus, MousePointer2, Move, MoveUpRight,
  PanelBottom, PanelLeft, Crosshair, Keyboard, Maximize2, Minimize2, CircleDot, CircleOff, PanelRight, PanelTop, PenLine, PenTool, Pencil, Redo2, Square, Trash2, Type, Undo2, EyeOff, Eraser as ClearIcon,
} from 'lucide-react';
import { AnnShape } from '@/components/annotation-layer';
import type { Brush, ShapeTool, Tool } from '@/lib/annotations';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { InputMode } from '@/hooks/use-input-mode';
import type { ActionId } from '@/lib/remote';

export type Dock = 'top' | 'bottom' | 'left' | 'right' | 'float';
export interface ToolbarState { dock: Dock; x: number; y: number; hidden: boolean; style: 'classic' | 'compact' }
export const DEFAULT_TOOLBAR: ToolbarState = { dock: 'top', x: 80, y: 80, hidden: false, style: 'classic' };

export const TOOL_KEYS: Array<{ id: Tool; key: string }> = [
  { id: 'select', key: 'S' }, { id: 'pen', key: 'P' }, { id: 'highlight', key: 'H' }, { id: 'eraser', key: 'E' },
  { id: 'text', key: 'T' }, { id: 'line', key: 'L' }, { id: 'arrow', key: 'A' }, { id: 'rect', key: 'R' }, { id: 'ellipse', key: 'O' },
];

export const BRUSH_META: Record<Brush, { icon: typeof PenLine; ar: string; en: string }> = {
  pen: { icon: PenLine, ar: 'قلم حبر', en: 'Ballpoint pen' },
  pencil: { icon: Pencil, ar: 'قلم رصاص', en: 'Pencil' },
  marker: { icon: BrushIcon, ar: 'قلم عريض (ماركر)', en: 'Marker' },
  fountain: { icon: PenTool, ar: 'قلم ريشة', en: 'Fountain pen' },
};
const SHAPE_META: Record<ShapeTool, { icon: typeof Minus; ar: string; en: string; key: string }> = {
  line: { icon: Minus, ar: 'خط', en: 'Line', key: 'L' },
  arrow: { icon: MoveUpRight, ar: 'سهم', en: 'Arrow', key: 'A' },
  rect: { icon: Square, ar: 'مستطيل', en: 'Rectangle', key: 'R' },
  ellipse: { icon: Circle, ar: 'شكل بيضاوي', en: 'Ellipse', key: 'O' },
};
const SAMPLE = [4, 22, 14, 12, 26, 8, 38, 14, 50, 22, 62, 16, 74, 8];
const SAMPLE_W = [0.6, 0.8, 1.1, 1.25, 1, 0.75, 0.6];

interface Props {
  inputMode: InputMode; onInputMode: (mode: InputMode) => void;
  tool: Tool; brush: Brush; shape: ShapeTool; color: string; palette: string[]; level: number; widths: number[];
  selCount: number; canUndo: boolean; canRedo: boolean; canClear: boolean; clearLabel: string;
  state: ToolbarState; onState: (s: ToolbarState) => void;
  onTool: (t: Tool) => void; onBrush: (b: Brush) => void; onShape: (s: ShapeTool) => void;
  onColor: (c: string) => void; onLevel: (l: number) => void;
  onUndo: () => void; onRedo: () => void; onDelete: () => void; onClear: () => void;
  keys: Record<ActionId, string>;
  presenterOn: boolean; dotVisible: boolean; onTogglePresenter: () => void; onToggleDot: () => void;
  fullscreen: boolean; onFullscreen: () => void; onOpenSettings: () => void;
  filesOpen: boolean; onToggleFiles: () => void;
}
type Fly = 'pen' | 'shape' | 'color' | 'width' | 'dock' | null;

export function FloatingToolbar(p: Props) {
  const { t } = useSettings();
  const rootRef = useRef<HTMLDivElement>(null);
  const [fly, setFly] = useState<Fly>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const dragInfo = useRef<{ ox: number; oy: number; pw: number; ph: number; w: number; h: number; px: number; py: number } | null>(null);
  const { dock } = p.state;
  const vertical = dock === 'left' || dock === 'right';
  const tipSide = dock === 'top' ? 'bottom' : dock === 'bottom' ? 'top' : dock === 'left' ? 'right' : dock === 'right' ? 'left' : 'bottom';

  useEffect(() => {
    if (!fly) return;
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setFly(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFly(null); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [fly]);

  const parentBox = () => {
    const par = rootRef.current?.offsetParent as HTMLElement | null;
    return par ? par.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  };

  /* ---------- drag & snap ---------- */
  const onGripDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button > 0) return;
    const el = rootRef.current; if (!el) return;
    const r = el.getBoundingClientRect(); const pb = parentBox();
    dragInfo.current = { ox: e.clientX - r.left, oy: e.clientY - r.top, pw: pb.width, ph: pb.height, w: r.width, h: r.height, px: pb.left, py: pb.top };
    e.currentTarget.setPointerCapture(e.pointerId);
    setFly(null);
    setDrag({ x: r.left - pb.left, y: r.top - pb.top });
  };
  const onGripMove = (e: React.PointerEvent) => {
    const d = dragInfo.current; if (!d) return;
    setDrag({
      x: Math.max(0, Math.min(d.pw - d.w, e.clientX - d.px - d.ox)),
      y: Math.max(0, Math.min(d.ph - d.h, e.clientY - d.py - d.oy)),
    });
  };
  const onGripUp = (e: React.PointerEvent) => {
    const d = dragInfo.current; dragInfo.current = null;
    if (!d || !drag) { setDrag(null); return; }
    const cx = e.clientX - d.px, cy = e.clientY - d.py, SNAP = 64;
    let next: Dock = 'float';
    if (cy < SNAP) next = 'top';
    else if (cy > d.ph - SNAP) next = 'bottom';
    else if (cx < SNAP) next = 'left';
    else if (cx > d.pw - SNAP) next = 'right';
    p.onState({ ...p.state, dock: next, x: drag.x, y: drag.y });
    setDrag(null);
  };
  const onGripKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 40 : 12;
    const m: Record<string, [number, number]> = { ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] };
    const v = m[e.key]; if (!v) return;
    e.preventDefault(); e.stopPropagation();
    const el = rootRef.current; const pb = parentBox();
    const r = el?.getBoundingClientRect();
    const bx = dock === 'float' ? p.state.x : (r ? r.left - pb.left : 0);
    const by = dock === 'float' ? p.state.y : (r ? r.top - pb.top : 0);
    p.onState({ ...p.state, dock: 'float', x: Math.max(0, Math.min(pb.width - 60, bx + v[0])), y: Math.max(0, Math.min(pb.height - 40, by + v[1])) });
  };

  /* ---------- placement ---------- */
  let pos: CSSProperties;
  if (drag) pos = { left: drag.x, top: drag.y };
  else if (dock === 'top') pos = { top: 12, left: '50%', transform: 'translateX(-50%)' };
  else if (dock === 'bottom') pos = { bottom: 16, left: '50%', transform: 'translateX(-50%)' };
  else if (dock === 'left') pos = { left: 12, top: '50%', transform: 'translateY(-50%)' };
  else if (dock === 'right') pos = { right: 16, top: '50%', transform: 'translateY(-50%)' };
  else pos = { left: `min(${p.state.x}px, calc(100% - 64px))`, top: `min(${p.state.y}px, calc(100% - 52px))` };

  const below = dock !== 'bottom' && !(dock === 'float' && p.state.y > 320);
  const flyPos: CSSProperties = dock === 'left' ? { left: 'calc(100% + 10px)', top: '50%', transform: 'translateY(-50%)' }
    : dock === 'right' ? { right: 'calc(100% + 10px)', top: '50%', transform: 'translateY(-50%)' }
      : below ? { top: 'calc(100% + 10px)', left: '50%', transform: 'translateX(-50%)' }
        : { bottom: 'calc(100% + 10px)', left: '50%', transform: 'translateX(-50%)' };

  if (p.state.hidden) {
    return (
      <div ref={rootRef} className="absolute z-30" style={pos}>
        <TBtn side={tipSide} testId="button-show-toolbar" label={t('إظهار شريط الأدوات', 'Show toolbar')} shortcut={p.keys.toolbar} onClick={() => p.onState({ ...p.state, hidden: false })}
          className="size-10 rounded-full bg-[hsl(221_46%_9%/0.94)] border border-[hsl(var(--gold)/0.45)] text-[hsl(var(--gold))] shadow-[var(--shadow-lg)]">
          <Eye className="size-[18px]" />
        </TBtn>
      </div>
    );
  }

  const isShape = (['line', 'arrow', 'rect', 'ellipse'] as Tool[]).includes(p.tool);
  const ShapeIcon = SHAPE_META[p.shape].icon;
  const BrushI = BRUSH_META[p.brush].icon;
  const Sep = () => <div aria-hidden className={cn('toolbar-separator bg-[hsl(218_30%_24%)] shrink-0', vertical ? 'h-px w-6 my-1' : 'w-px h-6 mx-1')} />;
  const toggle = (f: Fly) => setFly((cur) => (cur === f ? null : f));

  return (
    <div
      ref={rootRef}
      data-testid="floating-toolbar"
      role="toolbar"
      aria-label={t('شريط أدوات التعليق', 'Annotation toolbar')}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      className={cn('absolute z-30 select-none', !drag && 'transition-[top,left,right,bottom] duration-200')}
      style={pos}
    >
      <div className={cn(
        'flex items-center gap-0.5 p-1 rounded-2xl border border-[hsl(218_30%_22%)] bg-[hsl(221_46%_8%/0.94)] backdrop-blur-md',
        'shadow-[0_16px_40px_-14px_hsl(222_60%_2%/0.9),inset_0_1px_0_hsl(40_30%_92%/0.05)]',
        vertical ? 'flex-col flex-wrap max-h-[calc(100dvh-90px)]' : 'flex-row flex-wrap justify-center max-w-[calc(100vw-24px)]',
        p.state.style === 'compact' && 'toolbar-compact',
        drag && 'ring-1 ring-[hsl(var(--gold)/0.6)]',
      )} data-toolbar-style={p.state.style}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" data-testid="button-toolbar-grip" aria-label={t('اسحب لتحريك الشريط، أو استخدم الأسهم', 'Drag to move, or use arrow keys')}
              onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp} onKeyDown={onGripKey}
              className={cn('grid place-items-center rounded-lg text-[hsl(216_16%_50%)] hover:text-[hsl(var(--gold))] cursor-grab active:cursor-grabbing touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))]', vertical ? 'h-5 w-9' : 'w-5 h-9')}>
              <GripVertical className={cn('size-4', vertical && 'rotate-90')} />
            </button>
          </TooltipTrigger>
          <TooltipContent side={tipSide}>{t('اسحب للتحريك؛ أفلته قرب حافة للالتصاق', 'Drag; drop near an edge to dock')}</TooltipContent>
        </Tooltip>

        <div role="group" aria-label={`${t('وضع الإدخال', 'Input mode')}${p.keys.toggleMode ? ` — ${p.keys.toggleMode}` : ''}`} className={cn('flex gap-1 rounded-xl bg-secondary/60 p-1', vertical && 'flex-col')}>
          {(['scroll', 'write'] as const).map((mode) => (
            <button key={mode} type="button" data-testid={`input-mode-${mode}`} aria-pressed={p.inputMode === mode}
              title={`${mode === 'scroll' ? t('السحب يمرر الصفحات بدون رسم', 'Drag scrolls without ink') : t('السحب يكتب؛ عجلة الماوس تمرر. قدرات الضغط تعتمد على الجهاز.', 'Drag writes; wheel scrolls. Pressure depends on hardware.')}${p.keys.toggleMode ? ` — ${p.keys.toggleMode}` : ''}${p.presenterOn ? ` — ${t('معلّق أثناء مؤشر العرض', 'paused while pointer is on')}` : ''}`}
              onClick={() => p.onInputMode(mode)}
              className={cn('flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring', p.presenterOn && 'opacity-60', p.inputMode === mode ? 'bg-primary text-primary-foreground ring-1 ring-[hsl(var(--gold))]' : 'text-muted-foreground hover:bg-secondary')}>
              {mode === 'scroll' ? <Hand className="size-3.5 shrink-0" /> : <PenLine className="size-3.5 shrink-0" />}
              <span className="leading-tight text-center">{mode === 'scroll' ? 'SCROLL' : 'WRITE'}<span className="block text-[9px] font-normal">{mode === 'scroll' ? 'تمرير' : 'كتابة'}</span></span>
            </button>
          ))}
        </div>

        <TBtn side={tipSide} testId="button-presenter-pointer" label={p.presenterOn ? t('إيقاف مؤشر العرض (يعود الحبر)', 'Pointer off (ink returns)') : t('مؤشر العرض — لا يكتب شيئاً', 'Presenter pointer — never writes')} shortcut={p.keys.toggleLaser}
          active={p.presenterOn} onClick={p.onTogglePresenter} className={cn('toolbar-classic-only', p.presenterOn && 'bg-[hsl(5_70%_45%)] text-[hsl(40_40%_97%)] shadow-[inset_0_-2px_0_hsl(var(--gold))] hover:bg-[hsl(5_70%_50%)]')}>
          <Crosshair className="size-[18px]" />
        </TBtn>
        {p.presenterOn && (
          <TBtn side={tipSide} testId="button-pointer-dot" label={p.dotVisible ? t('إخفاء النقطة', 'Dismiss dot') : t('إظهار النقطة', 'Show dot')} shortcut={p.dotVisible ? p.keys.clearLaser : p.keys.toggleLaser} active={p.dotVisible} onClick={p.onToggleDot} className="toolbar-classic-only">
            {p.dotVisible ? <CircleDot className="size-[18px]" /> : <CircleOff className="size-[18px]" />}
          </TBtn>
        )}
        <Sep />

        <TBtn side={tipSide} testId="tool-select" label={t('تحديد (لاسو)', 'Select / lasso')} shortcut={p.keys.toolSelect} active={p.tool === 'select'} onClick={() => p.onTool('select')}><MousePointer2 className="size-[18px]" /></TBtn>

        <div className="relative">
          <TBtn side={tipSide} testId="tool-pen" label={`${t(BRUSH_META[p.brush].ar, BRUSH_META[p.brush].en)} — ${t('انقر مجدداً للأنواع', 'click again for types')}`} shortcut={p.keys.toolPen}
            active={p.tool === 'pen'} more expanded={fly === 'pen'} onClick={() => (p.tool === 'pen' ? toggle('pen') : p.onTool('pen'))}>
            <BrushI className="size-[18px]" />
          </TBtn>
          {fly === 'pen' && (
            <Flyout style={flyPos} label={t('نوع القلم', 'Pen type')}>
              <div className="grid gap-1 w-56">
                {(Object.keys(BRUSH_META) as Brush[]).map((b) => {
                  const m = BRUSH_META[b];
                  return (
                    <button key={b} type="button" data-testid={`brush-${b}`} aria-pressed={p.brush === b} onClick={() => { p.onBrush(b); setFly(null); }}
                      className={cn('flex items-center gap-2.5 h-11 px-2 rounded-lg text-start transition-colors', p.brush === b ? 'bg-[hsl(var(--petrol)/0.25)] text-foreground ring-1 ring-[hsl(var(--petrol))]' : 'hover:bg-secondary text-muted-foreground hover:text-foreground')}>
                      <m.icon className="size-4 shrink-0" />
                      <span className="text-sm flex-1">{t(m.ar, m.en)}</span>
                      <svg viewBox="0 0 80 30" className="w-20 h-7 rounded bg-[hsl(var(--paper))]" aria-hidden>
                        <AnnShape o={{ id: b, type: 'pen', brush: b, color: '#13213a', width: b === 'marker' ? 5 : b === 'pencil' ? 1.8 : 2.4, points: SAMPLE, widths: b === 'fountain' ? SAMPLE_W : undefined }} />
                      </svg>
                    </button>
                  );
                })}
              </div>
            </Flyout>
          )}
        </div>

        <TBtn side={tipSide} testId="tool-highlight" label={t('قلم تظليل', 'Highlighter')} shortcut={p.keys.toolHighlight} active={p.tool === 'highlight'} onClick={() => p.onTool('highlight')}><Highlighter className="size-[18px]" /></TBtn>
        <TBtn side={tipSide} testId="tool-eraser" label={t('ممحاة', 'Eraser')} shortcut={p.keys.toolEraser} active={p.tool === 'eraser'} onClick={() => p.onTool('eraser')}><Eraser className="size-[18px]" /></TBtn>

        <div className="relative">
          <TBtn side={tipSide} testId="tool-shape" label={`${t('الأشكال', 'Shapes')}: ${t(SHAPE_META[p.shape].ar, SHAPE_META[p.shape].en)}`} shortcut={SHAPE_META[p.shape].key}
            active={isShape} more expanded={fly === 'shape'} onClick={() => (isShape ? toggle('shape') : p.onTool(p.shape))}>
            <ShapeIcon className="size-[18px]" />
          </TBtn>
          {fly === 'shape' && (
            <Flyout style={flyPos} label={t('الأشكال', 'Shapes')}>
              <div className={cn('flex gap-1', vertical && 'flex-col')}>
                {(Object.keys(SHAPE_META) as ShapeTool[]).map((s) => {
                  const m = SHAPE_META[s];
                  return (
                    <TBtn key={s} side={tipSide} testId={`tool-${s}`} label={t(m.ar, m.en)} shortcut={m.key} active={p.tool === s} onClick={() => { p.onShape(s); setFly(null); }}>
                      <m.icon className="size-[18px]" />
                    </TBtn>
                  );
                })}
              </div>
              <p className="text-[10.5px] text-muted-foreground mt-1.5 text-center">{t('Shift لتقييد الزاوية والنسبة', 'Shift constrains angle / ratio')}</p>
            </Flyout>
          )}
        </div>

        <TBtn side={tipSide} testId="tool-text" label={t('نص', 'Text')} shortcut="T" active={p.tool === 'text'} onClick={() => p.onTool('text')} className="toolbar-classic-only"><Type className="size-[18px]" /></TBtn>

        <Sep />

        <div className="toolbar-compact-swatches hidden items-center gap-1 px-1" role="group" aria-label={t('ألوان سريعة', 'Quick colors')}>
          {p.palette.slice(0, 5).map((c) => (
            <button key={c} type="button" data-testid={`quick-color-${c.slice(1)}`} aria-label={c} aria-pressed={p.color === c} onClick={() => p.onColor(c)}
              className={cn('size-6 rounded-full ring-offset-2 ring-offset-[hsl(219_40%_13%)] transition-transform hover:scale-110', p.color === c && 'ring-2 ring-[hsl(var(--gold))]')}
              style={{ background: c, boxShadow: 'inset 0 0 0 1px hsl(0 0% 100% / .15)' }} />
          ))}
        </div>
        <div className="toolbar-compact-width hidden items-center gap-0.5 px-1" role="group" aria-label={t('سماكة سريعة', 'Quick stroke widths')}>
          {[0, 1, 3].map((lv) => (
            <button key={lv} type="button" data-testid={`quick-width-${lv}`} aria-label={`${t('السماكة', 'Width')} ${p.widths[lv]}`} aria-pressed={p.level === lv} onClick={() => p.onLevel(lv)}
              className={cn('size-7 grid place-items-center rounded-md hover:bg-secondary', p.level === lv && 'bg-secondary ring-1 ring-[hsl(var(--gold))]')}>
              <span className="rounded-full" style={{ width: Math.min(18, 3 + p.widths[lv] * 1.2), height: Math.min(18, 3 + p.widths[lv] * 1.2), background: p.color }} />
            </button>
          ))}
        </div>

        <div className="relative toolbar-classic-only">
          <TBtn side={tipSide} testId="button-color" label={t('اللون', 'Color')} expanded={fly === 'color'} onClick={() => toggle('color')}>
            <span className="size-5 rounded-full ring-2 ring-[hsl(218_30%_30%)]" style={{ background: p.color }} />
          </TBtn>
          {fly === 'color' && (
            <Flyout style={flyPos} label={t('الألوان', 'Colors')}>
              <div className="grid grid-cols-4 gap-2 p-0.5" role="radiogroup" aria-label={t('الألوان', 'Colors')}>
                {p.palette.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={p.color === c} aria-label={c} data-testid={`color-${c.slice(1)}`} onClick={() => { p.onColor(c); setFly(null); }}
                    className={cn('size-8 rounded-full transition-transform duration-150 hover:scale-110 ring-offset-2 ring-offset-[hsl(219_40%_13%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--petrol))]', p.color === c && 'ring-2 ring-[hsl(var(--gold))]')}
                    style={{ background: c, boxShadow: 'inset 0 0 0 1px hsl(0 0% 100% / .15)' }} />
                ))}
              </div>
              {p.selCount > 0 && <p className="text-[10.5px] text-[hsl(var(--gold))] mt-2 text-center">{t('يُطبَّق على المحدد', 'Applies to selection')}</p>}
            </Flyout>
          )}
        </div>

        <div className="relative toolbar-classic-only">
          <TBtn side={tipSide} testId="button-width" label={t('السماكة', 'Stroke width')} expanded={fly === 'width'} onClick={() => toggle('width')}>
            {p.tool === 'text'
              ? <span className="font-semibold text-[15px] leading-none">ع</span>
              : <span className="rounded-full bg-current" style={{ width: 5 + p.level * 3, height: 5 + p.level * 3 }} />}
          </TBtn>
          {fly === 'width' && (
            <Flyout style={flyPos} label={t('السماكة', 'Stroke width')}>
              <div className={cn('flex gap-1', vertical && 'flex-col')} role="radiogroup" aria-label={t('السماكة', 'Stroke width')}>
                {[0, 1, 2, 3].map((lv) => (
                  <button key={lv} type="button" role="radio" aria-checked={p.level === lv} data-testid={`size-${lv}`} aria-label={`${t('السماكة', 'Width')} ${p.widths[lv]}`} onClick={() => { p.onLevel(lv); setFly(null); }}
                    className={cn('size-10 grid place-items-center rounded-lg transition-colors', p.level === lv ? 'bg-[hsl(var(--petrol)/0.3)] text-foreground ring-1 ring-[hsl(var(--petrol))]' : 'text-muted-foreground hover:bg-secondary')}>
                    {p.tool === 'text'
                      ? <span className="font-semibold" style={{ fontSize: 10 + lv * 3 }}>ع</span>
                      : <span className="rounded-full" style={{ width: Math.min(24, 2 + p.widths[lv] * 1.6), height: Math.min(24, 2 + p.widths[lv] * 1.6), background: p.color }} />}
                  </button>
                ))}
              </div>
            </Flyout>
          )}
        </div>

        <Sep />
        <TBtn side={tipSide} testId="button-undo" label={t('تراجع', 'Undo')} shortcut={p.keys.undo} onClick={p.onUndo} disabled={!p.canUndo} className="toolbar-classic-only"><Undo2 className="size-[18px]" /></TBtn>
        <TBtn side={tipSide} testId="button-redo" label={t('إعادة', 'Redo')} shortcut={p.keys.redo} onClick={p.onRedo} disabled={!p.canRedo} className="toolbar-classic-only"><Redo2 className="size-[18px]" /></TBtn>
        {p.selCount > 0 && (
          <TBtn side={tipSide} testId="button-delete-selection" label={`${t('حذف المحدد', 'Delete selection')} (${p.selCount})`} shortcut="Delete" onClick={p.onDelete} className="toolbar-classic-only">
            <span className="relative"><Trash2 className="size-[18px] text-[hsl(5_70%_68%)]" /><span data-testid="text-selection-count" className="absolute -top-2 -end-2.5 min-w-4 h-4 px-1 rounded-full bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)] text-[9.5px] font-bold grid place-items-center font-mono-num">{p.selCount}</span></span>
          </TBtn>
        )}
        <TBtn side={tipSide} testId="button-clear-page" label={p.clearLabel} onClick={p.onClear} disabled={!p.canClear} className="toolbar-classic-only"><ClearIcon className="size-[18px] opacity-70" /></TBtn>

        <Sep />
        <div className="relative toolbar-classic-only">
          <TBtn side={tipSide} testId="button-toolbar-dock" label={t('موضع الشريط', 'Toolbar position')} expanded={fly === 'dock'} onClick={() => toggle('dock')}><Move className="size-[17px]" /></TBtn>
          {fly === 'dock' && (
            <Flyout style={flyPos} label={t('موضع الشريط', 'Toolbar position')}>
              <div className="grid grid-cols-3 gap-1 w-[132px]">
                <span />
                <DockBtn label={t('أعلى', 'Top')} id="top" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d }); setFly(null); }}><PanelTop className="size-4" /></DockBtn>
                <span />
                <DockBtn label={t('يسار', 'Left')} id="left" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d }); setFly(null); }}><PanelLeft className="size-4" /></DockBtn>
                <DockBtn label={t('عائم حر', 'Floating')} id="float" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d }); setFly(null); }}><Move className="size-4" /></DockBtn>
                <DockBtn label={t('يمين', 'Right')} id="right" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d }); setFly(null); }}><PanelRight className="size-4" /></DockBtn>
                <span />
                <DockBtn label={t('أسفل', 'Bottom')} id="bottom" cur={dock} onPick={(d) => { p.onState({ ...p.state, dock: d }); setFly(null); }}><PanelBottom className="size-4" /></DockBtn>
                <span />
              </div>
            </Flyout>
          )}
        </div>
        <TBtn side={tipSide} testId="button-toolbar-fullscreen" label={p.fullscreen ? t('الخروج من ملء الشاشة', 'Exit fullscreen') : t('ملء الشاشة', 'Fullscreen')} shortcut={p.keys.fullscreen} active={p.fullscreen} onClick={p.onFullscreen} className="toolbar-classic-only">
          {p.fullscreen ? <Minimize2 className="size-[17px]" /> : <Maximize2 className="size-[17px]" />}
        </TBtn>
        <TBtn side={tipSide} testId="button-toggle-files-sidebar" label={t('عرض الملفات الجانبي', 'Show file sidebar')} shortcut={p.keys.toggleFiles} active={p.filesOpen} onClick={p.onToggleFiles} className="toolbar-classic-only">
          <PanelRight className="size-[17px]" />
        </TBtn>
        <TBtn side={tipSide} testId="button-toolbar-style" label={p.state.style === 'classic' ? t('التحويل إلى الشريط المختصر', 'Switch to compact toolbar') : t('التحويل إلى شريط الأدوات الكامل', 'Switch to full toolbar')} active={p.state.style === 'compact'} onClick={() => p.onState({ ...p.state, style: p.state.style === 'classic' ? 'compact' : 'classic' })}>
          <PanelTop className="size-[17px]" />
        </TBtn>
        <TBtn side={tipSide} testId="button-toolbar-shortcuts" label={t('الاختصارات والريموت والمؤشر', 'Shortcuts, remote & pointer')} onClick={() => { setFly(null); p.onOpenSettings(); }} className="toolbar-classic-only"><Keyboard className="size-[17px]" /></TBtn>
        <TBtn side={tipSide} testId="button-hide-toolbar" label={t('إخفاء الشريط', 'Hide toolbar')} shortcut={p.keys.toolbar} onClick={() => { setFly(null); p.onState({ ...p.state, hidden: true }); }}><EyeOff className="size-[17px]" /></TBtn>
      </div>
    </div>
  );
}

function Flyout({ children, style, label }: { children: ReactNode; style: CSSProperties; label: string }) {
  return (
    <div role="dialog" aria-label={label} className="absolute z-40" style={style}>
      <div className="rise p-2 rounded-xl border border-[hsl(218_30%_24%)] bg-[hsl(219_40%_13%/0.98)] shadow-[0_20px_44px_-16px_hsl(222_60%_2%/0.95)]">
        {children}
      </div>
    </div>
  );
}

function DockBtn({ id, cur, label, onPick, children }: { id: Dock; cur: Dock; label: string; onPick: (d: Dock) => void; children: ReactNode }) {
  return (
    <button type="button" data-testid={`button-dock-${id}`} aria-label={label} title={label} aria-pressed={cur === id} onClick={() => onPick(id)}
      className={cn('size-10 grid place-items-center rounded-lg transition-colors', cur === id ? 'bg-[hsl(var(--gold))] text-[hsl(220_45%_10%)]' : 'text-muted-foreground hover:bg-secondary hover:text-foreground')}>
      {children}
    </button>
  );
}

function TBtn({ children, label, shortcut, onClick, active, disabled, testId, side, more, expanded, className }: {
  children: ReactNode; label: string; shortcut?: string; onClick: () => void; active?: boolean; disabled?: boolean;
  testId: string; side: 'top' | 'bottom' | 'left' | 'right'; more?: boolean; expanded?: boolean; className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-testid={testId}
          aria-label={shortcut ? `${label} (${shortcut})` : label}
          aria-pressed={active}
          aria-expanded={expanded}
          onClick={onClick}
          disabled={disabled}
          className={cn(
            'relative shrink-0 size-9 grid place-items-center rounded-xl transition-[background-color,color,transform] duration-150 active:scale-95',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[hsl(var(--gold))] disabled:opacity-30 disabled:pointer-events-none',
            active ? 'bg-primary text-primary-foreground shadow-[inset_0_-2px_0_hsl(var(--gold))]' : 'text-[hsl(216_16%_68%)] hover:text-foreground hover:bg-secondary',
            className,
          )}
        >
          {children}
          {more && active && <span aria-hidden className="absolute bottom-1 end-1 size-0 border-s-[4px] border-t-[4px] border-s-transparent border-t-transparent border-b-[4px] border-b-[hsl(var(--gold))] border-e-[4px] border-e-[hsl(var(--gold))]" />}
        </button>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}{shortcut && <span className="opacity-60 font-mono-num ms-1.5">{shortcut}</span>}</TooltipContent>
    </Tooltip>
  );
}
