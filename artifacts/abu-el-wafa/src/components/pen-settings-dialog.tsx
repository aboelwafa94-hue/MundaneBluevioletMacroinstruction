import { useEffect, useRef, useState } from 'react';
import { Activity, Check, Eraser, PenLine, RotateCcw, X, Zap } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { Slider } from '@/components/ui/slider';
import { PenStroke } from '@/components/annotation-pen-stroke';
import {
  filterPenPoint, orderAndDedupePointerSamples, shouldStartNewPenSegment, TACT_OPTIMIZED_SETTINGS,
  type PenSettings, type PressureCapability,
} from '@/lib/pen-settings';
import { pressureWidthFactor } from '@/lib/drawing-tool-settings';
import type { StrokeObj } from '@/lib/annotations';
import { pressureReportForInput, type PressureInputReport } from '@/lib/pen-pressure-diagnostics';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

type TestKind = 'straight' | 'fast' | 'circle' | 'arabic';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: PenSettings;
  onSettings: (settings: PenSettings) => void;
  pressureCapability: PressureCapability;
  onPressureCapability: (capability: PressureCapability) => void;
}

const TESTS: { id: TestKind; ar: string; en: string }[] = [
  { id: 'straight', ar: 'خط مستقيم', en: 'Straight line' },
  { id: 'fast', ar: 'خط سريع', en: 'Fast line' },
  { id: 'circle', ar: 'دائرة', en: 'Circle' },
  { id: 'arabic', ar: 'كتابة عربية', en: 'Arabic writing' },
];

