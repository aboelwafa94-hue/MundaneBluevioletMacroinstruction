import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import {
  DEFAULT_WALLPAPER_ADJUSTMENTS, hexToRgba, normalizeWallpaperAdjustments,
  type AppTheme, type ThemeWallpaperAdjustments, type WallpaperFit,
} from '@/lib/theme-appearance';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

interface ThemeWallpaperEditorProps {
  theme: AppTheme;
  label: string;
  imageUrl: string | null;
  overlayOpacity: number;
  adjustments: ThemeWallpaperAdjustments;
  saving: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
  onApply: (overlayOpacity: number, adjustments: ThemeWallpaperAdjustments) => void;
}

const fitOptions: Array<{ value: WallpaperFit; ar: string; en: string }> = [
  { value: 'cover', ar: 'ملء مع قص', en: 'Cover' },
  { value: 'contain', ar: 'إظهار كاملة', en: 'Contain' },
  { value: 'fill', ar: 'تمديد', en: 'Fill' },
  { value: 'original', ar: 'الحجم الأصلي', en: 'Original' },
];

function WallpaperRange({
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

export function ThemeWallpaperEditor({
  theme, label, imageUrl, overlayOpacity, adjustments, saving, onUpload, onRemove, onApply,
}: ThemeWallpaperEditorProps) {
  const { t } = useSettings();
  const [draftOverlay, setDraftOverlay] = useState(overlayOpacity);
  const [draft, setDraft] = useState(() => normalizeWallpaperAdjustments(adjustments, theme));
  const dragPointer = useRef<number | null>(null);
  const committed = useMemo(() => JSON.stringify({ overlayOpacity, adjustments }), [adjustments, overlayOpacity]);
  const changed = JSON.stringify({ overlayOpacity: draftOverlay, adjustments: draft }) !== committed;

  useEffect(() => {
    setDraftOverlay(overlayOpacity);
    setDraft(normalizeWallpaperAdjustments(adjustments, theme));
  }, [adjustments, overlayOpacity, theme]);

  const patch = (next: Partial<ThemeWallpaperAdjustments>) => {
    setDraft((current) => normalizeWallpaperAdjustments({ ...current, ...next }, theme));
  };
  const fitSize = draft.fit === 'fill' ? '100% 100%' : draft.fit === 'original' ? 'auto' : draft.fit;
  const previewStyle = {
    '--aew-app-wallpaper': imageUrl ? `url("${imageUrl}")` : 'none',
    '--aew-app-wallpaper-fit': fitSize,
    '--aew-app-wallpaper-position': `${draft.x}% ${draft.y}%`,
    '--aew-app-wallpaper-zoom': String(draft.zoom / 100),
    '--aew-app-wallpaper-opacity': String(draft.opacity / 100),
    '--aew-app-wallpaper-blur': `${draft.blur}px`,
    '--aew-app-wallpaper-brightness': String(draft.brightness / 100),
    '--aew-app-wallpaper-overlay': hexToRgba(draft.overlayColor, draftOverlay),
    backgroundImage: imageUrl ? undefined : `linear-gradient(135deg, ${draft.overlayColor}, hsl(var(--card)))`,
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
  const reset = () => {
    setDraft(DEFAULT_WALLPAPER_ADJUSTMENTS[theme]);
    setDraftOverlay(theme === 'dark' ? 48 : 58);
  };

  return (
    <section data-testid={`theme-wallpaper-card-${theme}`} className="space-y-3 rounded-xl border border-border/80 bg-background/40 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-sm font-medium">{label}</h4>
          <p className="text-xs text-muted-foreground">{imageUrl ? t('خلفية محفوظة محليًا', 'Wallpaper saved on this device') : t('الخلفية الافتراضية', 'Default background')}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label className={cn('inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-xs transition-colors hover:bg-secondary', saving && 'pointer-events-none opacity-60')}>
            <Upload className="size-4" />
            <span>{saving ? t('جارٍ الحفظ…', 'Saving…') : imageUrl ? t('تغيير الصورة', 'Replace image') : t('اختيار صورة', 'Choose image')}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" data-testid={`input-theme-wallpaper-${theme}`}
              aria-label={t(`اختيار صورة خلفية للوضع ${label}`, `Choose ${label} wallpaper`)} disabled={saving}
              className="sr-only" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) onUpload(file);
              }} />
          </label>
          {imageUrl && <button type="button" data-testid={`button-remove-theme-wallpaper-${theme}`} disabled={saving}
            onClick={onRemove} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50">
            <RotateCcw className="size-3.5" />{t('إزالة', 'Remove')}
          </button>}
        </div>
      </div>

      <div
        data-testid={`theme-wallpaper-preview-${theme}`}
        aria-label={t(`معاينة خلفية ${label}، اسحب الصورة لضبط موضعها`, `Preview ${label} wallpaper; drag to reposition`)}
        className="aew-wallpaper-preview relative flex h-32 touch-none select-none items-end rounded-xl border border-border p-3 text-sm font-medium text-foreground"
        style={previewStyle}
        onPointerDown={(event) => {
          if (!imageUrl) return;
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
        <span className="rounded-lg border border-border/70 bg-card/85 px-2 py-1 text-xs shadow-sm">
          {t('معاينة المكتبة والإعدادات', 'Library and settings preview')}
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">{t('اسحب الصورة داخل المعاينة لضبط موضعها، أو استخدم منزلقات الاتجاه.', 'Drag the image in the preview to position it, or use the position sliders.')}</p>

      <div className="space-y-3 rounded-lg border border-border/70 bg-card/50 p-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium">{t('طريقة ملاءمة الصورة', 'Image fit')}</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {fitOptions.map((option) => (
              <button key={option.value} type="button" data-testid={`button-wallpaper-fit-${theme}-${option.value}`}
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

        <div className="grid gap-3 sm:grid-cols-2">
          <WallpaperRange testId={`slider-wallpaper-x-${theme}`} label={t('الموضع الأفقي', 'Horizontal position')}
            value={draft.x} min={0} max={100} onChange={(x) => patch({ x })} />
          <WallpaperRange testId={`slider-wallpaper-y-${theme}`} label={t('الموضع الرأسي', 'Vertical position')}
            value={draft.y} min={0} max={100} onChange={(y) => patch({ y })} />
          <WallpaperRange testId={`slider-wallpaper-zoom-${theme}`} label={t('تكبير الصورة', 'Image zoom')}
            value={draft.zoom} min={50} max={250} step={5} onChange={(zoom) => patch({ zoom })} />
          <WallpaperRange testId={`slider-wallpaper-opacity-${theme}`} label={t('شفافية الصورة', 'Image opacity')}
            value={draft.opacity} min={0} max={100} step={5} onChange={(opacity) => patch({ opacity })} />
          <WallpaperRange testId={`slider-wallpaper-blur-${theme}`} label={t('الضبابية', 'Blur')}
            value={draft.blur} min={0} max={20} suffix="px" onChange={(blur) => patch({ blur })} />
          <WallpaperRange testId={`slider-wallpaper-brightness-${theme}`} label={t('السطوع', 'Brightness')}
            value={draft.brightness} min={40} max={160} step={5} onChange={(brightness) => patch({ brightness })} />
          <WallpaperRange testId={`slider-theme-wallpaper-overlay-${theme}`} label={t('شفافية طبقة التعتيم', 'Overlay opacity')}
            value={draftOverlay} min={0} max={85} step={5} onChange={setDraftOverlay} />
          <label className="flex items-center justify-between gap-3 text-xs">
            <span>{t('لون طبقة التعتيم', 'Overlay color')}</span>
            <input data-testid={`input-wallpaper-overlay-color-${theme}`} aria-label={t('لون طبقة التعتيم', 'Overlay color')}
              type="color" value={draft.overlayColor} onChange={(event) => patch({ overlayColor: event.currentTarget.value })}
              className="size-9 cursor-pointer rounded-lg border border-border bg-background p-1" />
          </label>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" data-testid={`button-reset-wallpaper-adjustments-${theme}`} disabled={saving}
          onClick={reset} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50">
          <RotateCcw className="size-3.5" />{t('إعادة ضبط الصورة', 'Reset adjustments')}
        </button>
        <button type="button" data-testid={`button-apply-wallpaper-${theme}`} disabled={!changed || saving}
          onClick={() => onApply(draftOverlay, draft)}
          className="min-h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">
          {t('تطبيق', 'Apply')}
        </button>
      </div>
    </section>
  );
}
