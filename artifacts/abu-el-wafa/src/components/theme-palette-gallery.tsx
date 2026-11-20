import { useMemo, useState } from 'react';
import { Check, Eye, Heart, Palette, Plus, Search, X } from 'lucide-react';

export type ThemePaletteCategory = 'modern' | 'special' | 'calculator';
export type ThemePaletteMode = 'light' | 'dark';

export interface ThemePalette {
  id: string;
  nameAr: string;
  nameEn: string;
  nameIsCropped?: boolean;
  category: ThemePaletteCategory;
  colors: readonly string[];
  mode: ThemePaletteMode;
  isCustom?: boolean;
}

export type ThemePaletteGalleryFilter =
  | 'all'
  | 'light'
  | 'dark'
  | 'special'
  | 'calculator'
  | 'favorites'
  | 'custom';

export interface ThemePaletteGalleryProps {
  palettes: readonly ThemePalette[];
  selectedId: string;
  previewId: string | null;
  favoriteIds: readonly string[];
  onPreview: (id: string | null) => void;
  onApply: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onSaveCustom: (nameAr: string, nameEn: string, colors: readonly string[]) => void;
  t: (ar: string, en: string) => string;
}

const INITIAL_COLORS = ['#0e2730', '#23606a', '#d2a95c', '#e8dfc9', '#8fae9d', '#f8f6ef'];
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function normalizeColor(value: string, fallback: string) {
  const trimmed = value.trim();
  return HEX_COLOR.test(trimmed) ? trimmed : fallback;
}

function PaletteSwatches({ colors, label }: { colors: readonly string[]; label: string }) {
  return (
    <div dir="ltr" className="flex h-12 overflow-hidden rounded-lg border border-border/70" role="img" aria-label={label}>
      {colors.slice(0, 6).map((color, index) => (
        <span
          key={`${index}-${color}`}
          className="min-w-0 flex-1 border-e border-black/5 last:border-e-0"
          style={{ backgroundColor: color }}
          title={color}
        />
      ))}
    </div>
  );
}

