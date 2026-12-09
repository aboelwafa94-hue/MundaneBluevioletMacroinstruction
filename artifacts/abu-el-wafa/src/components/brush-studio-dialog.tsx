import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Plus, Sparkles, Trash2, WandSparkles, X } from 'lucide-react';
import { useSettings } from '@/lib/settings';
import { BRUSH_STUDIO_PRESETS, BRUSH_STUDIO_SECTIONS } from '@/lib/brush-studio';
import type { BrushStudioFamily, BrushStudioPreset, BrushStudioState, BrushStudioSection } from '@/lib/brush-studio';
import { cn } from '@/lib/utils';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

export interface BrushStudioPreviewInput {
  color: string;
  width: number;
  opacity: number;
}

export interface BrushStudioDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: BrushStudioState;
  familyFilter: BrushStudioFamily | 'all';
  onFamilyFilterChange: (family: BrushStudioFamily | 'all') => void;
  activePresetId: string | null;
  onActivePresetChange: (presetId: string) => void;
  previewColor: string;
  previewWidth: number;
  previewOpacity: number;
  renderPreview: (preset: BrushStudioPreset, input: BrushStudioPreviewInput) => ReactNode;
  onAddPreset: (preset: BrushStudioPreset) => void;
  onRemovePreset: (preset: BrushStudioPreset) => void;
  onHidePreset: (preset: BrushStudioPreset) => void;
  onUnhidePreset: (preset: BrushStudioPreset) => void;
  onMovePreset: (preset: BrushStudioPreset, direction: -1 | 1) => void;
  onTryPreset: (preset: BrushStudioPreset) => void;
}

const families: Array<{ id: BrushStudioFamily | 'all'; ar: string; en: string }> = [
  { id: 'all', ar: 'الكل', en: 'All' },
  { id: 'pen', ar: 'أقلام الحبر', en: 'Pens' },
  { id: 'pencil', ar: 'الرصاص', en: 'Pencils' },
  { id: 'marker', ar: 'ماركر', en: 'Markers' },
  { id: 'brush', ar: 'فرش', en: 'Brushes' },
  { id: 'arabic', ar: 'الخط العربي', en: 'Arabic' },
];

const familyBadge: Record<BrushStudioFamily, { ar: string; en: string }> = {
  pencil: { ar: 'رصاص', en: 'Pencil' },
  pen: { ar: 'حبر', en: 'Ink' },
  marker: { ar: 'ماركر', en: 'Marker' },
  brush: { ar: 'فرشاة', en: 'Brush' },
  arabic: { ar: 'خط عربي', en: 'Calligraphy' },
};

