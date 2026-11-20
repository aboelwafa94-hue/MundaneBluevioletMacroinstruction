import { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Save, Trash2 } from 'lucide-react';
import {
  OrientationOptionCard, PaperOptionCard, TemplateOptionCard, WhiteboardSettingsPreview,
  type TemplateKind,
} from '@/components/whiteboard-settings-visuals';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useSettings, type BoardBackground } from '@/lib/settings';
import {
  normalizeWhiteboardCustomDimensions, validateWhiteboardCustomDimensions, whiteboardDimensionSummary,
  whiteboardDimensionsToPoints, whiteboardPageSize, WHITEBOARD_PAPER_SIZE_OPTIONS,
  WHITEBOARD_PHYSICAL_PAPER_MM, WHITEBOARD_SPLIT_RATIOS, WHITEBOARD_TEMPLATE_OPTIONS,
  type WhiteboardCustomDimensions, type WhiteboardCustomPreset, type WhiteboardDisplaySettings,
  type WhiteboardOrientation, type WhiteboardPaperSize, type WhiteboardTemplate,
} from '@/lib/whiteboard-state';

export interface WhiteboardEditorValues {
  whiteboardDisplay: WhiteboardDisplaySettings;
  boardBackground: BoardBackground;
  boardCustomColor: string;
  boardLineSpacing: number;
  boardLineColor: string;
  boardLineOpacity: number;
}

interface Props {
  values: WhiteboardEditorValues;
  customPresets: WhiteboardCustomPreset[];
  onApply: (values: WhiteboardEditorValues) => void;
  onCustomPresetsChange: (presets: WhiteboardCustomPreset[]) => void;
}

const DEFAULT_BOARD_SIZE = { width: 595, height: 842 };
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
const PAPER_LABELS: Record<WhiteboardPaperSize, [string, string]> = {
  original: ['حسب أبعاد الملف', 'Match file'],
  a5: ['A5', 'A5'],
  a4: ['A4', 'A4'],
  a3: ['A3', 'A3'],
  letter: ['Letter', 'Letter'],
  custom: ['مقاس مخصص', 'Custom size'],
};

function colorFor(background: BoardBackground, custom: string) {
  return background === 'dark' ? '#0b111b' : background === 'custom' ? custom : '#ffffff';
}

function physicalDimensionsLabel(size: WhiteboardPaperSize, orientation: WhiteboardOrientation, custom: WhiteboardCustomDimensions) {
  if (size === 'custom') return whiteboardDimensionSummary(custom);
  if (size === 'original') return 'حسب أبعاد الملف';
  const base = WHITEBOARD_PHYSICAL_PAPER_MM[size];
  const landscape = orientation === 'landscape';
  return `${landscape ? base.height : base.width} × ${landscape ? base.width : base.height} mm`;
}

function errorLabel(error: string | null, t: (ar: string, en: string) => string) {
  if (!error) return '';
  const messages: Record<string, [string, string]> = {
    invalid: ['أدخل أبعادًا صالحة.', 'Enter valid dimensions.'],
    width: ['العرض يجب أن يكون رقمًا أكبر من صفر.', 'Width must be a number greater than zero.'],
    height: ['الارتفاع يجب أن يكون رقمًا أكبر من صفر.', 'Height must be a number greater than zero.'],
    unit: ['اختر وحدة قياس صالحة.', 'Choose a valid unit.'],
    dpi: ['اختر دقة 96 أو 150 أو 300 DPI.', 'Choose 96, 150, or 300 DPI.'],
    'too-small': ['أقل بُعد فعلي مسموح هو نصف بوصة.', 'The smallest physical dimension is half an inch.'],
    'too-large': ['المقاس كبير جدًا. قلل الأبعاد لتجنب بطء الجهاز.', 'This size is too large. Reduce it to avoid device performance issues.'],
    aspect: ['النسبة بين العرض والارتفاع يجب أن تكون بين 1:10 و10:1.', 'The width-to-height ratio must be between 1:10 and 10:1.'],
  };
  const [ar, en] = messages[error] ?? messages.invalid!;
  return t(ar, en);
}

function SettingSection({ id, title, detail, children, className = '' }: {
  id: string; title: string; detail?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <section data-setting-id={id} className={`space-y-1.5 rounded-xl border border-[hsl(var(--petrol)/.24)] bg-card/60 p-2.5 shadow-sm ${className}`}>
      <div>
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
        {detail && <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{detail}</p>}
      </div>
      {children}
    </section>
  );
}

