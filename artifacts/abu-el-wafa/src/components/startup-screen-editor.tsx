import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, Check, Eye, EyeOff, ImagePlus, RotateCcw, Save, Undo2, Redo2,
} from 'lucide-react';
import {
  applyStartupSplashPreset,
  clampStartupLayerPosition,
  hasStartupSplashChanges,
  normalizeStartupSplashDesign,
  startupTextContrastIssues,
  type StartupBackgroundKind,
  type StartupElementId,
  type StartupFontFamily,
  type StartupLayoutPreset,
  type StartupPattern,
  type StartupPortraitShape,
  type StartupSplashDesign,
  type StartupTextAlignment,
  type StartupTextDirection,
  type StartupTextId,
} from '@/lib/startup-splash-design';
import type { WallpaperFit } from '@/lib/theme-appearance';
import { StartupSplashStage } from './startup-splash-stage';
import './startup-screen-editor.css';

export interface StartupScreenEditorProps {
  design: StartupSplashDesign;
  defaultDesign: StartupSplashDesign;
  backgroundUrl?: string | null;
  portraitUrl?: string | null;
  hasPendingImageChanges?: boolean;
  saving: boolean;
  language?: 'ar' | 'en';
  onSave(design: StartupSplashDesign): void;
  onReset(): void;
  onUploadBackground(file: File): void;
  onClearBackground(): void;
  onUploadPortrait(file: File): void;
  onRestorePortrait(): void;
}

type EditorHistory = { past: StartupSplashDesign[]; future: StartupSplashDesign[] };
type CopyPair = { ar: string; en: string };

const TEXT_IDS: StartupTextId[] = ['status', 'arabicName', 'productName', 'subtitle', 'description', 'custom'];
const ELEMENT_IDS: StartupElementId[] = ['portrait', ...TEXT_IDS];
const names: Record<StartupElementId, CopyPair> = {
  portrait: { ar: 'الصورة الشخصية', en: 'Portrait' },
  status: { ar: 'الحالة', en: 'Status line' },
  arabicName: { ar: 'الاسم', en: 'Name' },
  productName: { ar: 'اسم الاستوديو', en: 'Studio name' },
  subtitle: { ar: 'العنوان الفرعي', en: 'Subtitle' },
  description: { ar: 'الوصف', en: 'Description' },
  custom: { ar: 'نص إضافي', en: 'Custom text' },
};

function copy(language: 'ar' | 'en', ar: string, en: string) {
  return language === 'ar' ? ar : en;
}

function fitLabel(value: WallpaperFit, language: 'ar' | 'en') {
  const options: Record<WallpaperFit, CopyPair> = {
    cover: { ar: 'ملء مع قص', en: 'Cover' },
    contain: { ar: 'إظهار كاملة', en: 'Contain' },
    fill: { ar: 'تمديد', en: 'Fill' },
    original: { ar: 'الحجم الأصلي', en: 'Original' },
  };
  return options[value][language];
}

function RangeControl({
  label, value, min, max, step = 1, suffix = '', onChange, testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange(value: number): void;
  testId: string;
}) {
  return (
    <label className="aew-startup-editor__range" data-testid={`control-${testId}`}>
      <span className="aew-startup-editor__range-label">{label}<output>{value}{suffix}</output></span>
      <input data-testid={`input-${testId}`} type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))} />
    </label>
  );
}

function ColorControl({ label, value, onChange, testId }: {
  label: string;
  value: string;
  onChange(value: string): void;
  testId: string;
}) {
  return (
    <label className="aew-startup-editor__color">
      <span>{label}</span>
      <input data-testid={`input-${testId}`} aria-label={label} type="color" value={value}
        onChange={(event) => onChange(event.currentTarget.value)} />
    </label>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="aew-startup-editor__field"><span>{label}</span>{children}</label>;
}

function SelectControl<T extends string | number>({
  label, value, options, onChange, testId,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange(value: T): void;
  testId: string;
}) {
  return (
    <Field label={label}>
      <select data-testid={testId} value={value} onChange={(event) => onChange(event.currentTarget.value as T)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Field>
  );
}

function UploadButton({
  label, accept, onChange, testId, disabled = false, icon = false,
}: {
  label: string;
  accept: string;
  onChange(file: File): void;
  testId: string;
  disabled?: boolean;
  icon?: boolean;
}) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) onChange(file);
  };
  return (
    <label className="aew-startup-editor__upload" data-testid={`label-${testId}`}>
      {icon && <ImagePlus aria-hidden="true" size={16} />}
      <span>{label}</span>
      <input data-testid={testId} type="file" accept={accept} disabled={disabled} onChange={handleChange} />
    </label>
  );
}

