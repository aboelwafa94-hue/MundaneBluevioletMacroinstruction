import { useState, type ReactNode } from 'react';
import { Check, ChevronDown, Gauge, LayoutTemplate, Paintbrush, Rows3, Settings2, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { OrientationOptionCard, PaperOptionCard, TemplateOptionCard, WhiteboardSettingsPreview, type TemplateKind } from '@/components/whiteboard-settings-visuals';
import type { ScrollPreset, ScrollSettings } from '@/lib/scroll-settings';
import { useSettings, type BoardBackground } from '@/lib/settings';
import {
  normalizeWhiteboardCustomDimensions, validateWhiteboardCustomDimensions, whiteboardDimensionSummary,
  whiteboardDimensionsToPoints, whiteboardPageSize, WHITEBOARD_PHYSICAL_PAPER_MM, WHITEBOARD_SPLIT_RATIOS,
  WHITEBOARD_PAPER_SIZE_OPTIONS,
  WHITEBOARD_TEMPLATE_OPTIONS,
  type WhiteboardCustomDimensions,
  type WhiteboardCustomPreset,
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
const DISPLAY_MODES: Array<{ value: WhiteboardDisplayMode; ar: string; en: string }> = [
  { value: 'fit-width', ar: 'ملاءمة العرض', en: 'Fit Width' },
  { value: 'fit-page', ar: 'ملاءمة الصفحة', en: 'Fit Page' },
  { value: 'full-screen', ar: 'ملء الشاشة', en: 'Full Screen' },
  { value: 'stretch', ar: 'تمديد', en: 'Stretch' },
];
const TEMPLATE_KINDS: Record<WhiteboardTemplate, TemplateKind> = {
  blank: 'blank',
  ruled: 'ruled',
  grid: 'grid',
  'split-halves': 'columns-2',
  'split-halves-horizontal': 'halves-horizontal',
  'columns-three': 'columns-3',
  thirds: 'thirds-vertical',
  'thirds-horizontal': 'thirds-horizontal',
  quadrants: 'quadrants',
  'split-custom': 'split-custom',
  margin: 'margin',
};

const PRESETS: Array<{ value: ScrollPreset; ar: string; en: string }> = [
  { value: 'slow', ar: 'بطيء', en: 'Slow' },
  { value: 'normal', ar: 'عادي', en: 'Normal' },
  { value: 'fast', ar: 'سريع', en: 'Fast' },
  { value: 'turbo', ar: 'توربو', en: 'Turbo' },
];

function SettingsDisclosure({
  id, title, summary, children, icon: Icon,
}: {
  id: string;
  title: string;
  summary: string;
  children: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <details data-testid={`whiteboard-settings-section-${id}`} className="group border-b border-border/70">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-1.5 py-2 text-xs font-semibold text-muted-foreground outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {Icon && <Icon className="size-4 shrink-0 text-[hsl(var(--petrol))]" />}
        <span className="shrink-0 text-foreground">{title}</span>
        <span className="ms-auto max-w-[45%] truncate text-[10px] font-normal">{summary}</span>
        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-1.5 pb-3 pt-1">{children}</div>
    </details>
  );
}

export function WhiteboardSettingsMenu({
  orientation, displayMode, scrollAxis, paperSize, customDimensions, template, splitAxis, splitRatio,
  background, customColor, lineSpacing, lineColor, lineOpacity, customPresets, scrollSettings,
  currentPage, pageCount, sourcePage, fileSettingsCustomized, onOrientationChange, onDisplayModeChange,
  onScrollAxisChange, onPaperSizeChange, onCustomDimensionsChange, onTemplateChange, onSplitChange,
  onBackgroundChange, onCustomColorChange, onLineSpacingChange, onLineColorChange, onLineOpacityChange,
  onScrollSettingsChange, onResetFileSettings, onSourcePageChange, onOpenExport, onOpenAppSettings,
}: {
  orientation: WhiteboardOrientation;
  displayMode: WhiteboardDisplayMode;
  scrollAxis: 'vertical' | 'horizontal';
  paperSize: WhiteboardPaperSize;
  customDimensions: WhiteboardCustomDimensions;
  template: WhiteboardTemplate;
  splitAxis: 'vertical' | 'horizontal';
  splitRatio: number;
  background: 'light' | 'dark' | 'custom';
  customColor: string;
  lineSpacing: number;
  lineColor: string;
  lineOpacity: number;
  customPresets: WhiteboardCustomPreset[];
  scrollSettings: Pick<ScrollSettings, 'preset' | 'sensitivity'>;
  currentPage: number;
  pageCount: number;
  sourcePage: number | null;
  fileSettingsCustomized: boolean;
  onOrientationChange(value: WhiteboardOrientation): void;
  onDisplayModeChange(value: WhiteboardDisplayMode): void;
  onScrollAxisChange(value: 'vertical' | 'horizontal'): void;
  onPaperSizeChange(value: WhiteboardPaperSize): void;
  onCustomDimensionsChange(value: WhiteboardCustomDimensions): void;
  onTemplateChange(value: WhiteboardTemplate): void;
  onSplitChange(patch: { splitAxis?: 'vertical' | 'horizontal'; splitRatio?: number }): void;
  onBackgroundChange(value: 'light' | 'dark' | 'custom'): void;
  onCustomColorChange(value: string): void;
  onLineSpacingChange(value: number): void;
  onLineColorChange(value: string): void;
  onLineOpacityChange(value: number): void;
  onScrollSettingsChange(patch: Partial<Pick<ScrollSettings, 'preset' | 'sensitivity'>>): void;
  onResetFileSettings(): void;
  onSourcePageChange(value: number | null): void;
  onOpenExport(): void;
  onOpenAppSettings(): void;
}) {
  const { t } = useSettings();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => ({
    orientation, displayMode, scrollAxis, paperSize, customDimensions, template, splitAxis, splitRatio,
    background, customColor, lineSpacing, lineColor, lineOpacity, scrollSettings,
  }));
  const currentValues = {
    orientation, displayMode, scrollAxis, paperSize, customDimensions, template, splitAxis, splitRatio,
    background, customColor, lineSpacing, lineColor, lineOpacity, scrollSettings,
  };
  const isDirty = JSON.stringify(draft) !== JSON.stringify(currentValues);
  const [confirmSizeChange, setConfirmSizeChange] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [dimensionError, setDimensionError] = useState<string | null>(null);
  const [customWidthText, setCustomWidthText] = useState(String(customDimensions.width));
  const [customHeightText, setCustomHeightText] = useState(String(customDimensions.height));
  const patchDraft = (patch: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...patch }));
  const customDimensionDraft = {
    ...draft.customDimensions,
    width: customWidthText.trim() === '' ? 0 : Number(customWidthText),
    height: customHeightText.trim() === '' ? 0 : Number(customHeightText),
  };
  const dimensionChange = draft.orientation !== orientation || draft.paperSize !== paperSize
    || JSON.stringify(customDimensionDraft) !== JSON.stringify(customDimensions);
  const patchScroll = (patch: Partial<Pick<ScrollSettings, 'preset' | 'sensitivity'>>) => {
    patchDraft({ scrollSettings: { ...draft.scrollSettings, ...patch } });
  };
  const applyChanges = (confirmed = false) => {
    if (draft.paperSize === 'custom') {
      const error = validateWhiteboardCustomDimensions(customDimensionDraft);
      setDimensionError(error);
      if (error) return;
    }
    if (dimensionChange && !confirmed) {
      setConfirmSizeChange(true);
      return;
    }
    onOrientationChange(draft.orientation);
    onDisplayModeChange(draft.displayMode);
    onScrollAxisChange(draft.scrollAxis);
    onPaperSizeChange(draft.paperSize);
    onCustomDimensionsChange(normalizeWhiteboardCustomDimensions(customDimensionDraft));
    onTemplateChange(draft.template);
    onSplitChange({ splitAxis: draft.splitAxis, splitRatio: draft.splitRatio });
    onBackgroundChange(draft.background);
    onCustomColorChange(draft.customColor);
    onLineSpacingChange(draft.lineSpacing);
    onLineColorChange(draft.lineColor);
    onLineOpacityChange(draft.lineOpacity);
    onScrollSettingsChange(draft.scrollSettings);
    setConfirmSizeChange(false);
    setDimensionError(null);
    setOpen(false);
  };
  const updateDimensions = (patch: Partial<WhiteboardCustomDimensions>) => {
    const next = { ...customDimensionDraft, ...patch };
    const error = validateWhiteboardCustomDimensions(next);
    setDimensionError(error);
    if (!error) patchDraft({ customDimensions: normalizeWhiteboardCustomDimensions(next) });
  };
  const pageSize = whiteboardPageSize(draft.orientation === 'original' ? 'portrait' : draft.orientation,
    { width: 595, height: 842 }, draft.paperSize, draft.customDimensions);
  const boardColor = draft.background === 'dark' ? '#0b111b' : draft.background === 'custom' ? draft.customColor : '#ffffff';
  const selectedTemplate = WHITEBOARD_TEMPLATE_OPTIONS.find((choice) => choice.value === draft.template) ?? WHITEBOARD_TEMPLATE_OPTIONS[0]!;

  return (
    <Popover open={open} onOpenChange={(next) => {
      if (next) {
        setDraft({
          orientation, displayMode, scrollAxis, paperSize, customDimensions, template, splitAxis, splitRatio,
          background, customColor, lineSpacing, lineColor, lineOpacity, scrollSettings,
        });
        setCustomWidthText(String(customDimensions.width));
        setCustomHeightText(String(customDimensions.height));
        setConfirmSizeChange(false);
        setConfirmReset(false);
        setDimensionError(null);
      }
      setOpen(next);
    }}>
      <PopoverTrigger asChild>
        <button type="button" data-testid="button-whiteboard-settings"
          aria-label={t('إعدادات السبورة', 'Whiteboard settings')}
          title={t('إعدادات السبورة', 'Whiteboard settings')}
          className="pointer-events-auto grid size-6 place-items-center rounded-md border border-border/60 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <LayoutTemplate className="size-3.5" />
        </button>
      </PopoverTrigger>
      <ToolSettingsPanel asChild variant="popover">
      <PopoverContent dir="rtl" side="top" align="start" sideOffset={8}
        data-testid="whiteboard-settings-menu"
        className="theme-chrome z-[70] w-[min(22rem,calc(100vw-24px))] border-border bg-popover text-popover-foreground shadow-xl">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Settings2 className="size-4 text-[hsl(var(--gold))]" />
          {t('إعدادات السبورة', 'Whiteboard settings')}
        </h2>
        <p className="mb-3 rounded-lg border border-[hsl(var(--petrol)/.25)] bg-[hsl(var(--petrol)/.07)] px-2.5 py-2 text-[10px] leading-relaxed text-muted-foreground">
          {t('كل سبورة تحفظ افتراضياتها عند إنشائها. التعديلات هنا تخص هذه السبورة، وإعادة الضبط تعيد افتراضياتها المحفوظة.', 'Each board keeps the defaults captured when it was created. These changes apply only here; reset restores that saved set.')}
        </p>

        <SettingsDisclosure id="background" title={t('لون الخلفية', 'Background color')}
          summary={t(BACKGROUNDS.find((choice) => choice.value === draft.background)?.ar ?? 'أبيض',
            BACKGROUNDS.find((choice) => choice.value === draft.background)?.en ?? 'White')}
          icon={Paintbrush}>
          <div className="grid grid-cols-3 gap-1.5">
            {BACKGROUNDS.map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-background-${choice.value}`}
                aria-pressed={draft.background === choice.value}
                onClick={() => patchDraft({ background: choice.value })}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs transition-colors ${
                  draft.background === choice.value
                    ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground'
                    : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                <span className="size-3.5 shrink-0 rounded-full border border-border/70"
                  style={{ backgroundColor: choice.value === 'light' ? '#fff' : choice.value === 'dark' ? '#0b111b' : draft.customColor }} />
                <span>{t(choice.ar, choice.en)}</span>
              </button>
            ))}
          </div>
          {draft.background === 'custom' && (
            <label className="flex items-center justify-between gap-3 text-xs">
              <span>{t('اختيار لون مخصص', 'Choose custom color')}</span>
              <input data-testid="whiteboard-custom-color" type="color" value={draft.customColor}
                onChange={(event) => patchDraft({ customColor: event.currentTarget.value })}
                aria-label={t('لون خلفية السبورة المخصص', 'Custom whiteboard background color')}
                className="size-8 cursor-pointer rounded-md border border-border bg-transparent p-0.5" />
            </label>
          )}
        </SettingsDisclosure>

        <SettingsDisclosure id="paper-size" title={t('مقاس صفحة السبورة', 'Whiteboard paper size')}
          summary={t(WHITEBOARD_PAPER_SIZE_OPTIONS.find((choice) => choice.value === draft.paperSize)?.ar ?? 'مخصص',
            WHITEBOARD_PAPER_SIZE_OPTIONS.find((choice) => choice.value === draft.paperSize)?.en ?? 'Custom')}>
          <div className="grid grid-cols-2 gap-2">
            {WHITEBOARD_PAPER_SIZE_OPTIONS.map((choice) => (
              <PaperOptionCard key={choice.value} value={choice.value} label={t(choice.ar, choice.en)}
                width={whiteboardPageSize(draft.orientation === 'original' ? 'portrait' : draft.orientation,
                  { width: 595, height: 842 }, choice.value, draft.customDimensions).width}
                height={whiteboardPageSize(draft.orientation === 'original' ? 'portrait' : draft.orientation,
                  { width: 595, height: 842 }, choice.value, draft.customDimensions).height}
                dimensions={choice.value === 'custom' ? whiteboardDimensionSummary(draft.customDimensions)
                  : choice.value === 'original' ? t('حسب الملف', 'Match file')
                    : `${draft.orientation === 'landscape'
                      ? WHITEBOARD_PHYSICAL_PAPER_MM[choice.value as keyof typeof WHITEBOARD_PHYSICAL_PAPER_MM].height
                      : WHITEBOARD_PHYSICAL_PAPER_MM[choice.value as keyof typeof WHITEBOARD_PHYSICAL_PAPER_MM].width} × ${draft.orientation === 'landscape'
                        ? WHITEBOARD_PHYSICAL_PAPER_MM[choice.value as keyof typeof WHITEBOARD_PHYSICAL_PAPER_MM].width
                        : WHITEBOARD_PHYSICAL_PAPER_MM[choice.value as keyof typeof WHITEBOARD_PHYSICAL_PAPER_MM].height} mm`}
                selected={draft.paperSize === choice.value}
                onSelect={() => patchDraft({
                  paperSize: choice.value,
                  orientation: choice.value === 'original' ? 'original' : draft.orientation === 'original' ? 'portrait' : draft.orientation,
                })} />
            ))}
          </div>
          {draft.paperSize === 'custom' && (
            <div className="space-y-2 rounded-lg border border-border/70 bg-background/30 p-2">
              <p className="text-[10px] text-muted-foreground">{t('الأبعاد المخصصة', 'Custom dimensions')}</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[10px]">
                  <span>{t('العرض', 'Width')}</span>
                  <input type="number" min="0" step={draft.customDimensions.unit === 'px' ? 1 : 0.1}
                    value={customWidthText}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setCustomWidthText(value);
                      const error = validateWhiteboardCustomDimensions({ ...customDimensionDraft, width: value === '' ? 0 : Number(value) });
                      setDimensionError(error);
                      if (!error) updateDimensions({ width: Number(value) });
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 font-mono-num" />
                </label>
                <label className="space-y-1 text-[10px]">
                  <span>{t('الارتفاع', 'Height')}</span>
                  <input type="number" min="0" step={draft.customDimensions.unit === 'px' ? 1 : 0.1}
                    value={customHeightText}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setCustomHeightText(value);
                      const error = validateWhiteboardCustomDimensions({ ...customDimensionDraft, height: value === '' ? 0 : Number(value) });
                      setDimensionError(error);
                      if (!error) updateDimensions({ height: Number(value) });
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 font-mono-num" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={draft.customDimensions.unit}
                  onChange={(event) => {
                    const unit = event.target.value as WhiteboardCustomDimensions['unit'];
                    const points = whiteboardDimensionsToPoints(draft.customDimensions);
                    const unitsPerPoint = unit === 'mm' ? 25.4 / 72 : unit === 'cm' ? 2.54 / 72 : unit === 'in' ? 1 / 72 : draft.customDimensions.dpi / 72;
                    const next = {
                      ...draft.customDimensions,
                      unit,
                      width: Number((points.width * unitsPerPoint).toFixed(unit === 'px' ? 0 : 1)),
                      height: Number((points.height * unitsPerPoint).toFixed(unit === 'px' ? 0 : 1)),
                    };
                    setCustomWidthText(String(next.width));
                    setCustomHeightText(String(next.height));
                    patchDraft({ customDimensions: next });
                    setDimensionError(validateWhiteboardCustomDimensions(next));
                  }}
                  className="h-9 rounded-md border border-input bg-background px-2 text-[10px]">
                  <option value="mm">mm</option><option value="cm">cm</option><option value="in">in</option><option value="px">px</option>
                </select>
                {draft.customDimensions.unit === 'px' && (
                  <select value={draft.customDimensions.dpi}
                    onChange={(event) => patchDraft({ customDimensions: { ...draft.customDimensions, dpi: Number(event.target.value) as WhiteboardCustomDimensions['dpi'] } })}
                    className="h-9 rounded-md border border-input bg-background px-2 text-[10px]">
                    {[96, 150, 300].map((dpi) => <option key={dpi} value={dpi}>{dpi} DPI</option>)}
                  </select>
                )}
              </div>
              <p className="font-mono-num text-[10px] text-muted-foreground" dir="ltr">{whiteboardDimensionSummary(draft.customDimensions)}</p>
              {dimensionError && <p role="alert" className="text-[10px] text-destructive">{t('أدخل أبعادًا صالحة وآمنة.', 'Enter valid, safe dimensions.')}</p>}
              {customPresets.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {customPresets.map((preset) => (
                    <button key={preset.id} type="button" onClick={() => {
                      setCustomWidthText(String(preset.dimensions.width));
                      setCustomHeightText(String(preset.dimensions.height));
                      setDimensionError(null);
                      patchDraft({ customDimensions: preset.dimensions, paperSize: 'custom' });
                    }}
                      className="min-h-8 rounded-md border border-border/70 px-2 text-[10px] hover:bg-secondary">{preset.name}</button>
                  ))}
                </div>
              )}
            </div>
          )}
        </SettingsDisclosure>

        <SettingsDisclosure id="orientation" title={t('اتجاه صفحة السبورة', 'Whiteboard page orientation')}
          summary={draft.orientation === 'landscape' ? t('عرضي', 'Landscape')
            : draft.orientation === 'original' ? t('حسب الملف', 'Match file') : t('طولي', 'Portrait')}>
          <div className="grid grid-cols-2 gap-2">
            {([
              { value: 'portrait' as const, label: t('رأسي (طولي)', 'Portrait'), landscape: false },
              { value: 'landscape' as const, label: t('أفقي (عرضي)', 'Landscape'), landscape: true },
            ]).map((choice) => (
              <OrientationOptionCard key={choice.value} value={choice.value} label={choice.label} landscape={choice.landscape}
                selected={draft.orientation === choice.value} onSelect={() => patchDraft({ orientation: choice.value })} />
            ))}
          </div>
        </SettingsDisclosure>

        <SettingsDisclosure id="display-mode" title={t('طريقة العرض', 'Display mode')}
          summary={t(DISPLAY_MODES.find((choice) => choice.value === draft.displayMode)?.ar ?? 'ملاءمة العرض',
            DISPLAY_MODES.find((choice) => choice.value === draft.displayMode)?.en ?? 'Fit Width')}>
          <div className="grid grid-cols-3 gap-1">
            {DISPLAY_MODES.map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-display-${choice.value}`}
                aria-pressed={draft.displayMode === choice.value} onClick={() => patchDraft({ displayMode: choice.value })}
                className={`min-h-9 rounded-lg border px-1 text-[10px] ${
                  draft.displayMode === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground' : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(choice.ar, choice.en)}
              </button>
            ))}
          </div>
        </SettingsDisclosure>

        <SettingsDisclosure id="scroll-axis" title={t('اتجاه التمرير', 'Scroll direction')}
          summary={draft.scrollAxis === 'horizontal' ? t('أفقي', 'Horizontal') : t('رأسي', 'Vertical')}>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              { value: 'vertical', ar: 'رأسي', en: 'Vertical' },
              { value: 'horizontal', ar: 'أفقي', en: 'Horizontal' },
            ] as const).map((choice) => (
              <button key={choice.value} type="button" data-testid={`whiteboard-axis-${choice.value}`}
                aria-pressed={draft.scrollAxis === choice.value} onClick={() => patchDraft({ scrollAxis: choice.value })}
                className={`min-h-9 rounded-lg border px-2 text-xs ${
                  draft.scrollAxis === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground' : 'border-border/70 text-muted-foreground hover:bg-secondary'
                }`}>
                {t(choice.ar, choice.en)}
              </button>
            ))}
          </div>
        </SettingsDisclosure>

        {fileSettingsCustomized && (
          <SettingsDisclosure id="saved-defaults" title={t('إعدادات هذه السبورة', 'This board’s settings')}
            summary={t('مخصّصة', 'Customized')}>
            <button type="button" data-testid="button-whiteboard-reset-file-settings" onClick={() => setConfirmReset(true)}
              className="mt-2 min-h-9 w-full rounded-lg border border-[hsl(var(--gold)/.4)] px-2 text-xs text-[hsl(var(--gold))] hover:bg-[hsl(var(--gold)/.08)]">
              {t('استعادة افتراضيات السبورة المحفوظة', 'Restore saved board defaults')}
            </button>
          {confirmReset && (
            <div role="alert" className="space-y-2 rounded-lg border border-amber-400/50 bg-amber-400/10 p-2.5 text-[10px]">
              <p>{t('سيُعاد هذا الملف إلى افتراضيات السبورة المحفوظة عند إنشائه، وقد يتغير مقاس الصفحة. ستبقى الكتابة محفوظة. هل تريد المتابعة؟', 'This board will return to its saved creation defaults and its page size may change. Existing ink will remain. Continue?')}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" data-testid="button-confirm-reset-whiteboard-settings" onClick={() => {
                  onResetFileSettings();
                  setConfirmReset(false);
                  setOpen(false);
                }} className="min-h-10 rounded-md bg-amber-400 px-2 font-semibold text-slate-950">{t('تأكيد الإعادة', 'Confirm reset')}</button>
                <button type="button" onClick={() => setConfirmReset(false)} className="min-h-10 rounded-md border border-border/70 px-2">{t('إلغاء', 'Cancel')}</button>
              </div>
            </div>
          )}
          </SettingsDisclosure>
        )}

        {pageCount > 0 && (
          <SettingsDisclosure id="pdf-source" title={t('مرجع صفحة PDF لهذه الصفحة', 'PDF source for this board page')}
            summary={sourcePage === null ? t('غير مرتبطة', 'Unlinked') : `${sourcePage} / ${pageCount}`}>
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
          </SettingsDisclosure>
        )}

        <SettingsDisclosure id="template" title={t('قالب صفحة السبورة', 'Whiteboard page template')}
          summary={t(selectedTemplate.ar, selectedTemplate.en)} icon={Rows3}>
          <div className="grid grid-cols-2 gap-2">
            {WHITEBOARD_TEMPLATE_OPTIONS.map((choice) => (
              <TemplateOptionCard key={choice.value} value={choice.value} label={t(choice.ar, choice.en)} kind={TEMPLATE_KINDS[choice.value]}
                selected={draft.template === choice.value} onSelect={() => patchDraft({ template: choice.value })}
                splitAxis={draft.splitAxis} splitRatio={draft.splitRatio} backgroundColor={boardColor}
                lineColor={draft.lineColor} lineOpacity={draft.lineOpacity} />
            ))}
          </div>
          {draft.template === 'split-custom' && (
            <div className="space-y-2 rounded-lg border border-border/70 bg-background/30 p-2">
              <div className="grid grid-cols-2 gap-1">
                {([
                  { value: 'vertical' as const, ar: 'أعمدة رأسية', en: 'Vertical columns' },
                  { value: 'horizontal' as const, ar: 'أقسام أفقية', en: 'Horizontal sections' },
                ]).map((choice) => (
                  <button key={choice.value} type="button" aria-pressed={draft.splitAxis === choice.value}
                    onClick={() => patchDraft({ splitAxis: choice.value })}
                    className={`min-h-9 rounded-md border px-1 text-[10px] ${draft.splitAxis === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)]' : 'border-border/70'}`}>
                    {t(choice.ar, choice.en)}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {WHITEBOARD_SPLIT_RATIOS.map((ratio) => (
                  <button key={ratio} type="button" aria-pressed={draft.splitRatio === ratio}
                    onClick={() => patchDraft({ splitRatio: ratio })}
                    className={`min-h-9 rounded-md border px-1 text-[10px] ${draft.splitRatio === ratio ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)]' : 'border-border/70'}`}>
                    {Math.round(ratio * 100)} / {Math.round((1 - ratio) * 100)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {(draft.template === 'ruled' || draft.template === 'grid') && (
            <>
              <label htmlFor="whiteboard-line-spacing" className="flex items-center justify-between gap-3 text-xs">
                <span>{draft.template === 'grid' ? t('حجم المربعات', 'Grid square size') : t('المسافة بين السطور', 'Line spacing')}</span>
                <output data-testid="whiteboard-line-spacing-value" htmlFor="whiteboard-line-spacing"
                  className="font-mono-num text-[hsl(var(--gold))]">{draft.lineSpacing} px</output>
              </label>
              <input id="whiteboard-line-spacing" data-testid="whiteboard-line-spacing" type="range"
                min={12} max={72} step={2} value={draft.lineSpacing} dir="ltr"
                onChange={(event) => patchDraft({ lineSpacing: Number(event.currentTarget.value) })}
                aria-label={t('المسافة بين سطور السبورة', 'Whiteboard line spacing')}
                className="w-full accent-[hsl(var(--petrol))]" />
            </>
          )}
          {draft.template !== 'blank' && (
            <label className="flex items-center justify-between gap-3 text-xs">
                <span>{t('لون السطور', 'Line color')}</span>
                <input data-testid="whiteboard-line-color" type="color" value={draft.lineColor}
                  onChange={(event) => patchDraft({ lineColor: event.currentTarget.value })}
                  aria-label={t('لون خطوط قالب السبورة', 'Whiteboard template line color')}
                  className="size-8 cursor-pointer rounded-md border border-border bg-transparent p-0.5" />
              </label>
          )}
          {draft.template !== 'blank' && (
            <label className="space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span>{t('شفافية خطوط القالب', 'Guide opacity')}</span><output>{draft.lineOpacity}%</output>
              </span>
              <input type="range" min={10} max={100} step={5} value={draft.lineOpacity} dir="ltr"
                onChange={(event) => patchDraft({ lineOpacity: Number(event.currentTarget.value) })}
                className="w-full accent-[hsl(var(--petrol))]" />
            </label>
          )}
          <WhiteboardSettingsPreview
            orientationLabel={draft.orientation === 'landscape' ? t('أفقي', 'Landscape') : draft.orientation === 'original' ? t('حسب الملف', 'Match file') : t('رأسي', 'Portrait')}
            paperLabel={t(WHITEBOARD_PAPER_SIZE_OPTIONS.find((option) => option.value === draft.paperSize)?.ar ?? 'مخصص',
              WHITEBOARD_PAPER_SIZE_OPTIONS.find((option) => option.value === draft.paperSize)?.en ?? 'Custom')}
            dimensions={draft.paperSize === 'custom'
              ? whiteboardDimensionSummary(customDimensionDraft)
              : draft.paperSize === 'original' ? t('حسب الملف', 'Match file')
                : `${pageSize.width.toFixed(0)} × ${pageSize.height.toFixed(0)} pt`}
            templateLabel={t(selectedTemplate.ar, selectedTemplate.en)}
            width={pageSize.width} height={pageSize.height} templateKind={TEMPLATE_KINDS[draft.template]}
            splitAxis={draft.splitAxis} splitRatio={draft.splitRatio}
            backgroundColor={boardColor} lineColor={draft.lineColor} lineOpacity={draft.lineOpacity} />
        </SettingsDisclosure>

        <SettingsDisclosure id="scroll-speed" title={t('سرعة تمرير السبورة', 'Whiteboard scroll speed')}
          summary={t(PRESETS.find((preset) => preset.value === draft.scrollSettings.preset)?.ar ?? 'عادي',
            PRESETS.find((preset) => preset.value === draft.scrollSettings.preset)?.en ?? 'Normal')} icon={Gauge}>
          <div className="grid grid-cols-4 gap-1">
            {PRESETS.map((preset) => (
              <button key={preset.value} type="button" data-testid={`whiteboard-scroll-${preset.value}`}
                aria-pressed={draft.scrollSettings.preset === preset.value}
                onClick={() => patchScroll({ preset: preset.value })}
                className={`min-h-8 rounded-md border px-1 text-[10px] ${
                  draft.scrollSettings.preset === preset.value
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
                className="font-mono-num text-[hsl(var(--gold))]">{draft.scrollSettings.sensitivity}%</output>
          </label>
          <input id="whiteboard-scroll-sensitivity" data-testid="whiteboard-scroll-sensitivity" type="range"
            min={50} max={200} step={5} value={draft.scrollSettings.sensitivity} dir="ltr"
            onChange={(event) => patchScroll({ sensitivity: Number(event.currentTarget.value) })}
            aria-label={t('حساسية تمرير السبورة', 'Whiteboard scroll sensitivity')}
            className="w-full accent-[hsl(var(--petrol))]" />
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            {t('هذه السرعة منفصلة عن تمرير صفحات PDF.', 'This speed is separate from PDF scrolling.')}
          </p>
        </SettingsDisclosure>
        {confirmSizeChange && (
          <div role="alert" className="space-y-2 rounded-lg border border-amber-400/50 bg-amber-400/10 p-2.5 text-[10px]">
            <p>{t('تغيير أبعاد الصفحة سيعيد تأطير المساحة الحالية، مع بقاء الكتابة والعناصر محفوظة. هل تريد المتابعة؟', 'Changing page dimensions reframes the current canvas; existing ink and objects remain saved. Continue?')}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" data-testid="button-confirm-whiteboard-size" onClick={() => applyChanges(true)}
                className="min-h-10 rounded-md bg-amber-400 px-2 font-semibold text-slate-950">{t('تأكيد تطبيق المقاس', 'Confirm size change')}</button>
              <button type="button" onClick={() => setConfirmSizeChange(false)}
                className="min-h-10 rounded-md border border-border/70 px-2">{t('إلغاء', 'Cancel')}</button>
            </div>
          </div>
        )}
        {dimensionError && <p role="alert" className="text-xs text-destructive">{t('المقاس غير صالح؛ تحقق من العرض والارتفاع.', 'Invalid size; check width and height.')}</p>}
        <button type="button" data-testid="button-apply-whiteboard-file-settings" onClick={() => applyChanges()}
          disabled={!isDirty || Boolean(dimensionError)}
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[hsl(var(--petrol))] px-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-45">
          <Check className="size-4" />{t('تطبيق الإعدادات على هذه السبورة', 'Apply settings to this board')}
        </button>
        <button type="button" data-testid="button-whiteboard-export" onClick={onOpenExport}
          className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[hsl(var(--gold)/.55)] bg-[hsl(var(--gold)/.08)] px-3 text-xs font-semibold text-foreground hover:bg-[hsl(var(--gold)/.14)]">
          <span aria-hidden="true">⇩</span>{t('تصدير السبورة إلى PDF أو صور', 'Export whiteboard to PDF or images')}
        </button>
        <button type="button" data-testid="button-whiteboard-app-settings" onClick={onOpenAppSettings}
          className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-border/70 px-3 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">
          <Settings2 className="size-3.5" />{t('إعدادات السبورة العامة', 'App-wide whiteboard settings')}
        </button>
      </PopoverContent>
      </ToolSettingsPanel>
    </Popover>
  );
}
