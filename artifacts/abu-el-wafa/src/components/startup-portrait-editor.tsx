import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import {
  DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS, DEFAULT_STARTUP_PORTRAIT_OVERLAY,
  hexToRgba, normalizeWallpaperAdjustments,
  type ThemeWallpaperAdjustments, type WallpaperFit,
} from '@/lib/theme-appearance';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

const fitOptions: Array<{ value: WallpaperFit; ar: string; en: string }> = [
  { value: 'cover', ar: 'ملء مع قص', en: 'Cover' },
  { value: 'contain', ar: 'إظهار كاملة', en: 'Contain' },
  { value: 'fill', ar: 'تمديد', en: 'Fill' },
  { value: 'original', ar: 'الحجم الأصلي', en: 'Original' },
];

function PortraitRange({
  testId, label, value, min, max, step = 1, suffix = '%', onChange,
}: {
  testId: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange(value: number): void;
}) {
  return (
    <label className="block min-w-0 space-y-1.5 text-xs">
      <span className="flex items-center justify-between gap-2 text-foreground">
        <span>{label}</span>
        <output htmlFor={testId} className="shrink-0 font-mono-num text-[hsl(var(--gold))]">{value}{suffix}</output>
      </span>
      <input id={testId} data-testid={testId} aria-label={label} type="range"
        min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        className="w-full accent-[hsl(var(--primary))]" />
    </label>
  );
}

interface StartupPortraitEditorProps {
  imageUrl: string;
  customImage: boolean;
  adjustments: ThemeWallpaperAdjustments;
  overlayOpacity: number;
  saving: boolean;
  onUpload(file: File): void;
  onRestore(): void;
  onApply(overlayOpacity: number, adjustments: ThemeWallpaperAdjustments): void;
}