export function PenSettingsDialog({ open, onOpenChange, settings, onSettings, pressureCapability, onPressureCapability }: Props) {
  const { t } = useSettings();
  const patch = (next: Partial<PenSettings>) => onSettings({ ...settings, ...next });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ToolSettingsPanel asChild variant="dialog">
      <DialogContent data-testid="pen-settings-dialog" dir="rtl" className="max-w-5xl w-[min(960px,calc(100vw-24px))] border-border bg-card text-card-foreground">
        <DialogHeader>
          <div className="flex items-start justify-between gap-3">
            <DialogTitle className="flex items-center gap-2 font-display text-xl">
              <PenLine className="size-5 text-[hsl(var(--petrol))]" />
              {t('إعدادات قلم TACT', 'TACT pen settings')}
            </DialogTitle>
            <button type="button" data-testid="button-close-pen-settings" aria-label={t('إغلاق إعدادات القلم', 'Close pen settings')} onClick={() => onOpenChange(false)} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <DialogDescription>{t('إعدادات مستقلة عن وضع SCROLL / WRITE وشريط الأدوات. التغييرات محفوظة محليًا على هذا الجهاز.', 'Separate from SCROLL / WRITE and the floating toolbar. Changes are saved locally on this device.')}</DialogDescription>
        </DialogHeader>

        <section className="rounded-xl border border-[hsl(var(--petrol)/0.45)] bg-[hsl(var(--petrol)/0.09)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <Zap className="size-4 text-[hsl(var(--gold))]" />
                {t('الوضع المحسّن لقلم TACT', 'TACT Optimized Mode')}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">{t('سريع، أقل تأخير، بلا تنعيم إضافي أو إصلاح تلقائي للفجوات. تقدر تعدّل كل اختيار بعد التطبيق.', 'Fast, low-latency, with no extra smoothing or automatic gap repair. You can adjust every setting afterward.')}</p>
            </div>
            <button type="button" data-testid="button-tact-optimized" onClick={() => onSettings({ ...TACT_OPTIMIZED_SETTINGS, handwritingConversionMode: settings.handwritingConversionMode })}
              className="h-9 shrink-0 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              {t('تطبيق وضع TACT', 'Apply TACT preset')}
            </button>
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
          <div className="space-y-4">
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">{t('سرعة معالجة حركة القلم', 'Pen speed preset')}</h3>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('سرعة القلم', 'Pen speed')}>
                {([
                  { id: 'fast', ar: 'سريع', en: 'Fast' },
                  { id: 'balanced', ar: 'متوازن', en: 'Balanced' },
                  { id: 'precise', ar: 'دقيق', en: 'Precise' },
                ] as const).map((option) => (
                  <Choice key={option.id} id={`pen-speed-${option.id}`} label={t(option.ar, option.en)} selected={settings.speedPreset === option.id} onClick={() => patch({ speedPreset: option.id })} />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{t('السريع يقلل النقاط المتقاربة، والدقيق يحتفظ بتفاصيل أكثر.', 'Fast skips more near-duplicate samples; Precise keeps more detail.')}</p>
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="pen-smoothing" className="text-sm font-semibold">{t('تنعيم الخط', 'Stroke smoothing')}</label>
                <output data-testid="text-pen-smoothing" htmlFor="pen-smoothing" className="font-mono-num text-sm text-[hsl(var(--gold))]">{settings.smoothing}%</output>
              </div>
              <Slider id="pen-smoothing" data-testid="slider-pen-smoothing" aria-label={t('تنعيم الخط', 'Stroke smoothing')} min={0} max={100} step={1} value={[settings.smoothing]} onValueChange={([value]) => patch({ smoothing: value ?? 0 })} />
              <div className="flex justify-between text-[11px] text-muted-foreground"><span>0%</span><span>{t('بدون تنعيم', 'None')}</span><span>100%</span></div>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">{t('تثبيت الخط', 'Stroke stabilizer')}</h3>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('مستوى تثبيت الخط', 'Stroke stabilization level')}>
                {([
                  { id: 'low', ar: 'منخفض', en: 'Low' },
                  { id: 'medium', ar: 'متوسط', en: 'Medium' },
                  { id: 'high', ar: 'مرتفع', en: 'High' },
                ] as const).map((option) => (
                  <Choice key={option.id} id={`pen-stabilizer-${option.id}`} label={t(option.ar, option.en)} selected={settings.stabilizer === option.id} onClick={() => patch({ stabilizer: option.id })} />
                ))}
              </div>
            </section>

            <div className="space-y-2">
              <ToggleRow id="pen-low-latency" testId="toggle-pen-low-latency" checked={settings.lowLatency} onChange={(value) => patch({ lowLatency: value })} title={t('أقل تأخير', 'Low latency')} detail={t('أولوية للاستجابة السريعة؛ إيقافه يضيف تنعيمًا بسيطًا.', 'Prioritizes immediate response; turning it off adds a little smoothing.')} />
              <ToggleRow id="pen-predict-stroke" testId="toggle-pen-predict-stroke" checked={settings.predictStroke} onChange={(value) => patch({ predictStroke: value })} title={t('توقّع حركة القلم', 'Pen prediction')} detail={t('يرسم الخط قليلًا أمام رأس القلم لتقليل التأخر. مرئي فقط ولا يُحفظ.', 'Draws the line slightly ahead of the pen tip to reduce lag. Visual only, never saved.')} />
              <ToggleRow id="pen-handwriting-enhancement" testId="toggle-pen-handwriting-enhancement" checked={settings.handwritingEnhancement} onChange={(value) => patch({ handwritingEnhancement: value })} title={t('تحسين الكتابة', 'Handwriting enhancement')} detail={t('تنظيف خفيف للارتجاجات الصغيرة عند حفظ الخط.', 'Applies light cleanup to small jitters when saving strokes.')} />
            </div>

            <section className="space-y-2 rounded-xl border border-border bg-background/30 p-3">
              <h3 className="text-sm font-semibold">{t('تحويل الخط إلى نص', 'Handwriting to text')}</h3>
              <p className="text-xs text-muted-foreground">
                {t('الوضع اليدوي يفتح نتيجة OCR المحلية للمراجعة والتصحيح قبل التبديل. الحبر الأصلي يبقى قابلًا للاستعادة.', 'Manual mode opens local OCR for review and correction before replacing the strokes. Original ink remains recoverable.')}
              </p>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('وضع تحويل الخط', 'Handwriting conversion mode')}>
                {([
                  { id: 'off', label: t('إيقاف', 'Off') },
                  { id: 'manual', label: t('يدوي', 'Manual') },
                ] as const).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`handwriting-mode-${option.id}`}
                    aria-pressed={settings.handwritingConversionMode === option.id}
                    onClick={() => patch({ handwritingConversionMode: option.id })}
                    className={cn(
                      'min-h-10 rounded-lg border px-2 text-sm transition-colors',
                      settings.handwritingConversionMode === option.id
                        ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/0.16)] font-semibold text-foreground'
                        : 'border-border bg-background/50 text-muted-foreground hover:bg-secondary',
                    )}
                  >
                    {option.label}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="handwriting-mode-automatic"
                  aria-disabled="true"
                  disabled
                  title={t('غير متاح حتى تثبت دقة التعرف على الكتابة اليدوية.', 'Unavailable until handwriting recognition accuracy is validated.')}
                  className="min-h-10 cursor-not-allowed rounded-lg border border-border bg-muted/40 px-2 text-sm text-muted-foreground/60"
                >
                  {t('تلقائي', 'Automatic')}
                </button>
              </div>
              <p className="text-[11px] text-amber-800 dark:text-amber-200">
                {t('دقة التعرف على الخط العربي والإنجليزي والمختلط غير مثبتة؛ راجع كل كلمة. التحويل التلقائي معطل.', 'Arabic, English, and mixed handwriting accuracy is not validated; review every word. Automatic conversion is disabled.')}
              </p>
            </section>

            <section className="space-y-2 rounded-xl border border-border bg-background/30 p-3">
              <h3 className="text-sm font-semibold">{t('ضغط القلم', 'Pen pressure')}</h3>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('التعامل مع ضغط القلم', 'Pressure handling')}>
                <Choice id="pen-pressure-auto" label={t('تلقائي', 'Auto')} selected={settings.pressureMode === 'auto'} onClick={() => patch({ pressureMode: 'auto' })} />
                <Choice id="pen-pressure-off" label={t('إيقاف', 'Off')} selected={settings.pressureMode === 'off'} onClick={() => patch({ pressureMode: 'off' })} />
              </div>
              <PressureNotice capability={pressureCapability} enabled={settings.pressureMode === 'auto'} />
            </section>

            <section className="space-y-2 rounded-xl border border-border bg-background/30 p-3">
              <ToggleRow id="pen-gap-repair" testId="toggle-pen-gap-repair" checked={settings.gapRepair} onChange={(value) => patch({ gapRepair: value })} title={t('إصلاح الفجوات الصغيرة', 'Repair small gaps')} detail={t('استيفاء محافظ داخل الضغطة الواحدة فقط. رفع القلم يبدأ خطًا جديدًا دائمًا.', 'Conservative interpolation within one continuous press only. Lifting the pen always starts a new stroke.')} />
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="pen-gap-limit" className="text-xs text-muted-foreground">{t('أقصى مسافة قبل فصل المسار', 'Maximum gap before splitting')}</label>
                <output data-testid="text-pen-gap-limit" htmlFor="pen-gap-limit" className="shrink-0 font-mono-num text-xs">{settings.maxGapPx} px</output>
              </div>
              <Slider id="pen-gap-limit" data-testid="slider-pen-gap-limit" aria-label={t('أقصى مسافة للفجوة', 'Maximum pen gap')} min={4} max={64} step={1} value={[settings.maxGapPx]} onValueChange={([value]) => patch({ maxGapPx: value ?? 24 })} />
              <p className="text-[11px] text-muted-foreground">{t('الفجوات الأكبر تفصل المسار بدل رسم وصلة طويلة. الإعداد الافتراضي محافظ والإصلاح التلقائي متوقف.', 'Larger gaps split the path instead of drawing a long connector. The default is conservative and automatic repair is off.')}</p>
            </section>
          </div>

          <TestPenWorkspace
            open={open}
            settings={settings}
            onPressureCapability={onPressureCapability}
          />
        </div>
      </DialogContent>
      </ToolSettingsPanel>
    </Dialog>
  );
}