function ChoiceButton({ id, label, selected, onClick }: { id: string; label: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" data-testid={id} aria-pressed={selected} onClick={onClick}
      className={`min-h-11 touch-manipulation rounded-xl border px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        selected ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] font-semibold text-foreground shadow-sm' : 'border-border bg-background/50 text-muted-foreground hover:bg-secondary'
      }`}>
      {label}
    </button>
  );
}

export function WhiteboardSettingsEditor({ values, customPresets, onApply, onCustomPresetsChange }: Props) {
  const { t } = useSettings();
  const initialSignature = JSON.stringify(values);
  const [draft, setDraft] = useState(values);
  const [widthText, setWidthText] = useState(String(values.whiteboardDisplay.customDimensions.width));
  const [heightText, setHeightText] = useState(String(values.whiteboardDisplay.customDimensions.height));
  const [presetName, setPresetName] = useState('');
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savedSignature, setSavedSignature] = useState<string | null>(null);

  useEffect(() => {
    setDraft(values);
    setWidthText(String(values.whiteboardDisplay.customDimensions.width));
    setHeightText(String(values.whiteboardDisplay.customDimensions.height));
  }, [initialSignature]);

  const display = draft.whiteboardDisplay;
  const dimensionDraft: WhiteboardCustomDimensions = {
    ...display.customDimensions,
    width: widthText.trim() === '' ? 0 : Number(widthText),
    height: heightText.trim() === '' ? 0 : Number(heightText),
  };
  const dimensionError = display.paperSize === 'custom' ? validateWhiteboardCustomDimensions(dimensionDraft) : null;
  const resolvedDimensions = display.paperSize === 'custom'
    ? whiteboardDimensionsToPoints(normalizeWhiteboardCustomDimensions(display.customDimensions))
    : whiteboardPageSize(display.orientation, DEFAULT_BOARD_SIZE, display.paperSize, display.customDimensions);
  const previewSize = whiteboardPageSize(display.orientation, DEFAULT_BOARD_SIZE, display.paperSize, display.customDimensions);
  const backgroundColor = colorFor(draft.boardBackground, draft.boardCustomColor);
  const isDirty = JSON.stringify(draft) !== initialSignature;
  const saved = savedSignature === initialSignature;
  const updateDisplay = (patch: Partial<WhiteboardDisplaySettings>) => setDraft((current) => ({
    ...current,
    whiteboardDisplay: { ...current.whiteboardDisplay, ...patch },
  }));
  const updateDimensions = (patch: Partial<WhiteboardCustomDimensions>) => {
    const next = { ...display.customDimensions, ...patch };
    const error = validateWhiteboardCustomDimensions(next);
    if (!error) updateDisplay({ customDimensions: normalizeWhiteboardCustomDimensions(next) });
  };
  const changeUnit = (unit: WhiteboardCustomDimensions['unit']) => {
    const points = whiteboardDimensionsToPoints(display.customDimensions);
    const dpi = display.customDimensions.dpi;
    const unitsPerPoint = unit === 'mm' ? 25.4 / 72 : unit === 'cm' ? 2.54 / 72 : unit === 'in' ? 1 / 72 : dpi / 72;
    const converted = {
      ...display.customDimensions,
      unit,
      width: Number((points.width * unitsPerPoint).toFixed(unit === 'px' ? 0 : 1)),
      height: Number((points.height * unitsPerPoint).toFixed(unit === 'px' ? 0 : 1)),
    };
    setWidthText(String(converted.width));
    setHeightText(String(converted.height));
    updateDisplay({ customDimensions: normalizeWhiteboardCustomDimensions(converted) });
  };
  const changeDpi = (dpi: WhiteboardCustomDimensions['dpi']) => {
    const converted = { ...display.customDimensions, dpi };
    updateDisplay({ customDimensions: normalizeWhiteboardCustomDimensions(converted) });
  };
  const selectPaper = (paperSize: WhiteboardPaperSize) => updateDisplay({
    paperSize,
    orientation: paperSize === 'original'
      ? 'original'
      : display.orientation === 'original' ? 'portrait' : display.orientation,
  });
  const savePreset = () => {
    const name = presetName.trim();
    if (!name || dimensionError) return;
    const preset: WhiteboardCustomPreset = {
      id: `paper-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: name.slice(0, 80),
      dimensions: normalizeWhiteboardCustomDimensions(dimensionDraft),
      createdAt: Date.now(),
    };
    onCustomPresetsChange([...customPresets, preset].slice(-100));
    setPresetName('');
  };
  const renamePreset = (id: string) => {
    const name = renameText.trim();
    if (!name) return;
    onCustomPresetsChange(customPresets.map((preset) => preset.id === id ? { ...preset, name: name.slice(0, 80) } : preset));
    setRenameId(null);
    setRenameText('');
  };
  const deletePreset = (id: string) => {
    onCustomPresetsChange(customPresets.filter((preset) => preset.id !== id));
    setConfirmDeleteId(null);
  };
  const saveSettings = () => {
    if (dimensionError) return;
    const nextValues = {
      ...draft,
      whiteboardDisplay: {
        ...display,
        customDimensions: normalizeWhiteboardCustomDimensions(dimensionDraft),
      },
    };
    setSavedSignature(JSON.stringify(nextValues));
    onApply(nextValues);
  };
  const templateOptions = useMemo(() => WHITEBOARD_TEMPLATE_OPTIONS.map((option) => ({
    ...option,
    kind: TEMPLATE_KINDS[option.value],
  })), []);
  const selectedTemplate = WHITEBOARD_TEMPLATE_OPTIONS.find((option) => option.value === display.template)
    ?? WHITEBOARD_TEMPLATE_OPTIONS[0]!;
  const backgroundLabel = draft.boardBackground === 'light' ? t('فاتح', 'Light')
    : draft.boardBackground === 'dark' ? t('داكن', 'Dark') : t('مخصص', 'Custom');
  const lineSummary = display.template === 'blank'
    ? t('بلا خطوط', 'No guide lines')
    : `${draft.boardLineColor.toUpperCase()} · ${draft.boardLineOpacity}%`;

  return (
    <div className="space-y-1.5" data-testid="whiteboard-defaults-editor">
      <SettingSection id="whiteboard-orientation-default" title={t('اتجاه صفحة السبورة الافتراضي', 'Default whiteboard orientation')}
        detail={t('تغيير الافتراضي يؤثر على السبورات الجديدة فقط. استخدم إعدادات الملف لتطبيقه على سبورة موجودة.', 'Default changes affect new boards only. Use the file settings to apply them to an existing board.')}>
        <div className="grid w-full grid-cols-2 gap-1.5">
          {([
            { value: 'portrait', label: t('رأسي (طولي)', 'Portrait'), landscape: false },
            { value: 'landscape', label: t('أفقي (عرضي)', 'Landscape'), landscape: true },
          ] as const).map((option) => (
            <OrientationOptionCard key={option.value} value={option.value} label={option.label} landscape={option.landscape}
              selected={display.orientation === option.value} onSelect={() => updateDisplay({ orientation: option.value })} />
          ))}
        </div>
      </SettingSection>

      <SettingSection id="whiteboard-paper-size-default" title={t('مقاس صفحة السبورة الافتراضي', 'Default whiteboard paper size')}>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
          {WHITEBOARD_PAPER_SIZE_OPTIONS.map((option) => {
            const size = whiteboardPageSize(display.orientation, DEFAULT_BOARD_SIZE, option.value, display.customDimensions);
            return (
              <PaperOptionCard key={option.value} value={option.value} label={t(...PAPER_LABELS[option.value])}
                width={size.width} height={size.height}
                dimensions={physicalDimensionsLabel(option.value, display.orientation, display.customDimensions)}
                selected={display.paperSize === option.value} onSelect={() => selectPaper(option.value)} />
            );
          })}
        </div>
      </SettingSection>

      {display.paperSize === 'custom' && (
        <SettingSection id="whiteboard-custom-dimensions" title={t('مقاس مخصص', 'Custom dimensions')}
          detail={t('للبيكسل حجم طباعة يعتمد على DPI المحدد. الحدود تمنع مقاسات قد تبطئ الجهاز.', 'Pixel dimensions have a print size based on DPI. Limits prevent sizes that could slow the device.')}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_140px]">
            <label className="space-y-1 text-sm">
              <span>{t('العرض', 'Width')}</span>
              <input data-testid="whiteboard-custom-width" type="number" min="0" step={display.customDimensions.unit === 'px' ? 1 : 0.1}
                inputMode="decimal" value={widthText} onChange={(event) => {
                  const value = event.currentTarget.value;
                  setWidthText(value);
                  const next = { ...dimensionDraft, width: value === '' ? 0 : Number(value) };
                  if (!validateWhiteboardCustomDimensions(next)) updateDimensions({ width: next.width });
                }}
                 className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono-num" />
            </label>
            <label className="space-y-1 text-sm">
              <span>{t('الارتفاع', 'Height')}</span>
              <input data-testid="whiteboard-custom-height" type="number" min="0" step={display.customDimensions.unit === 'px' ? 1 : 0.1}
                inputMode="decimal" value={heightText} onChange={(event) => {
                  const value = event.currentTarget.value;
                  setHeightText(value);
                  const next = { ...dimensionDraft, height: value === '' ? 0 : Number(value) };
                  if (!validateWhiteboardCustomDimensions(next)) updateDimensions({ height: next.height });
                }}
                 className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono-num" />
            </label>
            <label className="space-y-1 text-sm">
              <span>{t('الوحدة', 'Unit')}</span>
              <select data-testid="whiteboard-custom-unit" value={display.customDimensions.unit}
                onChange={(event) => changeUnit(event.target.value as WhiteboardCustomDimensions['unit'])}
                 className="h-10 w-full rounded-lg border border-input bg-background px-2">
                <option value="mm">{t('ملليمتر (mm)', 'Millimeters (mm)')}</option>
                <option value="cm">{t('سنتيمتر (cm)', 'Centimeters (cm)')}</option>
                <option value="in">{t('بوصة (in)', 'Inches (in)')}</option>
                <option value="px">{t('بيكسل (px)', 'Pixels (px)')}</option>
              </select>
            </label>
          </div>
          {display.customDimensions.unit === 'px' && (
            <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-border bg-background/50 px-3 text-sm">
              <span>{t('دقة الطباعة', 'Print resolution')}</span>
              <select data-testid="whiteboard-custom-dpi" value={display.customDimensions.dpi}
                onChange={(event) => changeDpi(Number(event.target.value) as WhiteboardCustomDimensions['dpi'])}
                className="h-8 rounded-md border border-input bg-background px-2">
                {[96, 150, 300].map((dpi) => <option key={dpi} value={dpi}>{dpi} DPI</option>)}
              </select>
            </label>
          )}
          <p data-testid="whiteboard-custom-equivalent" className="text-xs text-muted-foreground" dir="auto">
            {t('المقاس المكافئ: ', 'Equivalent size: ')}<span dir="ltr" className="font-mono-num">{whiteboardDimensionSummary(dimensionError ? display.customDimensions : dimensionDraft)}</span>
          </p>
          {dimensionError && <p role="alert" data-testid="whiteboard-custom-dimension-error" className="text-xs font-medium text-destructive">{errorLabel(dimensionError, t)}</p>}

          <div className="flex flex-col gap-2 sm:flex-row">
            <input data-testid="whiteboard-custom-preset-name" value={presetName} maxLength={80}
              onChange={(event) => setPresetName(event.currentTarget.value)}
              placeholder={t('اسم المقاس لحفظه', 'Name this reusable size')}
              className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm" />
            <button type="button" data-testid="button-save-whiteboard-custom-preset"
              onClick={savePreset} disabled={!presetName.trim() || Boolean(dimensionError)}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[hsl(var(--petrol)/.4)] bg-[hsl(var(--petrol)/.08)] px-4 text-sm font-semibold disabled:opacity-45">
              <Save className="size-4" />{t('حفظ المقاس', 'Save size')}
            </button>
          </div>
          {customPresets.length > 0 && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-semibold text-muted-foreground">{t('المقاسات المحفوظة على هذا الجهاز', 'Saved on this device')}</p>
              {customPresets.map((preset) => (
              <div key={preset.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/40 p-1.5">
                  {renameId === preset.id ? (
                    <>
                      <input autoFocus value={renameText} maxLength={80} onChange={(event) => setRenameText(event.currentTarget.value)}
                        className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm" />
                      <button type="button" data-testid={`button-rename-save-${preset.id}`} onClick={() => renamePreset(preset.id)}
                        className="min-h-9 rounded-md bg-secondary px-3 text-xs">{t('حفظ', 'Save')}</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => {
                      setWidthText(String(preset.dimensions.width));
                      setHeightText(String(preset.dimensions.height));
                      updateDisplay({ paperSize: 'custom', customDimensions: preset.dimensions });
                       }} className="min-h-9 min-w-0 flex-1 text-start">
                      <span className="block truncate text-sm font-semibold">{preset.name}</span>
                      <span dir="ltr" className="block text-[11px] text-muted-foreground">{whiteboardDimensionSummary(preset.dimensions)}</span>
                    </button>
                  )}
                  <button type="button" aria-label={t(`إعادة تسمية ${preset.name}`, `Rename ${preset.name}`)}
                    onClick={() => { setRenameId(preset.id); setRenameText(preset.name); setConfirmDeleteId(null); }}
                     className="grid size-9 shrink-0 place-items-center rounded-md border border-border text-muted-foreground hover:text-foreground">
                    <Pencil className="size-4" />
                  </button>
                  {confirmDeleteId === preset.id ? (
                    <>
                      <span className="w-full text-xs text-destructive">{t('تأكيد حذف المقاس المحفوظ؟', 'Delete this saved size?')}</span>
                      <button type="button" data-testid={`button-confirm-delete-${preset.id}`} onClick={() => deletePreset(preset.id)}
                       className="min-h-9 rounded-md bg-destructive px-3 text-xs text-destructive-foreground">{t('حذف', 'Delete')}</button>
                       <button type="button" onClick={() => setConfirmDeleteId(null)} className="min-h-9 rounded-md border border-border px-3 text-xs">{t('إلغاء', 'Cancel')}</button>
                    </>
                  ) : (
                    <button type="button" aria-label={t(`حذف ${preset.name}`, `Delete ${preset.name}`)}
                      onClick={() => { setConfirmDeleteId(preset.id); setRenameId(null); }}
                       className="grid size-9 shrink-0 place-items-center rounded-md border border-border text-muted-foreground hover:text-destructive">
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </SettingSection>
      )}

      <SettingSection id="whiteboard-template-default" title={t('قالب صفحة السبورة الافتراضي', 'Default whiteboard page template')}
        detail={t('معاينات مصغرة تُظهر خطوط الصفحة الفعلية قبل الاختيار.', 'Miniature previews show each page guide before selection.')}>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
          {templateOptions.map((option) => (
            <TemplateOptionCard key={option.value} value={option.value} label={t(option.ar, option.en)} kind={option.kind}
              selected={display.template === option.value} onSelect={() => updateDisplay({ template: option.value })}
              splitAxis={display.splitAxis} splitRatio={display.splitRatio}
              backgroundColor={backgroundColor} lineColor={draft.boardLineColor} lineOpacity={draft.boardLineOpacity}
              compact />
          ))}
        </div>
      </SettingSection>

      {display.template === 'split-custom' && (
        <SettingSection id="whiteboard-split-controls" title={t('اتجاه ونسبة التقسيم', 'Split direction and ratio')}>
          <div className="grid grid-cols-2 gap-2">
            <ChoiceButton id="whiteboard-split-axis-vertical" label={t('أعمدة رأسية', 'Vertical columns')}
              selected={display.splitAxis === 'vertical'} onClick={() => updateDisplay({ splitAxis: 'vertical' })} />
            <ChoiceButton id="whiteboard-split-axis-horizontal" label={t('أقسام أفقية', 'Horizontal sections')}
              selected={display.splitAxis === 'horizontal'} onClick={() => updateDisplay({ splitAxis: 'horizontal' })} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {WHITEBOARD_SPLIT_RATIOS.map((ratio) => (
              <ChoiceButton key={ratio} id={`whiteboard-split-ratio-${String(ratio).replace('.', '-')}`}
                label={ratio === 1 / 3 ? '1/3 + 2/3' : ratio === 2 / 3 ? '2/3 + 1/3' : `${Math.round(ratio * 100)}% / ${Math.round((1 - ratio) * 100)}%`}
                selected={display.splitRatio === ratio} onClick={() => updateDisplay({ splitRatio: ratio })} />
            ))}
          </div>
        </SettingSection>
      )}

      <Accordion type="single" collapsible className="rounded-xl border border-[hsl(var(--petrol)/.24)] bg-card/60 px-3 shadow-sm"
        data-testid="accordion-whiteboard-background-lines">
        <AccordionItem value="background-lines" data-setting-id="board-background" className="border-0">
          <AccordionTrigger data-testid="toggle-whiteboard-background-lines"
            className="min-h-12 gap-3 py-2 text-start no-underline hover:no-underline">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">{t('خلفية السبورة وخطوط القالب', 'Whiteboard background and template lines')}</span>
              <span data-testid="whiteboard-background-lines-summary" className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-normal leading-tight text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-3 shrink-0 rounded-full border border-border" style={{ backgroundColor }} />
                  {backgroundLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{lineSummary}</span>
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent className="pb-2">
            <div data-setting-id="board-background-controls" className="space-y-2.5 border-t border-border/70 pt-2.5">
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {t('تتغير خلفية السبورة فقط، ولا تتغير صفحات PDF أو ألوان الكتابة المحفوظة.', 'Changes the board background only; PDF pages and saved ink colors are unchanged.')}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { value: 'light', label: t('فاتح', 'Light'), color: '#ffffff' },
                  { value: 'dark', label: t('داكن', 'Dark'), color: '#0b111b' },
                  { value: 'custom', label: t('مخصص', 'Custom'), color: draft.boardCustomColor },
                ] as const).map((choice) => (
                  <button key={choice.value} type="button" data-testid={`board-background-${choice.value}`}
                    aria-pressed={draft.boardBackground === choice.value}
                    onClick={() => setDraft((current) => ({ ...current, boardBackground: choice.value }))}
                    className={`flex min-h-10 items-center justify-center gap-2 rounded-lg border px-2 text-xs ${draft.boardBackground === choice.value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.1)] font-semibold' : 'border-border bg-background/50'}`}>
                    <span className="size-5 rounded-full border border-border" style={{ backgroundColor: choice.color }} />{choice.label}
                  </button>
                ))}
              </div>
              {draft.boardBackground === 'custom' && (
                <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-border px-3 text-sm">
                  <span>{t('لون الخلفية المخصص', 'Custom background color')}</span>
                  <input type="color" value={draft.boardCustomColor}
                    onChange={(event) => setDraft((current) => ({ ...current, boardCustomColor: event.currentTarget.value }))}
                    className="size-9 cursor-pointer rounded-md border border-border bg-transparent p-1" />
                </label>
              )}
              {(display.template === 'ruled' || display.template === 'grid') && (
                <label className="space-y-1.5 text-sm">
                  <span className="flex items-center justify-between">
                    <span>{display.template === 'grid' ? t('حجم مربعات الشبكة', 'Grid square size') : t('المسافة بين السطور', 'Line spacing')}</span>
                    <output data-testid="setting-whiteboard-line-spacing-value">{draft.boardLineSpacing} px</output>
                  </span>
                  <input data-testid="setting-whiteboard-line-spacing" type="range" min={12} max={72} step={2} dir="ltr"
                    value={draft.boardLineSpacing} onChange={(event) => setDraft((current) => ({ ...current, boardLineSpacing: Number(event.currentTarget.value) }))}
                    className="w-full accent-[hsl(var(--petrol))]" />
                </label>
              )}
              {display.template !== 'blank' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-border px-3 text-sm">
                    <span>{t('لون خطوط القالب', 'Guide line color')}</span>
                    <input type="color" value={draft.boardLineColor}
                      onChange={(event) => setDraft((current) => ({ ...current, boardLineColor: event.currentTarget.value }))}
                      className="size-9 cursor-pointer rounded-md border border-border bg-transparent p-1" />
                  </label>
                  <label className="space-y-1 rounded-lg border border-border px-3 py-1.5 text-sm">
                    <span className="flex items-center justify-between">
                      <span>{t('شفافية خطوط القالب', 'Guide line opacity')}</span>
                      <output data-testid="setting-whiteboard-line-opacity-value">{draft.boardLineOpacity}%</output>
                    </span>
                    <input data-testid="setting-whiteboard-line-opacity" type="range" min={10} max={100} step={5} dir="ltr"
                      value={draft.boardLineOpacity} onChange={(event) => setDraft((current) => ({ ...current, boardLineOpacity: Number(event.currentTarget.value) }))}
                      className="w-full accent-[hsl(var(--petrol))]" />
                  </label>
                </div>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <SettingSection id="whiteboard-display-default" title={t('طريقة العرض الافتراضية', 'Default display mode')}>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['fit-width', t('ملاءمة العرض', 'Fit width')],
              ['fit-page', t('ملاءمة الصفحة', 'Fit page')],
              ['full-screen', t('ملء الشاشة', 'Fullscreen')],
              ['stretch', t('تمديد', 'Stretch')],
            ] as const).map(([value, label]) => (
              <ChoiceButton key={value} id={`whiteboard-display-default-${value}`} label={label}
                selected={display.displayMode === value} onClick={() => updateDisplay({ displayMode: value })} />
            ))}
          </div>
        </SettingSection>
        <SettingSection id="whiteboard-axis-default" title={t('اتجاه تمرير السبورة الافتراضي', 'Default whiteboard scroll direction')}>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['vertical', t('رأسي', 'Vertical')],
              ['horizontal', t('أفقي', 'Horizontal')],
            ] as const).map(([value, label]) => (
              <ChoiceButton key={value} id={`whiteboard-axis-default-${value}`} label={label}
                selected={display.scrollAxis === value} onClick={() => updateDisplay({ scrollAxis: value })} />
            ))}
          </div>
        </SettingSection>
      </div>

      <WhiteboardSettingsPreview
        orientationLabel={display.orientation === 'landscape' ? t('أفقي (عرضي)', 'Landscape') : t('رأسي (طولي)', 'Portrait')}
        paperLabel={t(...PAPER_LABELS[display.paperSize])}
        dimensions={physicalDimensionsLabel(display.paperSize, display.orientation, display.customDimensions)}
        templateLabel={t(selectedTemplate.ar, selectedTemplate.en)}
        backgroundLabel={backgroundLabel}
        lineSummary={lineSummary}
        width={previewSize.width} height={previewSize.height}
        templateKind={TEMPLATE_KINDS[display.template]} splitAxis={display.splitAxis} splitRatio={display.splitRatio}
        backgroundColor={backgroundColor} lineColor={draft.boardLineColor} lineOpacity={draft.boardLineOpacity} />

      <div className="sticky bottom-2 z-10 flex flex-col items-start justify-between gap-2 rounded-xl border border-[hsl(var(--gold)/.52)] bg-background/95 p-2.5 shadow-lg backdrop-blur-sm sm:flex-row sm:items-center">
        <div className="text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">{t('حفظ إعدادات السبورات الجديدة', 'Save settings for new boards')}</p>
          <p className="mt-1">{t('لن تتغير السبورات الموجودة حتى تطبق عليها إعداداتها صراحةً.', 'Existing boards will not change until you explicitly apply their settings.')}</p>
          {saved && <p role="status" className="mt-1 inline-flex items-center gap-1 text-[hsl(var(--petrol))]"><Check className="size-3.5" />{t('تم حفظ الافتراضيات الجديدة', 'New defaults saved')}</p>}
        </div>
        <button type="button" data-testid="button-apply-whiteboard-defaults" aria-label={t('حفظ إعدادات السبورة كافتراضي للسبورات الجديدة', 'Save whiteboard settings as defaults for new boards')}
          title={t('حفظ إعدادات السبورة كافتراضي للسبورات الجديدة', 'Save whiteboard settings as defaults for new boards')} onClick={saveSettings}
          disabled={!isDirty || Boolean(dimensionError)}
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[hsl(var(--petrol))] px-4 text-sm font-bold text-white shadow-md transition hover:brightness-105 disabled:cursor-not-allowed disabled:bg-[hsl(var(--petrol)/.28)] disabled:text-foreground disabled:opacity-100 disabled:shadow-none sm:w-auto">
          {saved ? <Check className="size-4 shrink-0" strokeWidth={2.5} /> : <Save className="size-4 shrink-0" strokeWidth={2.5} />}
          <span>{saved ? t('تم الحفظ', 'Saved') : t('حفظ كافتراضي للسبورات الجديدة', 'Save as default for new boards')}</span>
        </button>
      </div>
      <span className="sr-only" data-testid="whiteboard-current-point-size" dir="ltr">{resolvedDimensions.width.toFixed(1)} × {resolvedDimensions.height.toFixed(1)} pt</span>
    </div>
  );
}