export function ThemePaletteGallery({
  palettes,
  selectedId,
  previewId,
  favoriteIds,
  onPreview,
  onApply,
  onToggleFavorite,
  onSaveCustom,
  t,
}: ThemePaletteGalleryProps) {
  const [filter, setFilter] = useState<ThemePaletteGalleryFilter>('all');
  const [query, setQuery] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [colors, setColors] = useState<string[]>([...INITIAL_COLORS]);
  const [editorError, setEditorError] = useState('');

  const filters: { id: ThemePaletteGalleryFilter; ar: string; en: string }[] = [
    { id: 'all', ar: 'سمات حديثة', en: 'Modern Themes' },
    { id: 'light', ar: 'سمات فاتحة', en: 'Light Themes' },
    { id: 'dark', ar: 'سمات داكنة', en: 'Dark Themes' },
    { id: 'special', ar: 'سمات خاصة', en: 'Special Themes' },
    { id: 'calculator', ar: 'مستوحاة من الحاسبة', en: 'Calculator Inspired Themes' },
    { id: 'favorites', ar: 'المفضلة', en: 'Favorites' },
    { id: 'custom', ar: 'مخصصة', en: 'Custom' },
  ];

  const visiblePalettes = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return palettes.filter((palette) => {
      const matchesFilter =
        filter === 'all' ? palette.category === 'modern' :
          filter === 'light' ? palette.mode === 'light' :
            filter === 'dark' ? palette.mode === 'dark' :
              filter === 'special' ? palette.category === 'special' :
                filter === 'calculator' ? palette.category === 'calculator' :
                  filter === 'favorites' ? favoriteIds.includes(palette.id) :
                    Boolean(palette.isCustom);
      const matchesQuery = !needle || `${palette.nameAr} ${palette.nameEn}`.toLocaleLowerCase().includes(needle);
      return matchesFilter && matchesQuery;
    });
  }, [palettes, filter, favoriteIds, query]);

  const activePreview = palettes.find((palette) => palette.id === previewId);
  const updateColor = (index: number, value: string) => {
    setColors((current) => current.map((color, i) => i === index ? value : color));
    setEditorError('');
  };

  const saveCustom = () => {
    const cleanedAr = nameAr.trim();
    const cleanedEn = nameEn.trim();
    if (!cleanedAr || !cleanedEn || colors.some((color) => !HEX_COLOR.test(color))) {
      setEditorError(t('أدخل الاسمين وتأكد من صحة الألوان الستة.', 'Add both names and enter six valid hex colors.'));
      return;
    }
    onSaveCustom(cleanedAr, cleanedEn, colors.map((color) => color.toLowerCase()));
    setNameAr('');
    setNameEn('');
    setColors([...INITIAL_COLORS]);
    setEditorError('');
    setEditorOpen(false);
    setFilter('custom');
  };

  const controlClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--background))]';

  return (
    <section data-testid="theme-palette-gallery" className="space-y-4 text-foreground">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[hsl(var(--gold))]">
            <Palette aria-hidden="true" className="size-4" />
            <span className="text-[11px] font-semibold tracking-wide">{t('مكتبة الألوان', 'Palette library')}</span>
          </div>
          <h3 className="font-display text-lg leading-tight">{t('اختر نبرة مساحة العمل', 'Set the tone of your workspace')}</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t('عاين السمة أولًا، ثم طبّقها عندما تكون جاهزًا.', 'Preview a palette first, then apply it when you are ready.')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditorOpen((open) => !open)}
          aria-expanded={editorOpen}
          className={`${controlClass} inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-[hsl(var(--petrol)/.35)] bg-[hsl(var(--petrol)/.08)] px-3 text-xs font-semibold text-foreground transition-colors hover:bg-[hsl(var(--petrol)/.14)]`}
        >
          {editorOpen ? <X aria-hidden="true" className="size-4" /> : <Plus aria-hidden="true" className="size-4" />}
          {editorOpen ? t('إغلاق المحرر', 'Close editor') : t('إنشاء سمة', 'Create palette')}
        </button>
      </header>

      {activePreview && (
        <div className="flex flex-col gap-3 rounded-xl border border-[hsl(var(--gold)/.35)] bg-[hsl(var(--gold)/.08)] p-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[hsl(var(--gold))]">{t('معاينة نشطة', 'Previewing')}</p>
            <p className="mt-0.5 truncate text-sm font-semibold" dir="auto">
              {activePreview.nameAr === activePreview.nameEn
                ? activePreview.nameEn
                : t(activePreview.nameAr, activePreview.nameEn)}
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => onApply(activePreview.id)} className={`${controlClass} min-h-9 rounded-lg bg-[hsl(var(--petrol))] px-3 text-xs font-semibold text-[hsl(var(--primary-foreground))] hover:opacity-90`}>
              {t('تطبيق السمة', 'Apply palette')}
            </button>
            <button type="button" onClick={() => onPreview(null)} className={`${controlClass} min-h-9 rounded-lg border border-border bg-background/70 px-3 text-xs font-medium hover:bg-secondary`}>
              {t('إنهاء المعاينة', 'End preview')}
            </button>
          </div>
        </div>
      )}

      {editorOpen && (
        <section aria-labelledby="palette-editor-title" className="rounded-xl border border-[hsl(var(--petrol)/.28)] bg-card p-3.5 shadow-sm sm:p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h4 id="palette-editor-title" className="text-sm font-semibold">{t('سمة جديدة', 'New palette')}</h4>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{t('اختر اسمًا وستة ألوان بالترتيب الذي تريده.', 'Name it and set its six colors in sequence.')}</p>
            </div>
            <PaletteSwatches colors={colors.map((color, i) => normalizeColor(color, INITIAL_COLORS[i]))} label={t('معاينة الألوان الستة', 'Six-color preview')} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="block text-muted-foreground">{t('الاسم بالعربية', 'Arabic name')}</span>
              <input value={nameAr} onChange={(event) => setNameAr(event.currentTarget.value)} dir="rtl" maxLength={48} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-[hsl(var(--ring))] focus:ring-2 focus:ring-[hsl(var(--ring)/.16)]" />
            </label>
            <label className="space-y-1 text-xs">
              <span className="block text-muted-foreground">{t('الاسم بالإنجليزية', 'English name')}</span>
              <input value={nameEn} onChange={(event) => setNameEn(event.currentTarget.value)} dir="auto" maxLength={48} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-[hsl(var(--ring))] focus:ring-2 focus:ring-[hsl(var(--ring)/.16)]" />
            </label>
          </div>
          <fieldset className="mt-3">
            <legend className="mb-2 text-xs font-medium">{t('ألوان السمة', 'Palette colors')}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {colors.map((color, index) => {
                const valid = HEX_COLOR.test(color);
                return (
                  <label key={index} className="flex min-w-0 items-center gap-2 rounded-lg border border-border/80 bg-background/55 p-2">
                    <input
                      type="color"
                      value={normalizeColor(color, INITIAL_COLORS[index])}
                      onChange={(event) => updateColor(index, event.currentTarget.value)}
                      aria-label={t(`اللون ${index + 1}`, `Color ${index + 1}`)}
                      className="size-8 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0"
                    />
                    <input
                      type="text"
                      value={color}
                      onChange={(event) => updateColor(index, event.currentTarget.value)}
                      aria-label={t(`رمز اللون ${index + 1}`, `Color ${index + 1} hex value`)}
                      aria-invalid={!valid}
                      maxLength={7}
                      spellCheck={false}
                      className="min-w-0 w-full bg-transparent font-mono text-[11px] text-foreground outline-none"
                    />
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p role="alert" className="min-h-4 text-[11px] text-destructive">{editorError}</p>
            <button type="button" onClick={saveCustom} className={`${controlClass} min-h-9 rounded-lg bg-[hsl(var(--petrol))] px-4 text-xs font-semibold text-[hsl(var(--primary-foreground))] hover:opacity-90`}>
              {t('حفظ السمة', 'Save palette')}
            </button>
          </div>
        </section>
      )}

      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[hsl(var(--petrol))]" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            aria-label={t('ابحث عن سمة', 'Search palettes')}
            placeholder={t('ابحث بالاسم العربي أو الإنجليزي', 'Search Arabic or English names')}
            className="h-10 w-full rounded-lg border border-input bg-background pe-10 ps-3 text-sm outline-none placeholder:text-muted-foreground/75 focus:border-[hsl(var(--ring))] focus:ring-2 focus:ring-[hsl(var(--ring)/.16)]"
          />
        </div>
        <div role="tablist" aria-label={t('تصفية السمات', 'Filter palettes')} className="flex gap-1.5 overflow-x-auto pb-1">
          {filters.map((item) => {
            const current = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={current}
                onClick={() => setFilter(item.id)}
                className={`${controlClass} min-h-9 shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${current ? 'border-[hsl(var(--petrol)/.38)] bg-[hsl(var(--petrol)/.12)] text-foreground' : 'border-border/80 bg-card/50 text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
              >
                {t(item.ar, item.en)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] text-muted-foreground" aria-live="polite">
          {t(`${visiblePalettes.length} سمات`, `${visiblePalettes.length} palettes`)}
        </p>
        {previewId && !activePreview && (
          <button type="button" onClick={() => onPreview(null)} className={`${controlClass} text-[11px] text-muted-foreground underline underline-offset-4 hover:text-foreground`}>
            {t('مسح المعاينة', 'Clear preview')}
          </button>
        )}
      </div>

      {visiblePalettes.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visiblePalettes.map((palette) => {
            const selected = palette.id === selectedId;
            const previewing = palette.id === previewId;
            const favorite = favoriteIds.includes(palette.id);
            return (
              <article
                key={palette.id}
                data-testid={`theme-palette-${palette.id}`}
                aria-current={selected ? 'true' : undefined}
                className={`group min-w-0 rounded-xl border bg-card p-3 text-card-foreground transition-colors ${previewing ? 'border-[hsl(var(--gold)/.65)] ring-1 ring-[hsl(var(--gold)/.2)]' : selected ? 'border-[hsl(var(--petrol)/.55)]' : 'border-border/80 hover:border-[hsl(var(--petrol)/.42)]'}`}
              >
                <div className="mb-2.5 flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h4 dir="auto" className="truncate text-sm font-semibold leading-5">
                      {palette.nameAr === palette.nameEn ? palette.nameEn : t(palette.nameAr, palette.nameEn)}
                    </h4>
                    {palette.nameIsCropped && (
                      <p className="text-[10px] text-muted-foreground">{t('الاسم مقتطع في الصورة', 'Name cropped in source image')}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {selected && <span className="inline-flex h-6 items-center gap-1 rounded-full bg-[hsl(var(--petrol)/.12)] px-2 text-[10px] font-semibold text-foreground"><Check aria-hidden="true" className="size-3" />{t('الحالية', 'Active')}</span>}
                    {previewing && <span className="inline-flex h-6 items-center gap-1 rounded-full bg-[hsl(var(--gold)/.16)] px-2 text-[10px] font-semibold text-foreground"><Eye aria-hidden="true" className="size-3" />{t('معاينة', 'Preview')}</span>}
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(palette.id)}
                      aria-pressed={favorite}
                      aria-label={favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة إلى المفضلة', 'Add to favorites')}
                      title={favorite ? t('إزالة من المفضلة', 'Remove from favorites') : t('إضافة إلى المفضلة', 'Add to favorites')}
                      className={`${controlClass} grid size-8 shrink-0 place-items-center rounded-lg hover:bg-secondary ${favorite ? 'text-[hsl(var(--gold))]' : 'text-muted-foreground'}`}
                    >
                      <Heart aria-hidden="true" className={`size-4 ${favorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>
                <PaletteSwatches colors={palette.colors} label={t(`ألوان ${palette.nameAr}`, `Colors for ${palette.nameEn}`)} />
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="truncate text-[10px] text-muted-foreground">{t(palette.mode === 'light' ? 'فاتح' : 'داكن', palette.mode === 'light' ? 'Light' : 'Dark')}</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreview(previewing ? null : palette.id)}
                      aria-pressed={previewing}
                      className={`${controlClass} min-h-8 rounded-md border border-border px-2.5 text-[11px] font-medium hover:bg-secondary`}
                    >
                      {previewing ? t('إلغاء المعاينة', 'Cancel preview') : t('معاينة', 'Preview')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onApply(palette.id)}
                      disabled={selected}
                      className={`${controlClass} min-h-8 rounded-md px-2.5 text-[11px] font-semibold ${selected ? 'cursor-default bg-secondary text-muted-foreground' : 'bg-[hsl(var(--petrol))] text-[hsl(var(--primary-foreground))] hover:opacity-90'}`}
                    >
                      {selected ? t('مطبقة', 'Applied') : t('تطبيق', 'Apply')}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card/45 px-4 py-8 text-center">
          <span className="mx-auto mb-2 grid size-9 place-items-center rounded-xl bg-[hsl(var(--petrol)/.1)] text-[hsl(var(--petrol))]">
            <Palette aria-hidden="true" className="size-4" />
          </span>
          <p className="text-sm font-medium">{t('لا توجد سمات هنا بعد', 'No palettes here yet')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('جرّب فئة أخرى أو غيّر عبارة البحث.', 'Try another category or adjust your search.')}</p>
        </div>
      )}
    </section>
  );
}

export default ThemePaletteGallery;