export function BrushStudioDialog({
  open, onOpenChange, state, familyFilter, onFamilyFilterChange, activePresetId,
  onActivePresetChange, previewColor, previewWidth, previewOpacity, renderPreview,
  onAddPreset, onRemovePreset, onHidePreset, onUnhidePreset, onMovePreset, onTryPreset,
}: BrushStudioDialogProps) {
  const { t, language } = useSettings();
  const dir = language === 'en' ? 'ltr' : 'rtl';
  const activePreset = BRUSH_STUDIO_PRESETS.find((preset) => preset.id === activePresetId);
  const installed = new Set(state.installedIds);
  const hidden = new Set(state.hiddenIds);
  const previewInput = { color: previewColor, width: previewWidth, opacity: previewOpacity };
  const installedPresets = state.installedIds
    .map((id) => BRUSH_STUDIO_PRESETS.find((preset) => preset.id === id))
    .filter((preset): preset is BrushStudioPreset => !!preset);
  const activeInstalledIndex = activePreset ? state.installedIds.indexOf(activePreset.id) : -1;
  const filteredPresets = BRUSH_STUDIO_PRESETS.filter((preset) => familyFilter === 'all' || preset.family === familyFilter);
  const sectionPresets = (section: BrushStudioSection) => filteredPresets.filter((preset) => preset.section === section);
  const activeIsInstalled = !!activePreset && installed.has(activePreset.id);
  const activeIsHidden = !!activePreset && hidden.has(activePreset.id);
  const activeHasExistingEquivalent = !!activePreset?.existingEquivalent;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir={dir}
        data-testid="dialog-brush-studio"
        className="brush-studio-dialog grid h-[min(90dvh,850px)] max-h-[90dvh] w-[calc(100vw-1rem)] max-w-6xl grid-rows-[auto_auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl border-border/80 bg-background p-0 shadow-2xl [&>button:last-child]:hidden"
      >
        <DialogHeader className="relative flex-row items-center justify-between gap-4 border-b border-border/70 px-5 py-4 text-start sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[hsl(var(--petrol)/.11)] text-[hsl(var(--petrol))]">
              <WandSparkles className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-lg font-semibold tracking-tight">
                {t('استوديو الأقلام', 'Brush Studio')}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs">
                {t('اختر أثرًا، جرّبه، ثم أضفه إلى شريطك.', 'Choose a mark, test it, then add it to your toolbar.')}
              </DialogDescription>
            </div>
          </div>
          <DialogClose asChild>
            <button type="button" aria-label={t('إغلاق الاستوديو', 'Close studio')} data-testid="button-close-brush-studio"
              className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="size-4" />
            </button>
          </DialogClose>
        </DialogHeader>

        <nav aria-label={t('تصفية عائلات الأقلام', 'Filter brush families')} data-testid="brush-family-filters"
          className="flex gap-2 overflow-x-auto border-b border-border/70 px-5 py-3 [scrollbar-width:thin] sm:px-7">
          {families.map((family) => {
            const selected = familyFilter === family.id;
            return (
              <button key={family.id} type="button" data-testid={`filter-brush-family-${family.id}`}
                aria-pressed={selected} onClick={() => onFamilyFilterChange(family.id)}
                className={cn(
                  'min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  selected
                    ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol))] text-[hsl(var(--primary-foreground))]'
                    : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}>
                {t(family.ar, family.en)}
              </button>
            );
          })}
        </nav>

        <div className="grid min-h-0 grid-cols-1 grid-rows-[minmax(180px,1fr)_minmax(250px,.9fr)] md:grid-cols-[minmax(0,1fr)_minmax(300px,.78fr)] md:grid-rows-1">
          <section aria-label={t('كتالوج الأقلام', 'Brush catalog')}
            className="min-h-0 overflow-y-auto px-5 py-5 sm:px-7">
            {filteredPresets.length === 0 ? (
              <div data-testid="status-empty-brush-catalog" role="status"
                className="grid min-h-52 place-items-center rounded-2xl border border-dashed border-border bg-card/60 p-6 text-center">
                <div>
                  <Sparkles className="mx-auto mb-3 size-6 text-muted-foreground" />
                  <p className="text-sm font-medium">{t('لا توجد أقلام في هذه العائلة.', 'No brushes in this family.')}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t('اختر عائلة أخرى للمتابعة.', 'Choose another family to continue.')}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-7">
                {BRUSH_STUDIO_SECTIONS.map((section) => {
                  const presets = sectionPresets(section.id);
                  if (!presets.length) return null;
                  return (
                    <section key={section.id} aria-labelledby={`brush-section-${section.id}`} data-testid={`brush-section-${section.id}`}>
                      <div className="mb-3 flex items-end justify-between gap-3">
                        <h2 id={`brush-section-${section.id}`} className="text-sm font-semibold tracking-tight">
                          {t(section.nameAr, section.nameEn)}
                        </h2>
                        <span className="font-mono text-[10px] text-muted-foreground">{String(presets.length).padStart(2, '0')}</span>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {presets.map((preset) => {
                          const selected = activePresetId === preset.id;
                          const isAdded = installed.has(preset.id);
                          return (
                            <button key={preset.id} type="button" data-testid={`select-brush-${preset.id}`}
                              aria-pressed={selected} onClick={() => onActivePresetChange(preset.id)}
                              className={cn(
                                'group flex min-h-[74px] min-w-0 items-center gap-3 rounded-xl border p-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                selected
                                  ? 'border-[hsl(var(--petrol)/.65)] bg-[hsl(var(--petrol)/.07)] shadow-[inset_0_0_0_1px_hsl(var(--petrol)/.18)]'
                                  : 'border-border/75 bg-card hover:border-[hsl(var(--petrol)/.35)] hover:bg-secondary/60',
                              )}>
                              <span aria-hidden="true" className={cn(
                                'grid size-10 shrink-0 place-items-center rounded-xl text-[hsl(var(--petrol))]',
                                selected ? 'bg-[hsl(var(--petrol)/.14)]' : 'bg-secondary/80',
                              )}>
                                <span className={cn('block h-[3px] w-6 rounded-full', preset.family === 'pencil' && 'h-[2px] opacity-70', preset.family === 'brush' && 'h-2 opacity-80', preset.family === 'marker' && 'h-1.5')} style={{ backgroundColor: previewColor }} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-1.5">
                                  <span className="truncate text-[13px] font-medium">{t(preset.nameAr, preset.nameEn)}</span>
                                  {isAdded && <span title={t('مضاف إلى شريطك', 'Added to your toolbar')} className="size-1.5 shrink-0 rounded-full bg-[hsl(var(--gold))]" />}
                                  {preset.existingEquivalent && <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[9px] text-muted-foreground">{t('موجود', 'Built-in')}</span>}
                                </span>
                                <span className="mt-1 block truncate text-[11px] text-muted-foreground">{t(preset.lookAr, preset.lookEn)}</span>
                              </span>
                              <span className="shrink-0 rounded-md bg-secondary px-1.5 py-1 text-[9px] text-muted-foreground">
                                {t(familyBadge[preset.family].ar, familyBadge[preset.family].en)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </section>

          <aside aria-label={t('تفاصيل القلم المحدد', 'Selected brush details')}
            className="min-h-0 overflow-y-auto border-t border-border/70 bg-card/45 p-4 sm:p-5 md:border-s md:border-t-0 md:p-6">
            {activePreset ? (
              <div className="flex h-full flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-[.16em] text-[hsl(var(--petrol))]">
                      {t('معاينة القلم', 'Brush preview')}
                    </p>
                    <h2 data-testid="text-selected-brush-name" className="text-xl font-semibold tracking-tight">
                      {t(activePreset.nameAr, activePreset.nameEn)}
                    </h2>
                    <p data-testid="text-selected-brush-description" className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
                      {t(activePreset.lookAr, activePreset.lookEn)}
                    </p>
                  </div>
                  <span className="rounded-full border border-border bg-background px-2.5 py-1 text-[10px] text-muted-foreground">
                    {t(familyBadge[activePreset.family].ar, familyBadge[activePreset.family].en)}
                  </span>
                </div>

                <div data-testid="brush-stroke-preview" role="img"
                  aria-label={t(`معاينة أثر ${activePreset.nameAr}`, `${activePreset.nameEn} stroke preview`)}
                  className="relative flex min-h-36 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-border/80 bg-background p-4">
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40"
                    style={{ backgroundImage: 'radial-gradient(hsl(var(--foreground) / .11) .7px, transparent .7px)', backgroundSize: '14px 14px' }} />
                  <div className="relative z-[1] w-full">
                    {renderPreview(activePreset, previewInput)}
                  </div>
                  <span className="absolute bottom-2 start-3 font-mono text-[9px] text-muted-foreground/70">
                    {previewWidth}px · {Math.round(previewOpacity * 100)}%
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground" data-testid="status-preview-inputs">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-full border border-foreground/15" style={{ backgroundColor: previewColor }} />
                    {t('لون المعاينة', 'Preview color')}
                  </span>
                  <span className="rounded-full border border-border bg-background px-2.5 py-1.5">
                    {t('العرض', 'Width')} <b className="font-mono font-medium text-foreground">{previewWidth}px</b>
                  </span>
                  <span className="rounded-full border border-border bg-background px-2.5 py-1.5">
                    {t('العتامة', 'Opacity')} <b className="font-mono font-medium text-foreground">{Math.round(previewOpacity * 100)}%</b>
                  </span>
                </div>

                <div className="mt-auto space-y-2 border-t border-border/70 pt-4">
                  <button type="button" data-testid={`button-try-brush-${activePreset.id}`}
                    onClick={() => onTryPreset(activePreset)}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[hsl(var(--petrol))] px-4 text-sm font-semibold text-[hsl(var(--primary-foreground))] transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                    <Sparkles className="size-4" />
                    {activeHasExistingEquivalent ? t('استخدم الموجود بالفعل', 'Use existing type') : t('جرّب على الصفحة', 'Try on page')}
                  </button>
                  {activeIsInstalled ? (
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-2">
                      <button type="button" data-testid={`button-remove-brush-${activePreset.id}`}
                        onClick={() => onRemovePreset(activePreset)}
                        className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-destructive/30 bg-background px-3 text-xs font-medium text-destructive transition-colors hover:bg-destructive/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <Trash2 className="size-3.5" />{t('إزالة', 'Remove')}
                      </button>
                      <button type="button" data-testid={`button-${activeIsHidden ? 'unhide' : 'hide'}-brush-${activePreset.id}`}
                        onClick={() => activeIsHidden ? onUnhidePreset(activePreset) : onHidePreset(activePreset)}
                        aria-label={activeIsHidden ? t('إظهار القلم', 'Unhide brush') : t('إخفاء القلم', 'Hide brush')}
                        title={activeIsHidden ? t('إظهار', 'Unhide') : t('إخفاء', 'Hide')}
                        className="grid size-10 place-items-center rounded-xl border border-border bg-background text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {activeIsHidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                      </button>
                      <button type="button" data-testid={`button-move-brush-up-${activePreset.id}`}
                        onClick={() => onMovePreset(activePreset, -1)} disabled={activeInstalledIndex <= 0}
                        aria-label={t('تحريك إلى الأعلى', 'Move up')}
                        className="grid size-10 place-items-center rounded-xl border border-border bg-background text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <ArrowUp className="size-4" />
                      </button>
                      <button type="button" data-testid={`button-move-brush-down-${activePreset.id}`}
                        onClick={() => onMovePreset(activePreset, 1)} disabled={activeInstalledIndex < 0 || activeInstalledIndex >= state.installedIds.length - 1}
                        aria-label={t('تحريك إلى الأسفل', 'Move down')}
                        className="grid size-10 place-items-center rounded-xl border border-border bg-background text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <ArrowDown className="size-4" />
                      </button>
                    </div>
                  ) : activeHasExistingEquivalent ? (
                    <div data-testid={`status-existing-brush-${activePreset.id}`} className="rounded-xl border border-border bg-secondary/50 px-3 py-2 text-center text-[11px] text-muted-foreground">
                      {t('هذا النوع موجود بالفعل في شريط الأدوات الأساسي؛ لن نضيف نسخة مكررة.', 'This type already exists in the core toolbar, so no duplicate will be added.')}
                    </div>
                  ) : (
                    <button type="button" data-testid={`button-add-brush-${activePreset.id}`}
                      onClick={() => onAddPreset(activePreset)}
                      className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[hsl(var(--petrol)/.35)] bg-background px-4 text-xs font-semibold text-[hsl(var(--petrol))] transition-colors hover:bg-[hsl(var(--petrol)/.07)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Plus className="size-4" />
                      {t('أضف إلى شريطي', 'Add to my toolbar')}
                    </button>
                  )}
                  <p role="status" data-testid="status-brush-installation" className="flex min-h-4 items-center justify-center gap-1.5 text-center text-[10px] text-muted-foreground">
                    {activeIsInstalled ? (
                      <><Check className="size-3 text-[hsl(var(--petrol))]" />{activeIsHidden
                        ? t('مثبّت ومخفي من الشريط', 'Installed, hidden from toolbar')
                        : t('مضاف إلى شريطك الشخصي', 'Added to your personal toolbar')}</>
                    ) : t('غير مضاف — لن يتغير شريطك حتى تختار الإضافة.', 'Not added — your toolbar stays unchanged until you add it.')}
                  </p>
                </div>
              </div>
            ) : (
              <div data-testid="status-no-brush-selected" role="status" className="grid h-full min-h-56 place-items-center text-center">
                <div className="max-w-xs">
                  <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-secondary text-muted-foreground">
                    <Sparkles className="size-5" />
                  </div>
                  <h2 className="text-sm font-semibold">{t('اختر قلمًا لمعاينته', 'Select a brush to preview')}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {t('سترى وصفه وأثره الفعلي هنا قبل إضافته أو تجربته.', 'Its description and rendered stroke appear here before you add or try it.')}
                  </p>
                </div>
              </div>
            )}
          </aside>

          {installedPresets.length > 0 && (
            <div className="sr-only" data-testid="status-installed-count" aria-live="polite">
              {t(`${installedPresets.length} أقلام مثبتة`, `${installedPresets.length} installed brushes`)}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
