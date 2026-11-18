import { Gauge, Paintbrush, Rows3, Settings2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { ScrollPreset, ScrollSettings } from '@/lib/scroll-settings';
import { useSettings, type BoardBackground } from '@/lib/settings';
import {
  WHITEBOARD_PAPER_SIZE_OPTIONS,
  WHITEBOARD_TEMPLATE_OPTIONS,
  type WhiteboardDisplayMode,
  type WhiteboardOrientation,
  type WhiteboardPaperSize,
  type WhiteboardTemplate,
} from '@/lib/whiteboard-state';

const BACKGROUNDS: Array<{ value: BoardBackground; ar: string; en: string }> = [
  { value: 'light', ar: 'أبيض', en: 'White' },
  { value: 'dark', ar: 'أسود', en: 'Black' },
  { value: 'custom', ar: 'مخصص', en: 'Custom' },
];
const ORIENTATIONS: Array<{ value: WhiteboardOrientation; ar: string; en: string }> = [
  { value: 'original', ar: 'حسب أبعاد الملف', en: 'Match PDF' },
  { value: 'portrait', ar: 'طولي', en: 'Portrait' },
  { value: 'landscape', ar: 'عرضي', en: 'Landscape' },
];
const DISPLAY_MODES: Array<{ value: WhiteboardDisplayMode; ar: string; en: string }> = [
  { value: 'fit-width', ar: 'ملاءمة العرض', en: 'Fit Width' },
  { value: 'fit-page', ar: 'ملاءمة الصفحة', en: 'Fit Page' },
  { value: 'full-screen', ar: 'ملء الشاشة', en: 'Full Screen' },
  { value: 'stretch', ar: 'تمديد', en: 'Stretch' },
];

const PRESETS: Array<{ value: ScrollPreset; ar: string; en: string }> = [
  { value: 'slow', ar: 'بطيء', en: 'Slow' },
  { value: 'normal', ar: 'عادي', en: 'Normal' },
  { value: 'fast', ar: 'سريع', en: 'Fast' },
  { value: 'turbo', ar: 'توربو', en: 'Turbo' },
];

export function WhiteboardSettingsMenu({
  orientation, displayMode, scrollAxis, paperSize, template, background, customColor, lineSpacing, lineColor, scrollSettings,
  currentPage, pageCount, sourcePage, fileSettingsCustomized, onOrientationChange, onDisplayModeChange,
  onScrollAxisChange, onPaperSizeChange, onTemplateChange, onBackgroundChange, onCustomColorChange, onLineSpacingChange,
  onLineColorChange, onScrollSettingsChange, onResetFileSettings, onSourcePageChange, onOpenExport, onOpenAppSettings,
}: {
  orientation: WhiteboardOrientation;
  displayMode: WhiteboardDisplayMode;
  scrollAxis: 'vertical' | 'horizontal';
  paperSize: WhiteboardPaperSize;
  template: WhiteboardTemplate;
  background: 'light' | 'dark' | 'custom';
  customColor: string;
  lineSpacing: number;
  lineColor: string;
  scrollSettings: Pick<ScrollSettings, 'preset' | 'sensitivity'>;
  currentPage: number;
  pageCount: number;
  sourcePage: number | null;
  fileSettingsCustomized: boolean;
  onOrientationChange(value: WhiteboardOrientation): void;
  onDisplayModeChange(value: WhiteboardDisplayMode): void;
  onScrollAxisChange(value: 'vertical' | 'horizontal'): void;
  onPaperSizeChange(value: WhiteboardPaperSize): void;
  onTemplateChange(value: WhiteboardTemplate): void;
  onBackgroundChange(value: 'light' | 'dark' | 'custom'): void;
  onCustomColorChange(value: string): void;
  onLineSpacingChange(value: number): void;
  onLineColorChange(value: string): void;
  onScrollSettingsChange(patch: Partial<Pick<ScrollSettings, 'preset' | 'sensitivity'>>): void;
  onResetFileSettings(): void;
  onSourcePageChange(value: number | null): void;
  onOpenExport(): void;
  onOpenAppSettings(): void;
}) {
  const { t } = useSettings();
  const patchScroll = (patch: Partial<Pick<ScrollSettings, 'preset' | 'sensitivity'>>) => onScrollSettingsChange(patch);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" data-testid="button-whiteboard-settings"
          aria-label={t('إعدادات السبورة', 'Whiteboard settings')}
          title={t('إعدادات السبورة', 'Whiteboard settings')}
          className="pointer-events-auto grid size-6 place-items-center rounded-md border border-border/60 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <Settings2 className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent dir="rtl" side="top" align="start" sideOffset={8}
        data-testid="whiteboard-settings-menu"
        className="theme-chrome z-[70] w-[min(22rem,calc(100vw-24px))] max-h-[min(72dvh,34rem)] overflow-y-auto border-border bg-[hsl(220_36%_11%)] p-3 text-foreground shadow-xl">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Settings2 className="size-4 text-[hsl(var(--gold))]" />
          {t('إعدادات السبورة', 'Whiteboard settings')}
        </h2>
        <p className="mb-3 rounded-lg border border-[hsl(var(--petrol)/.25)] bg-[hsl(var(--petrol)/.07)] px-2.5 py-2 text-[10px] leading-relaxed text-muted-foreground">
          {t('تغييرات هذه القائمة تخص هذا الملف فقط. بقية الملفات تستخدم افتراضيات التطبيق، ويمكن إعادة هذا الملف إليها.', 'Changes here apply only to this file. Other files use app defaults; this file can be reset to those defaults.')}
        </p>

        <section className="space-y-2 border-b border-border/70 pb-3">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <Paintbrush className="size-3.5 text-[hsl(var(--petrol))]" />
            {t('لون الخلفية', 'Background color')}
          </h3>
          <div className="grid grid-cols-3 gap-1.5">
            {BACKGROUNDS.map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-background-${choice.value}`}
                aria-pressed={background === choice.value}
                onClick={() => onBackgroundChange(choice.value)}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs transition-colors ${
                  background === choice.value
                    ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground'
                    : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                <span className="size-3.5 shrink-0 rounded-full border border-border/70"
                  style={{ backgroundColor: choice.value === 'light' ? '#fff' : choice.value === 'dark' ? '#0b111b' : customColor }} />
                <span>{t(choice.ar, choice.en)}</span>
              </button>
            ))}
          </div>
          {background === 'custom' && (
            <label className="flex items-center justify-between gap-3 text-xs">
              <span>{t('اختيار لون مخصص', 'Choose custom color')}</span>
              <input data-testid="whiteboard-custom-color" type="color" value={customColor}
                onChange={(event) => onCustomColorChange(event.currentTarget.value)}
                aria-label={t('لون خلفية السبورة المخصص', 'Custom whiteboard background color')}
                className="size-8 cursor-pointer rounded-md border border-border bg-transparent p-0.5" />
            </label>
          )}
        </section>

        <section className="space-y-2 border-b border-border/70 py-3">
          <h3 className="text-xs font-semibold text-muted-foreground">{t('مقاس صفحة السبورة', 'Whiteboard paper size')}</h3>
          <div className="grid grid-cols-3 gap-1.5">
            {WHITEBOARD_PAPER_SIZE_OPTIONS.map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-paper-size-${choice.value}`}
                aria-pressed={paperSize === choice.value} onClick={() => onPaperSizeChange(choice.value)}
                className={`min-h-9 rounded-lg border px-1.5 text-[10px] ${
                  paperSize === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground' : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(choice.ar, choice.en)}
              </button>
            ))}
          </div>
          <h3 className="text-xs font-semibold text-muted-foreground">{t('اتجاه صفحة السبورة', 'Whiteboard page orientation')}</h3>
          <div className="grid grid-cols-3 gap-1.5">
            {ORIENTATIONS.filter((choice) => choice.value !== 'original' || paperSize === 'original').map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-orientation-${choice.value}`}
                aria-pressed={orientation === choice.value} onClick={() => onOrientationChange(choice.value)}
                className={`min-h-9 rounded-lg border px-2 text-xs ${
                  orientation === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground' : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(choice.ar, choice.en)}
              </button>
            ))}
          </div>
          <h3 className="pt-1 text-xs font-semibold text-muted-foreground">{t('طريقة العرض', 'Display mode')}</h3>
          <div className="grid grid-cols-3 gap-1">
            {DISPLAY_MODES.map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-display-${choice.value}`}
                aria-pressed={displayMode === choice.value} onClick={() => onDisplayModeChange(choice.value)}
                className={`min-h-9 rounded-lg border px-1 text-[10px] ${
                  displayMode === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground' : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(choice.ar, choice.en)}
              </button>
            ))}
          </div>
          <h3 className="pt-1 text-xs font-semibold text-muted-foreground">{t('اتجاه التمرير', 'Scroll direction')}</h3>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              { value: 'vertical', ar: 'رأسي', en: 'Vertical' },
              { value: 'horizontal', ar: 'أفقي', en: 'Horizontal' },
            ] as const).map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-axis-${choice.value}`}
                aria-pressed={scrollAxis === choice.value} onClick={() => onScrollAxisChange(choice.value)}
                className={`min-h-9 rounded-lg border px-2 text-xs ${
                  scrollAxis === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground' : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(choice.ar, choice.en)}
              </button>
            ))}
          </div>
          {fileSettingsCustomized && (
            <button type="button" data-testid="button-whiteboard-reset-file-settings" onClick={onResetFileSettings}
              className="mt-2 min-h-9 w-full rounded-lg border border-[hsl(var(--gold)/.4)] px-2 text-xs text-[hsl(var(--gold))] hover:bg-[hsl(var(--gold)/.08)]">
              {t('إعادة إعدادات العرض لهذا الملف إلى إعدادات التطبيق', 'Use app defaults for this file')}
            </button>
          )}
        </section>

        {pageCount > 0 && (
          <section className="space-y-2 border-b border-border/70 py-3">
            <h3 className="text-xs font-semibold text-muted-foreground">{t('مرجع صفحة PDF لهذه الصفحة', 'PDF source for this board page')}</h3>
            <div className="flex items-center gap-2">
              <label htmlFor="whiteboard-pdf-source-page" className="flex-1 text-xs text-muted-foreground">
                {t(`صفحة الشرح ${currentPage} مرتبطة بـ`, `Board page ${currentPage} is linked to`)}
              </label>
              <input id="whiteboard-pdf-source-page" data-testid="whiteboard-source-page" type="number"
                min={1} max={pageCount} inputMode="numeric" value={sourcePage ?? ''}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  onSourcePageChange(value === '' ? null : Math.max(1, Math.min(pageCount, Math.floor(Number(value)))));
                }}
                className="h-8 w-16 rounded-md border border-input bg-background px-2 text-center font-mono-num text-xs outline-none focus:border-ring" />
              <span className="text-xs text-muted-foreground">{t('PDF', 'PDF')}</span>
            </div>
            <button type="button" data-testid="button-whiteboard-unlink-source" aria-pressed={sourcePage === null}
              onClick={() => onSourcePageChange(null)}
              className="min-h-8 rounded-md border border-border/70 px-2 text-[11px] text-muted-foreground hover:bg-secondary">
              {sourcePage === null ? t('غير مرتبطة بصفحة PDF', 'Unlinked from PDF') : t('إلغاء الربط', 'Unlink')}
            </button>
          </section>
        )}

        <section className="space-y-2 border-b border-border/70 py-3">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <Rows3 className="size-3.5 text-[hsl(var(--petrol))]" />
            {t('قالب صفحة السبورة', 'Whiteboard page template')}
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            {WHITEBOARD_TEMPLATE_OPTIONS.map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-template-${choice.value}`}
                aria-pressed={template === choice.value} onClick={() => onTemplateChange(choice.value)}
                className={`min-h-9 rounded-lg border px-2 text-[11px] ${
                  template === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground' : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(choice.ar, choice.en)}
              </button>
            ))}
          </div>
          {(template === 'ruled' || template === 'grid') && (
            <>
              <label htmlFor="whiteboard-line-spacing" className="flex items-center justify-between gap-3 text-xs">
                <span>{template === 'grid' ? t('حجم المربعات', 'Grid square size') : t('المسافة بين السطور', 'Line spacing')}</span>
                <output data-testid="whiteboard-line-spacing-value" htmlFor="whiteboard-line-spacing"
                  className="font-mono-num text-[hsl(var(--gold))]">{lineSpacing} px</output>
              </label>
              <input id="whiteboard-line-spacing" data-testid="whiteboard-line-spacing" type="range"
                min={12} max={72} step={2} value={lineSpacing} dir="ltr"
                onChange={(event) => onLineSpacingChange(Number(event.currentTarget.value))}
                aria-label={t('المسافة بين سطور السبورة', 'Whiteboard line spacing')}
                className="w-full accent-[hsl(var(--petrol))]" />
            </>
          )}
          {template !== 'blank' && (
            <label className="flex items-center justify-between gap-3 text-xs">
                <span>{t('لون السطور', 'Line color')}</span>
                <input data-testid="whiteboard-line-color" type="color" value={lineColor}
                  onChange={(event) => onLineColorChange(event.currentTarget.value)}
                  aria-label={t('لون خطوط قالب السبورة', 'Whiteboard template line color')}
                  className="size-8 cursor-pointer rounded-md border border-border bg-transparent p-0.5" />
              </label>
          )}
        </section>

        <section className="space-y-2 pt-3">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <Gauge className="size-3.5 text-[hsl(var(--petrol))]" />
            {t('سرعة تمرير السبورة', 'Whiteboard scroll speed')}
          </h3>
          <div className="grid grid-cols-4 gap-1">
            {PRESETS.map((preset) => (
              <button key={preset.value} type="button" data-testid={`whiteboard-scroll-${preset.value}`}
                aria-pressed={scrollSettings.preset === preset.value}
                onClick={() => patchScroll({ preset: preset.value })}
                className={`min-h-8 rounded-md border px-1 text-[10px] ${
                  scrollSettings.preset === preset.value
                    ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground'
                    : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(preset.ar, preset.en)}
              </button>
            ))}
          </div>
          <label htmlFor="whiteboard-scroll-sensitivity" className="flex items-center justify-between gap-3 text-xs">
            <span>{t('حساسية إضافية', 'Fine sensitivity')}</span>
              <output data-testid="whiteboard-scroll-sensitivity-value" htmlFor="whiteboard-scroll-sensitivity"
                className="font-mono-num text-[hsl(var(--gold))]">{scrollSettings.sensitivity}%</output>
          </label>
          <input id="whiteboard-scroll-sensitivity" data-testid="whiteboard-scroll-sensitivity" type="range"
            min={50} max={200} step={5} value={scrollSettings.sensitivity} dir="ltr"
            onChange={(event) => patchScroll({ sensitivity: Number(event.currentTarget.value) })}
            aria-label={t('حساسية تمرير السبورة', 'Whiteboard scroll sensitivity')}
            className="w-full accent-[hsl(var(--petrol))]" />
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            {t('هذه السرعة منفصلة عن تمرير صفحات PDF.', 'This speed is separate from PDF scrolling.')}
          </p>
          <button type="button" data-testid="button-whiteboard-export" onClick={onOpenExport}
            className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[hsl(var(--gold)/.55)] bg-[hsl(var(--gold)/.08)] px-3 text-xs font-semibold text-foreground hover:bg-[hsl(var(--gold)/.14)]">
            <span aria-hidden="true">⇩</span>{t('تصدير السبورة إلى PDF أو صور', 'Export whiteboard to PDF or images')}
          </button>
          <button type="button" data-testid="button-whiteboard-app-settings" onClick={onOpenAppSettings}
            className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-border/70 px-3 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">
            <Settings2 className="size-3.5" />{t('إعدادات السبورة العامة', 'App-wide whiteboard settings')}
          </button>
        </section>
      </PopoverContent>
    </Popover>
  );
}