function Choice({ id, label, selected, onClick }: { id: string; label: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" id={id} data-testid={id} role="radio" aria-checked={selected} onClick={onClick}
      className={cn('min-h-9 rounded-lg border px-2 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[hsl(var(--gold))]',
        selected ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/0.2)] text-foreground' : 'border-border bg-background/30 text-muted-foreground hover:bg-secondary')}>
      {label}
    </button>
  );
}

function ToggleRow({ id, testId, checked, onChange, title, detail }: { id: string; testId: string; checked: boolean; onChange: (value: boolean) => void; title: string; detail: string }) {
  const { t } = useSettings();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/30 p-3">
      <input id={id} data-testid={testId} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--petrol))]" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{detail}</span>
      </span>
      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px]', checked ? 'bg-[hsl(var(--petrol)/0.18)] text-foreground' : 'bg-secondary text-muted-foreground')}>{checked ? t('مفعل', 'On') : t('متوقف', 'Off')}</span>
    </label>
  );
}

function PressureNotice({ capability, enabled }: { capability: PressureCapability; enabled: boolean }) {
  const { t } = useSettings();
  const message = !enabled
    ? t('الضغط متوقف؛ سمك الخط موحّد.', 'Pressure is off; stroke width is uniform.')
    : capability === 'available'
      ? t('اكتشفنا قيم ضغط متغيرة من القلم. العرض يتغير فقط مع بياناته الفعلية.', 'Variable pen-pressure data was detected. Width changes only from actual device data.')
      : capability === 'unavailable'
        ? t('الجهاز لم يرسل بيانات ضغط قلم؛ نستخدم سمكًا موحّدًا.', 'No pen-pressure data was received; uniform width is used.')
        : t('لم يُكتشف ضغط متغير بعد؛ يظل سمك الخط موحّدًا حتى تصل بيانات فعلية.', 'No variable pressure detected yet; width stays uniform until real pressure data arrives.');
  return (
    <p data-testid="text-pressure-capability" role="status" className="flex items-start gap-2 text-xs text-muted-foreground">
      {capability === 'available' && enabled ? <Check className="mt-0.5 size-3.5 shrink-0 text-[hsl(var(--petrol))]" /> : <Activity className="mt-0.5 size-3.5 shrink-0 text-[hsl(var(--gold))]" />}
      <span>{message}</span>
    </p>
  );
}