export function StartupScreenEditor({
  design: currentDesign,
  defaultDesign,
  backgroundUrl,
  portraitUrl,
  hasPendingImageChanges = false,
  saving,
  language = 'ar',
  onSave,
  onReset,
  onUploadBackground,
  onClearBackground,
  onUploadPortrait,
  onRestorePortrait,
}: StartupScreenEditorProps) {
  const [draft, setDraft] = useState(() => normalizeStartupSplashDesign(currentDesign));
  const [history, setHistory] = useState<EditorHistory>({ past: [], future: [] });
  const [selected, setSelected] = useState<StartupElementId>('arabicName');
  const [previewLanguage, setPreviewLanguage] = useState<'ar' | 'en'>(language);
  const dragStart = useRef<StartupSplashDesign | null>(null);
  const inputId = language === 'ar' ? 'ar' : 'en';
  const currentJson = useMemo(() => JSON.stringify(currentDesign), [currentDesign]);
  const dirty = hasStartupSplashChanges(draft, currentDesign, hasPendingImageChanges);

  useEffect(() => {
    const normalized = normalizeStartupSplashDesign(currentDesign);
    setDraft(normalized);
    setHistory({ past: [], future: [] });
  }, [currentJson]);

  const commit = (next: StartupSplashDesign) => {
    const normalized = normalizeStartupSplashDesign(next);
    setHistory((current) => ({ past: [...current.past.slice(-39), draft], future: [] }));
    setDraft(normalized);
  };
  const patch = (updater: (current: StartupSplashDesign) => StartupSplashDesign) => commit(updater(draft));
  const undo = () => {
    setHistory((current) => {
      if (!current.past.length) return current;
      const previous = current.past[current.past.length - 1];
      setDraft(previous);
      return { past: current.past.slice(0, -1), future: [draft, ...current.future] };
    });
  };
  const redo = () => {
    setHistory((current) => {
      if (!current.future.length) return current;
      const next = current.future[0];
      setDraft(next);
      return { past: [...current.past, draft], future: current.future.slice(1) };
    });
  };
  const setBackground = (values: Partial<StartupSplashDesign['background']>) => {
    patch((current) => ({ ...current, preset: 'custom', background: { ...current.background, ...values } }));
  };
  const patchPortrait = (values: Partial<StartupSplashDesign['portrait']>) => {
    patch((current) => ({ ...current, preset: 'custom', portrait: { ...current.portrait, ...values } }));
  };
  const patchText = (id: StartupTextId, values: Partial<StartupSplashDesign['texts'][StartupTextId]>) => {
    patch((current) => ({ ...current, preset: 'custom', texts: { ...current.texts, [id]: { ...current.texts[id], ...values } } }));
  };
  const moveElement = (id: StartupElementId, x: number, y: number) => {
    const element = id === 'portrait' ? draft.portrait : draft.texts[id];
    const positioned = clampStartupLayerPosition(element, x, y);
    if (id === 'portrait') {
      setDraft((current) => ({ ...current, preset: 'custom', portrait: { ...current.portrait, x: positioned.x, y: positioned.y } }));
    } else {
      setDraft((current) => ({ ...current, preset: 'custom', texts: { ...current.texts, [id]: { ...current.texts[id], x: positioned.x, y: positioned.y } } }));
    }
  };
  const beginMove = () => { dragStart.current = draft; };
  const endMove = () => {
    const startingDesign = dragStart.current;
    dragStart.current = null;
    if (!startingDesign || JSON.stringify(startingDesign) === JSON.stringify(draft)) return;
    setHistory((current) => ({ past: [...current.past.slice(-39), startingDesign], future: [] }));
  };
  const applyPreset = (preset: Exclude<StartupLayoutPreset, 'custom'>) => {
    commit(applyStartupSplashPreset(draft, preset));
  };
  const moveLayer = (id: StartupElementId, direction: -1 | 1) => {
    const order = [...draft.layerOrder];
    const index = order.indexOf(id);
    const target = Math.max(0, Math.min(order.length - 1, index + direction));
    if (index === target) return;
    [order[index], order[target]] = [order[target], order[index]];
    patch((current) => ({ ...current, preset: 'custom', layerOrder: order }));
  };
  const toggleVisibility = (id: StartupElementId) => {
    if (id === 'portrait') patchPortrait({ visible: !draft.portrait.visible });
    else patchText(id, { visible: !draft.texts[id].visible });
  };
  const resetDraft = () => {
    onReset();
    const reset = normalizeStartupSplashDesign(defaultDesign);
    setDraft(reset);
    setHistory({ past: [], future: [] });
  };
  const selectedText = selected === 'portrait' ? null : draft.texts[selected];
  const selectedPortrait = selected === 'portrait' ? draft.portrait : null;
  const textContrastNeedsReview = selectedText ? startupTextContrastIssues(draft).includes(selected as StartupTextId) : false;
  const textChange = (key: 'textAr' | 'textEn', value: string) => {
    if (selected !== 'portrait') {
      patchText(selected, { [key]: value, ...(value.trim() ? { visible: true } : {}) });
    }
  };
  const isVisible = (id: StartupElementId) => id === 'portrait' ? draft.portrait.visible : draft.texts[id].visible;
  const fileDisabled = saving;

  return (
    <section className="aew-startup-editor" dir={inputId === 'ar' ? 'rtl' : 'ltr'}>
      <header className="aew-startup-editor__header">
        <div>
          <p className="aew-startup-editor__eyebrow">{copy(language, 'هوية الاستوديو', 'STUDIO IDENTITY')}</p>
          <h2>{copy(language, 'شاشة البداية', 'Startup screen')}</h2>
          <p className="aew-startup-editor__intro">{copy(language, 'رتّب المشهد كما تحب؛ ستبقى معاينتك محلية على هذا الجهاز.', 'Arrange the opening scene. Your preview stays on this device.')}</p>
        </div>
        <div className="aew-startup-editor__header-actions">
          <button type="button" data-testid="button-startup-undo" disabled={!history.past.length} onClick={undo}
            aria-label={copy(language, 'تراجع', 'Undo')} title={copy(language, 'تراجع', 'Undo')}><Undo2 size={17} /></button>
          <button type="button" data-testid="button-startup-redo" disabled={!history.future.length} onClick={redo}
            aria-label={copy(language, 'إعادة', 'Redo')} title={copy(language, 'إعادة', 'Redo')}><Redo2 size={17} /></button>
          <button type="button" data-testid="button-startup-reset" onClick={resetDraft} disabled={saving}>
            <RotateCcw size={15} />{copy(language, 'إعادة الضبط', 'Reset')}
          </button>
          <button type="button" data-testid="button-startup-save" className="is-save" onClick={() => onSave(draft)} disabled={saving || !dirty}>
            {saving ? <span className="aew-startup-editor__saving-mark" /> : <Save size={15} />}
            {saving ? copy(language, 'جارٍ الحفظ…', 'Saving…') : copy(language, 'حفظ التغييرات', 'Save changes')}
          </button>
        </div>
      </header>

      <div className="aew-startup-editor__workspace">
        <main className="aew-startup-editor__preview-column">
          <div className="aew-startup-editor__preview-topline">
            <span>{copy(language, 'معاينة مباشرة', 'Live preview')}</span>
            <div className="aew-startup-editor__language-switch" role="group" aria-label={copy(language, 'لغة المعاينة', 'Preview language')}>
              {(['ar', 'en'] as const).map((value) => (
                <button type="button" key={value} data-testid={`button-preview-language-${value}`}
                  aria-pressed={previewLanguage === value} onClick={() => setPreviewLanguage(value)}>
                  {value === 'ar' ? 'عربي' : 'EN'}
                </button>
              ))}
            </div>
          </div>
          <StartupSplashStage
            design={draft}
            backgroundUrl={backgroundUrl}
            portraitUrl={portraitUrl}
            language={previewLanguage}
            mode="preview"
            interactive
            selectedElement={selected}
            onSelectElement={setSelected}
            onPositionStart={beginMove}
            onPositionChange={moveElement}
            onPositionEnd={endMove}
          />
          <p className="aew-startup-editor__hint">{copy(language, 'اسحب أي عنصر داخل المعاينة لضبط موضعه.', 'Drag an element in the preview to reposition it.')}</p>

          <section className="aew-startup-editor__preset-block" aria-labelledby="startup-presets-title">
            <div className="aew-startup-editor__section-heading">
              <div><span>01</span><h3 id="startup-presets-title">{copy(language, 'تخطيطات جاهزة', 'Starting layouts')}</h3></div>
              <p>{copy(language, 'يمكنك تعديل كل عنصر بعد الاختيار.', 'Every element remains editable.')}</p>
            </div>
            <div className="aew-startup-editor__presets">
              {([
                ['studio', 'استوديو', 'Studio'],
                ['portrait-left', 'الصورة يسارًا', 'Portrait left'],
                ['centered', 'توسيط', 'Centered'],
              ] as const).map(([preset, ar, en]) => (
                <button type="button" key={preset} data-testid={`button-startup-preset-${preset}`}
                  aria-pressed={draft.preset === preset} onClick={() => applyPreset(preset)}>
                  <span className={`aew-startup-editor__preset-art aew-startup-editor__preset-art--${preset}`} aria-hidden="true"><i /><b /><em /></span>
                  <span>{copy(language, ar, en)}</span>
                  {draft.preset === preset && <Check size={14} />}
                </button>
              ))}
            </div>
          </section>

          <section className="aew-startup-editor__layers" aria-labelledby="startup-layers-title">
            <div className="aew-startup-editor__section-heading">
              <div><span>02</span><h3 id="startup-layers-title">{copy(language, 'عناصر المشهد', 'Scene layers')}</h3></div>
              <p>{copy(language, 'الأعلى يظهر أمام العناصر الأخرى.', 'Higher items appear in front.')}</p>
            </div>
            <div className="aew-startup-editor__layer-list">
              {[...draft.layerOrder].reverse().map((id) => (
                <div className={`aew-startup-editor__layer${selected === id ? ' is-active' : ''}`} key={id}>
                  <button type="button" data-testid={`button-select-layer-${id}`} className="aew-startup-editor__layer-select"
                    aria-pressed={selected === id} onClick={() => setSelected(id)}>
                    <span className={`aew-startup-editor__layer-mark aew-startup-editor__layer-mark--${id}`} />
                    <span>{copy(language, names[id].ar, names[id].en)}</span>
                  </button>
                  <button type="button" data-testid={`button-toggle-layer-${id}`} className="aew-startup-editor__icon-button"
                    aria-label={isVisible(id) ? copy(language, 'إخفاء العنصر', 'Hide layer') : copy(language, 'إظهار العنصر', 'Show layer')}
                    aria-pressed={isVisible(id)} onClick={() => toggleVisibility(id)}>
                    {isVisible(id) ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                  <button type="button" data-testid={`button-layer-up-${id}`} className="aew-startup-editor__icon-button"
                    aria-label={copy(language, 'رفع الطبقة', 'Move layer up')} onClick={() => moveLayer(id, 1)}
                    disabled={draft.layerOrder.indexOf(id) === draft.layerOrder.length - 1}><ArrowUp size={15} /></button>
                  <button type="button" data-testid={`button-layer-down-${id}`} className="aew-startup-editor__icon-button"
                    aria-label={copy(language, 'خفض الطبقة', 'Move layer down')} onClick={() => moveLayer(id, -1)}
                    disabled={draft.layerOrder.indexOf(id) === 0}><ArrowDown size={15} /></button>
                </div>
              ))}
            </div>
          </section>
        </main>

        <aside className="aew-startup-editor__controls">
          <div className="aew-startup-editor__controls-heading">
            <div><span className="aew-startup-editor__section-index">03</span><h3>{copy(language, 'تفاصيل التصميم', 'Design details')}</h3></div>
            <span className="aew-startup-editor__local-badge"><i />{copy(language, 'محلي', 'Local')}</span>
          </div>

          <section className="aew-startup-editor__control-section">
            <h4>{copy(language, 'الخلفية', 'Background')}</h4>
            <SelectControl<StartupBackgroundKind> label={copy(language, 'نوع الخلفية', 'Background type')}
              testId="select-startup-background-kind" value={draft.background.kind}
              options={[
                { value: 'solid', label: copy(language, 'لون ثابت', 'Solid color') },
                { value: 'linear', label: copy(language, 'تدرج خطي', 'Linear gradient') },
                { value: 'radial', label: copy(language, 'تدرج دائري', 'Radial gradient') },
                { value: 'image', label: copy(language, 'صورة', 'Image') },
              ]} onChange={(kind) => setBackground({ kind })} />
            <div className="aew-startup-editor__color-row">
              <ColorControl label={copy(language, 'اللون الأساسي', 'Base color')} value={draft.background.color}
                testId="startup-background-color" onChange={(color) => setBackground({ color })} />
              {draft.background.kind === 'linear' || draft.background.kind === 'radial' ? (
                <ColorControl label={copy(language, 'اللون الثاني', 'Second color')} value={draft.background.endColor}
                  testId="startup-background-end-color" onChange={(endColor) => setBackground({ endColor })} />
              ) : null}
            </div>
            {draft.background.kind === 'linear' && <RangeControl testId="startup-background-angle"
              label={copy(language, 'زاوية التدرج', 'Gradient angle')} value={draft.background.angle} min={0} max={360} suffix="°"
              onChange={(angle) => setBackground({ angle })} />}
            {draft.background.kind === 'image' && (
              <div className="aew-startup-editor__upload-row">
                <UploadButton testId="input-startup-background" accept="image/*,.png,.jpg,.jpeg,.webp"
                  label={copy(language, backgroundUrl ? 'تغيير صورة الخلفية' : 'اختيار صورة للخلفية', backgroundUrl ? 'Replace background image' : 'Choose background image')}
                  onChange={onUploadBackground} disabled={fileDisabled} icon />
                {backgroundUrl && <button type="button" data-testid="button-clear-startup-background" className="aew-startup-editor__quiet-button"
                  onClick={onClearBackground} disabled={saving}>{copy(language, 'إزالة', 'Remove')}</button>}
              </div>
            )}
            {draft.background.kind === 'image' && <>
              <SelectControl<WallpaperFit> label={copy(language, 'ملاءمة الصورة', 'Image fit')} testId="select-startup-background-fit"
                value={draft.background.imageFit} options={(['cover', 'contain', 'fill', 'original'] as WallpaperFit[]).map((value) => ({ value, label: fitLabel(value, language) }))}
                onChange={(imageFit) => setBackground({ imageFit })} />
              <div className="aew-startup-editor__control-grid">
                <RangeControl testId="startup-background-x" label={copy(language, 'الموضع الأفقي', 'Horizontal position')} value={draft.background.imageX} min={0} max={100} suffix="%" onChange={(imageX) => setBackground({ imageX })} />
                <RangeControl testId="startup-background-y" label={copy(language, 'الموضع الرأسي', 'Vertical position')} value={draft.background.imageY} min={0} max={100} suffix="%" onChange={(imageY) => setBackground({ imageY })} />
                <RangeControl testId="startup-background-brightness" label={copy(language, 'السطوع', 'Brightness')} value={draft.background.imageBrightness} min={40} max={160} suffix="%" onChange={(imageBrightness) => setBackground({ imageBrightness })} />
                <RangeControl testId="startup-background-opacity" label={copy(language, 'الشفافية', 'Opacity')} value={draft.background.imageOpacity} min={0} max={100} suffix="%" onChange={(imageOpacity) => setBackground({ imageOpacity })} />
                <RangeControl testId="startup-background-blur" label={copy(language, 'الضبابية', 'Blur')} value={draft.background.imageBlur} min={0} max={24} suffix="px" onChange={(imageBlur) => setBackground({ imageBlur })} />
              </div>
            </>}
            <div className="aew-startup-editor__color-row">
              <ColorControl label={copy(language, 'لون الطبقة', 'Overlay color')} value={draft.background.overlayColor} testId="startup-background-overlay-color"
                onChange={(overlayColor) => setBackground({ overlayColor })} />
              <RangeControl testId="startup-background-overlay-opacity" label={copy(language, 'شفافية الطبقة', 'Overlay opacity')}
                value={draft.background.overlayOpacity} min={0} max={90} suffix="%" onChange={(overlayOpacity) => setBackground({ overlayOpacity })} />
            </div>
            <SelectControl<StartupPattern> label={copy(language, 'النقش', 'Pattern')} testId="select-startup-pattern" value={draft.background.pattern}
              options={[
                { value: 'none', label: copy(language, 'بدون', 'None') },
                { value: 'grid', label: copy(language, 'شبكة', 'Grid') },
                { value: 'dots', label: copy(language, 'نقاط', 'Dots') },
                { value: 'lines', label: copy(language, 'خطوط', 'Lines') },
              ]} onChange={(pattern) => setBackground({ pattern })} />
          </section>

          {selectedPortrait && (
            <section className="aew-startup-editor__control-section">
              <h4>{copy(language, 'الصورة الرئيسية لشاشة البداية', 'Main startup image')}</h4>
              <p className="text-[11px] text-muted-foreground">
                {copy(language, 'تظهر هذه الصورة عند فتح التطبيق، ويمكنك استبدالها وضبط موضعها لاحقًا.', 'This image appears when the app opens. You can replace and reposition it later.')}
              </p>
              <div className="aew-startup-editor__upload-row">
                <UploadButton testId="input-startup-portrait" accept="image/*,.png,.jpg,.jpeg,.webp"
                  label={copy(language, portraitUrl ? 'تغيير الصورة الرئيسية' : 'اختيار الصورة الرئيسية', portraitUrl ? 'Replace main image' : 'Choose main image')}
                  onChange={onUploadPortrait} disabled={fileDisabled} icon />
                <button type="button" data-testid="button-restore-startup-portrait" className="aew-startup-editor__quiet-button"
                  onClick={onRestorePortrait} disabled={saving}>{copy(language, 'استعادة الأصلية', 'Restore original')}</button>
              </div>
              <SelectControl<WallpaperFit> label={copy(language, 'ملاءمة الصورة', 'Image fit')} testId="select-startup-portrait-fit"
                value={selectedPortrait.fit} options={(['cover', 'contain', 'fill', 'original'] as WallpaperFit[]).map((value) => ({ value, label: fitLabel(value, language) }))}
                onChange={(fit) => patchPortrait({ fit })} />
              <SelectControl<StartupPortraitShape> label={copy(language, 'شكل الإطار', 'Frame shape')} testId="select-startup-portrait-shape"
                value={selectedPortrait.shape} options={[
                  { value: 'rectangle', label: copy(language, 'مستطيل', 'Rectangle') },
                  { value: 'rounded', label: copy(language, 'زوايا ناعمة', 'Rounded') },
                  { value: 'circle', label: copy(language, 'دائرة', 'Circle') },
                ]} onChange={(shape) => patchPortrait({ shape })} />
              <div className="aew-startup-editor__control-grid">
                <RangeControl testId="startup-portrait-width" label={copy(language, 'العرض', 'Width')} value={selectedPortrait.width} min={10} max={100} suffix="%" onChange={(width) => patchPortrait({ width })} />
                {selectedPortrait.shape !== 'circle'
                  ? <RangeControl testId="startup-portrait-height" label={copy(language, 'الارتفاع', 'Height')} value={selectedPortrait.height} min={12} max={100} suffix="%" onChange={(height) => patchPortrait({ height })} />
                  : <p className="aew-startup-editor__shape-note">{copy(language, 'يحافظ الإطار الدائري على نسبة مربعة.', 'The circular frame keeps a square aspect ratio.')}</p>}
                <RangeControl testId="startup-portrait-crop-x" label={copy(language, 'قص أفقي', 'Crop horizontal')} value={selectedPortrait.cropX} min={0} max={100} suffix="%" onChange={(cropX) => patchPortrait({ cropX })} />
                <RangeControl testId="startup-portrait-crop-y" label={copy(language, 'قص رأسي', 'Crop vertical')} value={selectedPortrait.cropY} min={0} max={100} suffix="%" onChange={(cropY) => patchPortrait({ cropY })} />
                <RangeControl testId="startup-portrait-zoom" label={copy(language, 'التكبير', 'Zoom')} value={selectedPortrait.zoom} min={50} max={250} step={5} suffix="%" onChange={(zoom) => patchPortrait({ zoom })} />
                <RangeControl testId="startup-portrait-opacity" label={copy(language, 'الشفافية', 'Opacity')} value={selectedPortrait.opacity} min={0} max={100} suffix="%" onChange={(opacity) => patchPortrait({ opacity })} />
                <RangeControl testId="startup-portrait-rotation" label={copy(language, 'الدوران', 'Rotation')} value={selectedPortrait.rotation} min={-180} max={180} suffix="°" onChange={(rotation) => patchPortrait({ rotation })} />
                <RangeControl testId="startup-portrait-brightness" label={copy(language, 'السطوع', 'Brightness')} value={selectedPortrait.brightness} min={40} max={160} suffix="%" onChange={(brightness) => patchPortrait({ brightness })} />
                <RangeControl testId="startup-portrait-blur" label={copy(language, 'الضبابية', 'Blur')} value={selectedPortrait.blur} min={0} max={24} suffix="px" onChange={(blur) => patchPortrait({ blur })} />
                <RangeControl testId="startup-portrait-border-width" label={copy(language, 'سماكة الإطار', 'Border width')} value={selectedPortrait.borderWidth} min={0} max={24} suffix="px" onChange={(borderWidth) => patchPortrait({ borderWidth })} />
                <RangeControl testId="startup-portrait-shadow" label={copy(language, 'الظل', 'Shadow')} value={selectedPortrait.shadow} min={0} max={48} suffix="px" onChange={(shadow) => patchPortrait({ shadow })} />
              </div>
              <div className="aew-startup-editor__color-row">
                <ColorControl label={copy(language, 'لون الإطار', 'Border color')} value={selectedPortrait.borderColor} testId="startup-portrait-border-color" onChange={(borderColor) => patchPortrait({ borderColor })} />
                <ColorControl label={copy(language, 'لون الطبقة', 'Overlay color')} value={selectedPortrait.overlayColor} testId="startup-portrait-overlay-color" onChange={(overlayColor) => patchPortrait({ overlayColor })} />
              </div>
              <RangeControl testId="startup-portrait-overlay-opacity" label={copy(language, 'شفافية الطبقة', 'Overlay opacity')}
                value={selectedPortrait.overlayOpacity} min={0} max={85} suffix="%" onChange={(overlayOpacity) => patchPortrait({ overlayOpacity })} />
            </section>
          )}

          {selectedText && selected !== 'portrait' && (
            <section className="aew-startup-editor__control-section">
              <h4>{copy(language, names[selected].ar, names[selected].en)}</h4>
              <Field label={copy(language, 'النص بالعربية', 'Arabic text')}>
                <textarea data-testid={`input-startup-text-ar-${selected}`} value={selectedText.textAr} maxLength={240} rows={2}
                  onChange={(event) => textChange('textAr', event.currentTarget.value)} dir="rtl" />
              </Field>
              <Field label={copy(language, 'النص بالإنجليزية', 'English text')}>
                <textarea data-testid={`input-startup-text-en-${selected}`} value={selectedText.textEn} maxLength={240} rows={2}
                  onChange={(event) => textChange('textEn', event.currentTarget.value)} dir="auto" />
              </Field>
              <div className="aew-startup-editor__control-grid">
                <RangeControl testId={`startup-text-font-size-${selected}`} label={copy(language, 'حجم الخط', 'Font size')} value={selectedText.fontSize} min={10} max={96} suffix="px" onChange={(fontSize) => patchText(selected, { fontSize })} />
                <RangeControl testId={`startup-text-width-${selected}`} label={copy(language, 'عرض النص', 'Text width')} value={selectedText.width} min={8} max={100} suffix="%" onChange={(width) => patchText(selected, { width })} />
                <RangeControl testId={`startup-text-letter-spacing-${selected}`} label={copy(language, 'تباعد الحروف', 'Letter spacing')} value={selectedText.letterSpacing} min={-2} max={12} step={0.25} suffix="px" onChange={(letterSpacing) => patchText(selected, { letterSpacing })} />
                <RangeControl testId={`startup-text-line-height-${selected}`} label={copy(language, 'ارتفاع السطر', 'Line height')} value={selectedText.lineHeight} min={1} max={2.5} step={0.05} onChange={(lineHeight) => patchText(selected, { lineHeight })} />
              </div>
              <div className="aew-startup-editor__color-row">
                <ColorControl label={copy(language, 'لون النص', 'Text color')} value={selectedText.color} testId={`startup-text-color-${selected}`} onChange={(color) => patchText(selected, { color })} />
                <SelectControl<StartupFontFamily> label={copy(language, 'الخط', 'Typeface')} testId={`select-startup-text-font-${selected}`}
                  value={selectedText.fontFamily} options={[
                    { value: 'sans', label: copy(language, 'حديث', 'Sans') },
                    { value: 'serif', label: copy(language, 'نسخي', 'Serif') },
                    { value: 'mono', label: copy(language, 'أحادي', 'Mono') },
                  ]} onChange={(fontFamily) => patchText(selected, { fontFamily })} />
              </div>
              <p data-testid={`status-startup-text-contrast-${selected}`} aria-live="polite"
                className={`aew-startup-editor__contrast${textContrastNeedsReview ? ' is-low' : ''}`}>
                {textContrastNeedsReview
                  ? copy(language, 'التباين قد يكون ضعيفًا؛ غيّر اللون أو افحص النص فوق الخلفية.', 'Contrast may be low; adjust the color or check the text against the background.')
                  : draft.background.kind === 'image'
                    ? copy(language, 'راجع وضوح النص فوق الصورة في المعاينة.', 'Check text readability over the image in the preview.')
                    : copy(language, 'تباين النص مناسب مع ألوان الخلفية الحالية.', 'Text contrast meets the suggested threshold for these background colors.')}
              </p>
              <div className="aew-startup-editor__control-grid">
                <SelectControl<400 | 500 | 600 | 700> label={copy(language, 'السماكة', 'Weight')} testId={`select-startup-text-weight-${selected}`}
                  value={selectedText.fontWeight} options={[400, 500, 600, 700].map((value) => ({ value: value as 400 | 500 | 600 | 700, label: String(value) }))}
                  onChange={(fontWeight) => patchText(selected, { fontWeight })} />
                <SelectControl<StartupTextAlignment> label={copy(language, 'المحاذاة', 'Alignment')} testId={`select-startup-text-align-${selected}`}
                  value={selectedText.alignment} options={[
                    { value: 'right', label: copy(language, 'يمين', 'Right') },
                    { value: 'center', label: copy(language, 'وسط', 'Center') },
                    { value: 'left', label: copy(language, 'يسار', 'Left') },
                  ]} onChange={(alignment) => patchText(selected, { alignment })} />
                <SelectControl<StartupTextDirection> label={copy(language, 'اتجاه الكتابة', 'Text direction')} testId={`select-startup-text-direction-${selected}`}
                  value={selectedText.direction} options={[
                    { value: 'auto', label: copy(language, 'تلقائي', 'Auto') },
                    { value: 'rtl', label: 'RTL' },
                    { value: 'ltr', label: 'LTR' },
                  ]} onChange={(direction) => patchText(selected, { direction })} />
              </div>
            </section>
          )}

          <footer className="aew-startup-editor__footer">
            <span>{dirty ? copy(language, 'تغييرات غير محفوظة', 'Unsaved changes') : copy(language, 'كل التغييرات محفوظة', 'All changes saved')}</span>
            <button type="button" data-testid="button-startup-save-bottom" onClick={() => onSave(draft)} disabled={saving || !dirty}>
              <Save size={15} />{copy(language, 'حفظ التصميم', 'Save design')}
            </button>
          </footer>
        </aside>
      </div>
    </section>
  );
}

export default StartupScreenEditor;