export function StartupPortraitEditor({
  imageUrl, customImage, adjustments, overlayOpacity, saving, onUpload, onRestore, onApply,
}: StartupPortraitEditorProps) {
  const { t } = useSettings();
  const [draftOverlay, setDraftOverlay] = useState(overlayOpacity);
  const [draft, setDraft] = useState(() => normalizeWallpaperAdjustments(adjustments, 'dark'));
  const dragPointer = useRef<number | null>(null);
  const committed = useMemo(() => JSON.stringify({ overlayOpacity, adjustments }), [adjustments, overlayOpacity]);
  const changed = JSON.stringify({ overlayOpacity: draftOverlay, adjustments: draft }) !== committed;

  useEffect(() => {
    setDraftOverlay(overlayOpacity);
    setDraft(normalizeWallpaperAdjustments(adjustments, 'dark'));
  }, [adjustments, overlayOpacity]);

  const patch = (next: Partial<ThemeWallpaperAdjustments>) => {
    setDraft((current) => normalizeWallpaperAdjustments({ ...current, ...next }, 'dark'));
  };
  const reset = () => {
    setDraft(DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS);
    setDraftOverlay(DEFAULT_STARTUP_PORTRAIT_OVERLAY);
  };
  const previewStyle = {
    objectFit: draft.fit === 'original' ? 'none' : draft.fit,
    objectPosition: `${draft.x}% ${draft.y}%`,
    transform: `scale(${draft.zoom / 100})`,
    transformOrigin: `${draft.x}% ${draft.y}%`,
    opacity: draft.opacity / 100,
    filter: `saturate(.82) contrast(.97) brightness(${draft.brightness / 100}) blur(${draft.blur}px)`,
  } as CSSProperties;

  const moveImage = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragPointer.current !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    patch({
      x: Math.round(Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100))),
      y: Math.round(Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100))),
    });
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[190px_minmax(0,1fr)]">
      <div className="space-y-2">
        <div
          data-testid="startup-portrait-adjustment-preview"
          aria-label={t('معاينة صورة شاشة البداية، اسحب لضبط الموضع', 'Startup portrait preview; drag to reposition')}
          className="relative h-52 touch-none select-none overflow-hidden rounded-xl border border-border bg-[#0d383b]"
          onPointerDown={(event) => {
            dragPointer.current = event.pointerId;
            event.currentTarget.setPointerCapture(event.pointerId);
            event.preventDefault();
          }}
          onPointerMove={moveImage}
          onPointerUp={(event) => {
            if (dragPointer.current === event.pointerId) dragPointer.current = null;
          }}
          onPointerCancel={() => { dragPointer.current = null; }}
        >
          <img src={imageUrl} alt="" aria-hidden="true" draggable={false}
            className="size-full" style={previewStyle} />
          <span aria-hidden="true" className="pointer-events-none absolute inset-0"
            style={{ backgroundColor: hexToRgba(draft.overlayColor, draftOverlay) }} />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07111d]/70 to-transparent px-2 pb-2 pt-8 text-center text-[10px] text-white/85">
            WORKSPACE · OFFLINE
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {t('اسحب الصورة داخل المعاينة لتعديل موضعها.', 'Drag the image in the preview to adjust its position.')}
        </p>
        <div className="flex flex-wrap gap-2">
          <label className={cn('inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-xs transition-colors hover:bg-secondary', saving && 'pointer-events-none opacity-60')}>
            <Upload className="size-4" />
            <span>{saving ? t('جارٍ الحفظ…', 'Saving…') : customImage ? t('تغيير الصورة', 'Replace image') : t('اختيار صورة', 'Choose image')}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" data-testid="input-startup-portrait"
              aria-label={t('اختيار صورة شاشة البداية', 'Choose startup portrait')} disabled={saving}
              className="sr-only" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) onUpload(file);
              }} />
          </label>
          {customImage && (
            <button type="button" data-testid="button-reset-startup-portrait" disabled={saving}
              onClick={onRestore}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50">
              <RotateCcw className="size-3.5" />{t('استعادة الصورة الأصلية', 'Restore original image')}
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium">{t('طريقة ملاءمة الصورة', 'Image fit')}</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {fitOptions.map((option) => (
              <button key={option.value} type="button" data-testid={`button-startup-portrait-fit-${option.value}`}
                aria-pressed={draft.fit === option.value} onClick={() => patch({ fit: option.value })}
                className={cn('min-h-9 rounded-lg border px-2 text-xs transition-colors',
                  draft.fit === option.value
                    ? 'border-primary bg-primary/10 font-semibold text-foreground'
                    : 'border-border text-muted-foreground hover:bg-secondary hover:text-foreground')}>
                {t(option.ar, option.en)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <PortraitRange testId="slider-startup-portrait-x" label={t('الموضع الأفقي', 'Horizontal position')}
            value={draft.x} min={0} max={100} onChange={(x) => patch({ x })} />
          <PortraitRange testId="slider-startup-portrait-y" label={t('الموضع الرأسي', 'Vertical position')}
            value={draft.y} min={0} max={100} onChange={(y) => patch({ y })} />
          <PortraitRange testId="slider-startup-portrait-zoom" label={t('تكبير الصورة', 'Image zoom')}
            value={draft.zoom} min={50} max={250} step={5} onChange={(zoom) => patch({ zoom })} />
          <PortraitRange testId="slider-startup-portrait-opacity" label={t('شفافية الصورة', 'Image opacity')}
            value={draft.opacity} min={0} max={100} step={5} onChange={(opacity) => patch({ opacity })} />
          <PortraitRange testId="slider-startup-portrait-blur" label={t('الضبابية', 'Blur')}
            value={draft.blur} min={0} max={20} suffix="px" onChange={(blur) => patch({ blur })} />
          <PortraitRange testId="slider-startup-portrait-brightness" label={t('السطوع', 'Brightness')}
            value={draft.brightness} min={40} max={160} step={5} onChange={(brightness) => patch({ brightness })} />
          <PortraitRange testId="slider-startup-portrait-overlay" label={t('شفافية طبقة التعتيم', 'Overlay opacity')}
            value={draftOverlay} min={0} max={85} step={5} onChange={setDraftOverlay} />
          <label className="flex items-center justify-between gap-3 text-xs">
            <span>{t('لون طبقة التعتيم', 'Overlay color')}</span>
            <input data-testid="input-startup-portrait-overlay-color"
              aria-label={t('لون طبقة التعتيم', 'Overlay color')} type="color" value={draft.overlayColor}
              onChange={(event) => patch({ overlayColor: event.currentTarget.value })}
              className="size-9 cursor-pointer rounded-lg border border-border bg-background p-1" />
          </label>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" data-testid="button-reset-startup-portrait-adjustments" disabled={saving}
            onClick={reset} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50">
            <RotateCcw className="size-3.5" />{t('إعادة ضبط الصورة', 'Reset adjustments')}
          </button>
          <button type="button" data-testid="button-apply-startup-portrait" disabled={!changed || saving}
            onClick={() => onApply(draftOverlay, draft)}
            className="min-h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">
            {t('تطبيق', 'Apply')}
          </button>
        </div>
      </div>
    </div>
  );
}