interface TestPoint { x: number; y: number }
interface ActiveTest {
  pointerId: number; pointerType: string; last: TestPoint; filtered: TestPoint; lastX: number; lastY: number;
  lastTime: number; count: number; maxGap: number; largeGaps: number; intervalSum: number; intervalCount: number;
  pressureMin: number; pressureMax: number;
  stroke: StrokeObj;
  isPrimary: boolean; eraserDetected: boolean; buttonValues: number[]; buttonsValues: number[];
  fields: PointerFieldRanges;
}
const POINTER_NUMERIC_FIELDS = ['pressure', 'tangentialPressure', 'tiltX', 'tiltY', 'twist', 'width', 'height'] as const;
type PointerNumericField = typeof POINTER_NUMERIC_FIELDS[number];
interface PointerFieldRange { min: number; max: number; last: number }
type PointerFieldRanges = Partial<Record<PointerNumericField, PointerFieldRange>>;
interface TestMetrics {
  samples: number; maxGap: number; largeGaps: number; averageInterval: number; pointerType: string; pressure: PressureCapability;
  pointerId: number; isPrimary: boolean; eraserDetected: boolean; buttonValues: number[]; buttonsValues: number[];
  fields: PointerFieldRanges;
}

function observePointerEvent(state: ActiveTest, event: PointerEvent) {
  state.isPrimary = event.isPrimary;
  if (!state.buttonValues.includes(event.button)) state.buttonValues.push(event.button);
  if (!state.buttonsValues.includes(event.buttons)) state.buttonsValues.push(event.buttons);
  if (event.pointerType === 'pen' && (event.button === 5 || (event.buttons & 32) !== 0)) state.eraserDetected = true;
  for (const field of POINTER_NUMERIC_FIELDS) {
    const value = event[field];
    if (!Number.isFinite(value)) continue;
    const range = state.fields[field];
    if (range) {
      range.min = Math.min(range.min, value);
      range.max = Math.max(range.max, value);
      range.last = value;
    } else {
      state.fields[field] = { min: value, max: value, last: value };
    }
  }
}

export function TestPenWorkspace({ open, settings, onPressureCapability, onPressureReport }: {
  open: boolean;
  settings: PenSettings;
  onPressureCapability: (capability: PressureCapability) => void;
  onPressureReport?: (report: PressureInputReport) => void;
}) {
  const { t } = useSettings();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const active = useRef<ActiveTest | null>(null);
  const nextStrokeId = useRef(0);
  const [test, setTest] = useState<TestKind>('straight');
  const [metrics, setMetrics] = useState<TestMetrics | null>(null);
  const [strokes, setStrokes] = useState<StrokeObj[]>([]);
  const [draftStroke, setDraftStroke] = useState<StrokeObj | null>(null);
  const width = 900, height = 340;

  const drawGuide = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#fbfaf5';
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.strokeStyle = '#d8ded9';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 8]);
    if (test === 'straight') {
      ctx.beginPath(); ctx.moveTo(90, 170); ctx.lineTo(810, 170); ctx.stroke();
      ctx.fillStyle = '#56645e'; ctx.font = '20px sans-serif'; ctx.fillText(t('اسحب فوق الخط', 'Trace the line'), 385, 145);
    } else if (test === 'fast') {
      ctx.beginPath(); ctx.moveTo(90, 110); ctx.lineTo(810, 110); ctx.moveTo(90, 230); ctx.lineTo(810, 230); ctx.stroke();
      ctx.fillStyle = '#56645e'; ctx.font = '20px sans-serif'; ctx.fillText(t('ارسم بسرعة بين الخطين', 'Move quickly between the lines'), 325, 65);
    } else if (test === 'circle') {
      ctx.beginPath(); ctx.arc(450, 180, 104, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#56645e'; ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(t('اتبع الدائرة بهدوء', 'Trace the circle'), 450, 42);
    } else {
      ctx.beginPath(); ctx.moveTo(80, 238); ctx.lineTo(820, 238); ctx.stroke();
      ctx.fillStyle = '#66736e'; ctx.font = '28px "Segoe UI", sans-serif'; ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.fillText(t('اكتب: بسم الله الرحمن الرحيم', 'Write in Arabic: Bismillah'), 810, 180);
    }
    ctx.restore();
  };

  useEffect(() => {
    if (open) drawGuide();
    active.current = null;
    setMetrics(null);
    setStrokes([]);
    setDraftStroke(null);
  }, [test, open]);

  const selectTest = (next: TestKind) => {
    active.current = null;
    setMetrics(null);
    setStrokes([]);
    setDraftStroke(null);
    setTest(next);
  };
  const position = (e: React.PointerEvent<SVGSVGElement>, event: PointerEvent = e.nativeEvent): TestPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * width, y: ((event.clientY - rect.top) / rect.height) * height };
  };
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const penEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0);
    if ((e.button !== 0 && !penEraser) || (e.pointerType === 'touch' && !e.isPrimary)) return;
    e.preventDefault();
    const p = position(e);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Pointer capture can be unavailable in synthetic events. */ }
    const pressure = e.nativeEvent.pressure;
    const trackPressure = e.pointerType === 'pen' && settings.pressureMode === 'auto' && pressure > 0 && Number.isFinite(pressure);
    const stroke: StrokeObj = {
      id: `pen-test-${++nextStrokeId.current}`,
      type: 'pen',
      color: '#0f6e73',
      width: 4,
      points: [p.x, p.y],
      brush: 'pen',
      opacity: 1,
      roundness: 100,
      ...(trackPressure ? { widths: [pressureWidthFactor(pressure, 100)] } : {}),
    };
    active.current = {
      pointerId: e.pointerId, pointerType: e.pointerType, last: p, filtered: p, lastX: e.clientX, lastY: e.clientY,
      lastTime: e.timeStamp, count: 1, maxGap: 0, largeGaps: 0, intervalSum: 0, intervalCount: 0,
      pressureMin: e.pointerType === 'pen' && pressure > 0 ? pressure : Number.POSITIVE_INFINITY,
      pressureMax: e.pointerType === 'pen' && pressure > 0 ? pressure : Number.NEGATIVE_INFINITY,
      stroke,
      isPrimary: e.isPrimary, eraserDetected: false, buttonValues: [], buttonsValues: [], fields: {},
    };
    observePointerEvent(active.current, e.nativeEvent);
    setDraftStroke(stroke);
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const state = active.current;
    if (!state || state.pointerId !== e.pointerId) return;
    e.preventDefault();
    const nativeEvents = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[];
    const events = orderAndDedupePointerSamples(nativeEvents, e.nativeEvent);
    const stroke = { ...state.stroke, points: [...state.stroke.points], breaks: state.stroke.breaks ? [...state.stroke.breaks] : undefined, widths: state.stroke.widths ? [...state.stroke.widths] : undefined };
    for (const event of events) {
      observePointerEvent(state, event);
      const raw = position(e, event);
      const gap = Math.hypot(event.clientX - state.lastX, event.clientY - state.lastY);
      state.maxGap = Math.max(state.maxGap, gap);
      if (gap > settings.maxGapPx) state.largeGaps++;
      if (state.pointerType === 'pen' && event.pressure > 0 && Number.isFinite(event.pressure)) {
        state.pressureMin = Math.min(state.pressureMin, event.pressure);
        state.pressureMax = Math.max(state.pressureMax, event.pressure);
      }
      // Same rule as the real annotation layer: a held pointer stays one stroke;
      // split only after a long pause plus a large jump.
      const splits = shouldStartNewPenSegment({
        gapPx: gap, maxGapPx: settings.maxGapPx, elapsedMs: event.timeStamp - state.lastTime,
        androidAutoInputRouting: false, pointCount: stroke.points.length / 2,
      });
      const filtered = splits ? raw : filterPenPoint(state.filtered, raw, settings);
      if (splits) {
        stroke.breaks = [...(stroke.breaks ?? []), stroke.points.length / 2];
      } else if (settings.gapRepair && gap > 8) {
        const steps = Math.min(4, Math.max(1, Math.ceil(gap / 8)));
        for (let step = 1; step < steps; step++) {
          const ratio = step / steps;
          stroke.points.push(
            state.filtered.x + (filtered.x - state.filtered.x) * ratio,
            state.filtered.y + (filtered.y - state.filtered.y) * ratio,
          );
          if (stroke.widths) stroke.widths.push(stroke.widths.at(-1) ?? 1);
        }
      }
      stroke.points.push(filtered.x, filtered.y);
      const sampleHasPressure = state.pointerType === 'pen' && settings.pressureMode === 'auto'
        && event.pressure > 0 && Number.isFinite(event.pressure);
      if (stroke.widths || sampleHasPressure) {
        stroke.widths ??= new Array(stroke.points.length / 2 - 1).fill(1);
        stroke.widths.push(sampleHasPressure ? pressureWidthFactor(event.pressure, 100) : stroke.widths.at(-1) ?? 1);
      }
      const interval = event.timeStamp - state.lastTime;
      if (Number.isFinite(interval) && interval > 0 && interval < 1000) { state.intervalSum += interval; state.intervalCount++; }
      state.lastTime = event.timeStamp; state.lastX = event.clientX; state.lastY = event.clientY;
      state.last = raw; state.filtered = filtered; state.count++;
    }
    state.stroke = stroke;
    setDraftStroke(stroke);
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const state = active.current;
    if (!state || state.pointerId !== e.pointerId) return;
    observePointerEvent(state, e.nativeEvent);
    active.current = null;
    setStrokes((current) => [...current, state.stroke]);
    setDraftStroke(null);
    const report = pressureReportForInput(state.pointerType, [state.pressureMin, state.pressureMax]);
    onPressureReport?.(report);
    const pressure: PressureCapability = state.pointerType !== 'pen'
      ? 'unavailable'
      : report.status === 'variable' ? 'available' : 'undetected';
    if (state.pointerType === 'pen') onPressureCapability(pressure);
    setMetrics({
      samples: state.count,
      maxGap: state.maxGap,
      largeGaps: state.largeGaps,
      averageInterval: state.intervalCount ? state.intervalSum / state.intervalCount : 0,
      pointerType: state.pointerType,
      pressure,
      pointerId: state.pointerId,
      isPrimary: state.isPrimary,
      eraserDetected: state.eraserDetected,
      buttonValues: [...state.buttonValues],
      buttonsValues: [...state.buttonsValues],
      fields: { ...state.fields },
    });
  };

  return (
    <section className="min-w-0 space-y-3 rounded-xl border border-border bg-background/30 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Activity className="size-4 text-[hsl(var(--petrol))]" />{t('اختبار القلم', 'Test Pen')}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{t('ارسم بالقلم أو باللمس. الاختبار محلي ولا يحفظ رسومات على صفحاتك.', 'Draw with your pen or touch. This local test does not save marks to your documents.')}</p>
        </div>
        <button type="button" data-testid="button-pen-test-clear" onClick={() => { active.current = null; setMetrics(null); setStrokes([]); setDraftStroke(null); drawGuide(); }} className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-2 text-xs hover:bg-secondary">
          <Eraser className="size-3.5" />{t('مسح الاختبار', 'Clear test')}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="tablist" aria-label={t('اختبارات القلم', 'Pen tests')}>
        {TESTS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={test === item.id} data-testid={`pen-test-${item.id}`} onClick={() => selectTest(item.id)}
            className={cn('min-h-9 rounded-lg border px-2 text-xs transition-colors', test === item.id ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/0.2)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary')}>
            {t(item.ar, item.en)}
          </button>
        ))}
      </div>
      {test === 'arabic' && <p className="text-sm font-medium text-[hsl(var(--gold))]">{t('اكتب على السطر: بسم الله الرحمن الرحيم', 'Write on the line: Bismillah al-Rahman al-Rahim')}</p>}
      <div className="relative aspect-[45/17] w-full overflow-hidden rounded-lg border border-border bg-[#fbfaf5]">
        <canvas ref={canvasRef} data-testid="pen-test-canvas" width={width} height={height} aria-hidden="true"
          className="pointer-events-none absolute inset-0 block h-full w-full" />
        <svg data-testid="pen-test-surface" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          className="absolute inset-0 h-full w-full touch-none">
          {strokes.map((stroke) => <PenStroke key={stroke.id} o={stroke} />)}
          {draftStroke && <PenStroke o={draftStroke} />}
        </svg>
      </div>
      <div className="min-h-[54px] rounded-lg bg-background/50 px-3 py-2 text-xs text-muted-foreground" data-testid="text-pen-test-stats" aria-live="polite">
        {metrics ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
            <span>{t('العينات', 'Samples')}: <b className="font-mono-num text-foreground">{metrics.samples}</b></span>
            <span>{t('أكبر فجوة', 'Largest gap')}: <b className="font-mono-num text-foreground">{metrics.maxGap.toFixed(1)} px</b></span>
            <span>{t('فجوات كبيرة', 'Large gaps')}: <b className="font-mono-num text-foreground">{metrics.largeGaps}</b></span>
            <span>{t('متوسط الفاصل', 'Avg interval')}: <b className="font-mono-num text-foreground">{metrics.averageInterval.toFixed(1)} ms</b></span>
            <span>{t('نوع الإدخال', 'Input type')}: <b className="text-foreground">{metrics.pointerType}</b></span>
            <span>{t('الضغط', 'Pressure')}: <b className="text-foreground">{metrics.pressure === 'available' ? t('متغير', 'Variable') : metrics.pressure === 'unavailable' ? t('غير متاح', 'Unavailable') : t('غير مكتشف؛ عرض موحد', 'Not detected; uniform')}</b></span>
            <span>pointerId: <b className="font-mono-num text-foreground">{metrics.pointerId}</b></span>
            <span>isPrimary: <b className="font-mono-num text-foreground">{String(metrics.isPrimary)}</b></span>
            <span>button values: <b className="font-mono-num text-foreground">{metrics.buttonValues.join(', ') || '—'}</b></span>
            <span>buttons values: <b className="font-mono-num text-foreground">{metrics.buttonsValues.join(', ') || '—'}</b></span>
            <span>{t('إشارة الممحاة', 'Eraser signal')}: <b className="text-foreground">{metrics.eraserDetected ? t('مرصودة', 'detected') : t('غير مرصودة', 'not detected')}</b></span>
            {POINTER_NUMERIC_FIELDS.map((field) => {
              const range = metrics.fields[field];
              return (
                <span key={field}>{field}: <b className="font-mono-num text-foreground">
                  {range ? `${range.min.toFixed(3)}–${range.max.toFixed(3)} (last ${range.last.toFixed(3)})` : t('غير متاح', 'not reported')}
                </b></span>
              );
            })}
          </div>
        ) : (
          <p>{t('ارسم في المساحة لقياس العينات والفجوات واستجابة القلم.', 'Draw in the area to measure samples, gaps, and pen response.')}</p>
        )}
      </div>
      <p className="flex items-start gap-2 text-[11px] text-muted-foreground"><RotateCcw className="mt-0.5 size-3.5 shrink-0" />{t('رفع القلم ينهي الخط؛ لا يتم وصل ضغطة بأخرى. إصلاح الفجوات الصغير اختياري ولا يتجاوز الحد المحدد.', 'Lifting the pen ends a stroke; separate presses are never joined. Small-gap repair is optional and limited to the configured threshold.')}</p>
    </section>
  );
}
