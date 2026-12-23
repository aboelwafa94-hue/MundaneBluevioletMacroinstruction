import { useMemo } from 'react';
import {
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronUp,
  Crosshair,
  FileText,
  ImagePlus,
  Keyboard,
  MoveVertical,
  PanelRight,
  PenLine,
  Plus,
  Presentation,
  RotateCcw,
  ScanText,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  DEFAULT_READER_DRAWER_SETTINGS,
  moveReaderDrawerItem,
  READER_DRAWER_CATALOG,
  READER_DRAWER_SECTION_META,
  setReaderDrawerItemVisible,
  type ReaderDrawerSectionId,
  type ReaderDrawerSettings,
} from '@/lib/reader-drawer-settings';

export type MainToolbarItem =
  | 'library'
  | 'scientific-library'
  | 'page-nav'
  | 'zoom-controls'
  | 'whiteboard'
  | 'calculator'
  | 'chatgpt'
  | 'translator'
  | 'ocr-selection'
  | 'presenter'
  | 'files'
  | 'fullscreen'
  | 'quick-controls'
  | 'scroll-settings'
  | 'pen-settings'
  | 'shortcuts'
  | 'toolbar-settings'
  | 'inspiration'
  | 'insert-image';

type MainToolbarGroup = 'navigation' | 'view' | 'teaching' | 'workspace' | 'settings';

type MainToolbarCatalogEntry = {
  id: MainToolbarItem;
  labelAr: string;
  labelEn: string;
  group: MainToolbarGroup;
  groupLabelAr: string;
  groupLabelEn: string;
  descriptionAr: string;
  descriptionEn: string;
  icon: LucideIcon;
};

export const DEFAULT_MAIN_TOOLBAR_ITEMS: MainToolbarItem[] = [
  'library',
  'page-nav',
  'zoom-controls',
  'whiteboard',
  'calculator',
  'translator',
  'ocr-selection',
  'insert-image',
  'inspiration',
  'presenter',
  'files',
  'quick-controls',
  'scroll-settings',
  'pen-settings',
  'shortcuts',
  'toolbar-settings',
];

export const MAIN_TOOLBAR_CATALOG: MainToolbarCatalogEntry[] = [
  {
    id: 'library',
    labelAr: 'العودة إلى المكتبة',
    labelEn: 'Back to library',
    group: 'navigation',
    groupLabelAr: 'التنقل',
    groupLabelEn: 'Navigation',
    descriptionAr: 'الرجوع إلى قائمة المستندات.',
    descriptionEn: 'Return to your document library.',
    icon: BookOpen,
  },
  {
    id: 'page-nav',
    labelAr: 'التنقل بين الصفحات',
    labelEn: 'Page navigation',
    group: 'navigation',
    groupLabelAr: 'التنقل',
    groupLabelEn: 'Navigation',
    descriptionAr: 'انتقل إلى الصفحة السابقة أو التالية.',
    descriptionEn: 'Move between pages in the document.',
    icon: FileText,
  },
  {
    id: 'zoom-controls',
    labelAr: 'أدوات التكبير',
    labelEn: 'Zoom controls',
    group: 'view',
    groupLabelAr: 'العرض',
    groupLabelEn: 'View',
    descriptionAr: 'تحكّم في التكبير وملاءمة الصفحة.',
    descriptionEn: 'Adjust zoom and fit the page to view.',
    icon: ZoomIn,
  },
  {
    id: 'whiteboard',
    labelAr: 'السبورة البيضاء',
    labelEn: 'Whiteboard',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'بدّل بين المستند ومساحة السبورة.',
    descriptionEn: 'Switch between the document and whiteboard.',
    icon: Presentation,
  },
  {
    id: 'calculator',
    labelAr: 'الآلة الحاسبة',
    labelEn: 'Calculator',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'افتح الآلة الحاسبة أثناء الشرح.',
    descriptionEn: 'Open the calculator while teaching.',
    icon: Calculator,
  },
  {
    id: 'chatgpt',
    labelAr: 'مساعدو الذكاء الاصطناعي',
    labelEn: 'AI assistants',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'افتح المساعد الأساسي أو اختر موقعًا آخر من القائمة.',
    descriptionEn: 'Open the default assistant or choose another website from the list.',
    icon: Sparkles,
  },
  {
    id: 'translator',
    labelAr: 'القاموس المحلي',
    labelEn: 'Local dictionary',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'افتح البحث المحلي في FreeDict ومفرداتك المحفوظة.',
    descriptionEn: 'Open local FreeDict search and your saved vocabulary.',
    icon: BookOpen,
  },
  {
    id: 'ocr-selection',
    labelAr: 'قراءة منطقة بـ OCR',
    labelEn: 'Read area with OCR',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'ابدأ تحديد منطقة من صفحة PDF واقرأها بصريًا بـ OCR.',
    descriptionEn: 'Start selecting an area of the PDF page for visual OCR.',
    icon: ScanText,
  },
  {
    id: 'presenter',
    labelAr: 'مؤشر العرض',
    labelEn: 'Presenter pointer',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'أبرز موضعًا على الصفحة للطلاب.',
    descriptionEn: 'Point out a location on the page.',
    icon: Crosshair,
  },
  {
    id: 'inspiration',
    labelAr: 'لحظة إلهام',
    labelEn: 'Inspiration moment',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'اعرض مقولة أو صورة تحفيزية للطلاب.',
    descriptionEn: 'Present a motivational quote or image to students.',
    icon: Sparkles,
  },
  {
    id: 'insert-image',
    labelAr: 'إدراج صورة',
    labelEn: 'Insert image',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'اختر صورة لإضافتها إلى الصفحة أو السبورة الحالية.',
    descriptionEn: 'Choose an image to add to the current page or whiteboard.',
    icon: ImagePlus,
  },
  {
    id: 'scientific-library',
    labelAr: 'المكتبة العلمية',
    labelEn: 'Scientific library',
    group: 'teaching',
    groupLabelAr: 'أدوات الشرح',
    groupLabelEn: 'Teaching tools',
    descriptionAr: 'افتح الرسوم والمراجع العلمية أثناء الشرح.',
    descriptionEn: 'Open scientific diagrams and references while teaching.',
    icon: BookOpen,
  },
  {
    id: 'files',
    labelAr: 'ملفات المكتبة',
    labelEn: 'Library files',
    group: 'workspace',
    groupLabelAr: 'مساحة العمل',
    groupLabelEn: 'Workspace',
    descriptionAr: 'إظهار لوحة ملفات المكتبة.',
    descriptionEn: 'Show or hide the library file panel.',
    icon: PanelRight,
  },
  {
    id: 'quick-controls',
    labelAr: 'التحكم السريع',
    labelEn: 'Quick controls',
    group: 'workspace',
    groupLabelAr: 'مساحة العمل',
    groupLabelEn: 'Workspace',
    descriptionAr: 'افتح إعدادات التحكم السريع لمساحة العمل.',
    descriptionEn: 'Open quick controls for workspace settings.',
    icon: SlidersHorizontal,
  },
  {
    id: 'scroll-settings',
    labelAr: 'إعدادات التمرير',
    labelEn: 'Scroll settings',
    group: 'settings',
    groupLabelAr: 'الإعدادات',
    groupLabelEn: 'Settings',
    descriptionAr: 'اضبط سرعة التمرير في المستند.',
    descriptionEn: 'Adjust document scrolling speed.',
    icon: MoveVertical,
  },
  {
    id: 'pen-settings',
    labelAr: 'إعدادات القلم',
    labelEn: 'Pen settings',
    group: 'settings',
    groupLabelAr: 'الإعدادات',
    groupLabelEn: 'Settings',
    descriptionAr: 'افتح إعدادات القلم واختبار اللمس.',
    descriptionEn: 'Open pen settings and the touch test.',
    icon: PenLine,
  },
  {
    id: 'shortcuts',
    labelAr: 'الاختصارات والريموت',
    labelEn: 'Shortcuts & remote',
    group: 'settings',
    groupLabelAr: 'الإعدادات',
    groupLabelEn: 'Settings',
    descriptionAr: 'راجع اختصارات لوحة المفاتيح والريموت.',
    descriptionEn: 'Review keyboard and remote shortcuts.',
    icon: Keyboard,
  },
  {
    id: 'toolbar-settings',
    labelAr: 'إعدادات شريط التعليق العائم',
    labelEn: 'Floating annotation toolbar settings',
    group: 'settings',
    groupLabelAr: 'الإعدادات',
    groupLabelEn: 'Settings',
    descriptionAr: 'افتح إعدادات شكل وترتيب أدوات التعليق العائمة.',
    descriptionEn: 'Open the floating annotation toolbar settings.',
    icon: Settings2,
  },
];

export type MainToolbarCustomizerProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  items: MainToolbarItem[];
  onItemsChange(items: MainToolbarItem[]): void;
  floatingInputControlVisible: boolean;
  onFloatingInputControlVisibleChange(visible: boolean): void;
  readerDrawerSettings: ReaderDrawerSettings;
  onReaderDrawerSettingsChange(settings: ReaderDrawerSettings): void;
  t(ar: string, en: string): string;
};

const catalogById = new Map(MAIN_TOOLBAR_CATALOG.map((entry) => [entry.id, entry]));
const groupOrder: MainToolbarGroup[] = ['navigation', 'view', 'teaching', 'workspace', 'settings'];

function normalizeItems(items: MainToolbarItem[]): MainToolbarItem[] {
  const seen = new Set<MainToolbarItem>();
  return items.filter((item) => {
    if (!catalogById.has(item) || seen.has(item)) return false;
    seen.add(item);
    return true;
  });
}

export function MainToolbarCustomizer({
  open,
  onOpenChange,
  items,
  onItemsChange,
  floatingInputControlVisible,
  onFloatingInputControlVisibleChange,
  readerDrawerSettings,
  onReaderDrawerSettingsChange,
  t,
}: MainToolbarCustomizerProps) {
  const isArabic = t('تخصيص شريط التحكم', 'Customize toolbar') === 'تخصيص شريط التحكم';
  const currentItems = useMemo(() => normalizeItems(items), [items]);
  const availableItems = MAIN_TOOLBAR_CATALOG.filter((entry) => !currentItems.includes(entry.id));

  const updateItems = (next: MainToolbarItem[]) => {
    onItemsChange(normalizeItems(next));
  };

  const moveItem = (item: MainToolbarItem, direction: -1 | 1) => {
    const index = currentItems.indexOf(item);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= currentItems.length) return;
    const next = [...currentItems];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    updateItems(next);
  };
  const updateDrawerVisibility = (
    section: ReaderDrawerSectionId,
    item: (typeof READER_DRAWER_CATALOG)[ReaderDrawerSectionId][number]['id'],
    visible: boolean,
  ) => onReaderDrawerSettingsChange(
    setReaderDrawerItemVisible(readerDrawerSettings, section, item, visible),
  );
  const renderDrawerSection = (section: ReaderDrawerSectionId) => {
    const meta = READER_DRAWER_SECTION_META[section];
    const catalog = READER_DRAWER_CATALOG[section];
    const order = readerDrawerSettings[section].order;
    const hidden = new Set(readerDrawerSettings[section].hidden);
    return (
      <section key={section} aria-labelledby={`drawer-settings-${section}`} data-testid={`drawer-settings-section-${section}`} className="rounded-xl border border-border/80 bg-background/45 p-3">
        <div className="mb-3">
          <h4 id={`drawer-settings-${section}`} className="text-sm font-semibold">{t(meta.labelAr, meta.labelEn)}</h4>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{t(meta.descriptionAr, meta.descriptionEn)}</p>
        </div>
        <ol className="space-y-2">
          {order.map((id, index) => {
            const entry = catalog.find((item) => item.id === id);
            if (!entry) return null;
            const visible = !hidden.has(id);
            return (
              <li key={id} data-testid={`row-drawer-${section}-${id}`} className="flex items-center gap-2 rounded-lg border border-border/70 bg-card/70 px-2.5 py-2">
                <span className="min-w-0 flex-1 text-sm">{t(entry.labelAr, entry.labelEn)}</span>
                <div className="flex shrink-0 items-center gap-1">
                  <Button type="button" size="icon" variant="ghost" data-testid={`button-move-drawer-${section}-${id}-up`}
                    aria-label={t(`نقل ${entry.labelAr} لأعلى`, `Move ${entry.labelEn} up`)} disabled={index === 0}
                    onClick={() => onReaderDrawerSettingsChange(moveReaderDrawerItem(readerDrawerSettings, section, id, -1))}
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground">
                    <ChevronUp className="size-4" aria-hidden="true" />
                  </Button>
                  <Button type="button" size="icon" variant="ghost" data-testid={`button-move-drawer-${section}-${id}-down`}
                    aria-label={t(`نقل ${entry.labelAr} لأسفل`, `Move ${entry.labelEn} down`)} disabled={index === order.length - 1}
                    onClick={() => onReaderDrawerSettingsChange(moveReaderDrawerItem(readerDrawerSettings, section, id, 1))}
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground">
                    <ChevronDown className="size-4" aria-hidden="true" />
                  </Button>
                  <Switch data-testid={`switch-drawer-${section}-${id}`} checked={visible}
                    onCheckedChange={(checked) => updateDrawerVisibility(section, id, checked)}
                    aria-label={visible ? t(`إخفاء ${entry.labelAr}`, `Hide ${entry.labelEn}`) : t(`إظهار ${entry.labelAr}`, `Show ${entry.labelEn}`)} />
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    );
  };

  const renderEntry = (item: MainToolbarItem, position: number, inCurrent: boolean) => {
    const entry = catalogById.get(item);
    if (!entry) return null;
    const Icon = entry.icon;
    const label = t(entry.labelAr, entry.labelEn);

    return (
      <li
        key={item}
        data-testid={`${inCurrent ? 'row-toolbar-current' : 'row-toolbar-available'}-${item}`}
        className="flex items-center gap-3 rounded-xl border border-border/80 bg-background/55 px-3 py-3 transition-colors hover:bg-secondary/45"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[hsl(var(--petrol)/0.35)] bg-[hsl(var(--petrol)/0.12)] text-[hsl(var(--petrol))]">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-medium text-foreground">{label}</span>
            <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
              {t(entry.groupLabelAr, entry.groupLabelEn)}
            </span>
          </div>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
            {t(entry.descriptionAr, entry.descriptionEn)}
          </p>
        </div>
        {inCurrent ? (
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              data-testid={`button-move-toolbar-${item}-up`}
              aria-label={t(`نقل ${entry.labelAr} إلى الأعلى`, `Move ${entry.labelEn} up`)}
              title={t('نقل إلى الأعلى', 'Move up')}
              disabled={position === 0}
              onClick={() => moveItem(item, -1)}
              className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
            >
              <ChevronUp className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              data-testid={`button-move-toolbar-${item}-down`}
              aria-label={t(`نقل ${entry.labelAr} إلى الأسفل`, `Move ${entry.labelEn} down`)}
              title={t('نقل إلى الأسفل', 'Move down')}
              disabled={position === currentItems.length - 1}
              onClick={() => moveItem(item, 1)}
              className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              data-testid={`button-remove-toolbar-${item}`}
              aria-label={t(`إزالة ${entry.labelAr}`, `Remove ${entry.labelEn}`)}
              title={t('إزالة من الشريط', 'Remove from toolbar')}
              onClick={() => updateItems(currentItems.filter((current) => current !== item))}
              className="size-8 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid={`button-add-toolbar-${item}`}
            aria-label={t(`إضافة ${entry.labelAr}`, `Add ${entry.labelEn}`)}
            onClick={() => updateItems([...currentItems, item])}
            className="h-8 shrink-0 gap-1.5 rounded-lg border-[hsl(var(--petrol)/0.35)] px-2.5 text-xs text-foreground hover:bg-[hsl(var(--petrol)/0.12)]"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>{t('إضافة', 'Add')}</span>
          </Button>
        )}
      </li>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir={isArabic ? 'rtl' : 'ltr'}
        data-testid="dialog-main-toolbar-customizer"
        className="flex max-h-[min(88dvh,900px)] w-[calc(100%-1.25rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl border-border bg-card p-0 text-card-foreground shadow-2xl [&>button]:hidden"
      >
        <DialogHeader className="relative shrink-0 border-b border-border/80 bg-[linear-gradient(115deg,hsl(var(--sidebar)),hsl(var(--petrol)/.10))] px-5 py-5 text-start sm:px-7">
          <div className="flex items-start gap-3 pe-10">
            <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-[hsl(var(--gold)/0.3)] bg-[hsl(var(--gold)/0.1)] text-[hsl(var(--gold))]">
              <SlidersHorizontal className="size-5" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle data-testid="text-main-toolbar-title" className="font-display text-xl font-semibold tracking-normal sm:text-2xl">
                {t('تخصيص شريط المستند', 'Customize document toolbar')}
              </DialogTitle>
              <DialogDescription data-testid="text-main-toolbar-description" className="mt-1.5 max-w-xl text-start text-sm leading-6 text-muted-foreground">
                {t(
                  'اختر الأدوات التي تظهر في شريط مساحة العمل ورتّبها كما يناسب أسلوب الشرح. تُحفظ التغييرات فورًا. مرّر القائمة لرؤية بقية الأدوات.',
                  'Choose and arrange the controls shown in the workspace toolbar. Changes save immediately. Scroll the list to see every control.',
                )}
              </DialogDescription>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            data-testid="button-close-main-toolbar-customizer"
            aria-label={t('إغلاق', 'Close')}
            onClick={() => onOpenChange(false)}
            className={`absolute top-4 size-9 rounded-lg text-muted-foreground hover:text-foreground ${isArabic ? 'left-4' : 'right-4'}`}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </DialogHeader>

        <ToolSettingsPanel asChild variant="body">
        <div
          className="min-h-0 flex-1 touch-pan-y overscroll-contain px-4 py-4 sm:px-7 sm:py-5"
          data-testid="main-toolbar-customizer-scroll-area"
          tabIndex={0}
          aria-label={t('قائمة أدوات الشريط، قابلة للتمرير', 'Toolbar controls list, scrollable')}
        >
          <section aria-labelledby="floating-mode-control-heading" className="mb-5 rounded-xl border border-border/80 bg-background/55 p-3">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 id="floating-mode-control-heading" className="text-sm font-semibold">
                  {t('زر وضع القلم العائم', 'Floating pen-mode button')}
                </h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {t('أظهِر أو أخفِ زر التبديل بين الكتابة والتمرير على جانب الصفحة.', 'Show or hide the writing/scrolling toggle beside the page.')}
                </p>
              </div>
              <Switch
                data-testid="switch-floating-mode-control"
                checked={floatingInputControlVisible}
                onCheckedChange={onFloatingInputControlVisibleChange}
                aria-label={t('إظهار زر وضع القلم العائم', 'Show floating pen-mode button')}
              />
            </div>
          </section>

          <section aria-labelledby="bottom-drawers-heading" data-testid="section-bottom-drawer-customization" className="mb-5 rounded-xl border border-border/80 bg-background/55 p-3">
            <div className="mb-4">
              <h3 id="bottom-drawers-heading" className="text-sm font-semibold">
                {t('تخصيص اللسانين السفليين', 'Customize bottom tongues')}
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t(
                  'اختر الأدوات الظاهرة ورتّبها لكل فتحة. يبقى مقبض الفتح ثابتًا، ويبقى سهم ورقم اللسان الأيمن في مكانهما.',
                  'Choose and reorder tools for each opening. The reveal handles and the right tongue arrow stay fixed.',
                )}
              </p>
            </div>
            <div className="space-y-3">
              {(['leftQuick', 'leftFull', 'rightZoom', 'rightRotation'] as const).map(renderDrawerSection)}
            </div>
            <section aria-labelledby="right-page-counter-heading" className="mt-3 flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-card/70 px-3 py-3">
              <div className="min-w-0">
                <h4 id="right-page-counter-heading" className="text-sm font-medium">
                  {t('رقم الصفحة في اللسان الأيمن', 'Page number in the right tongue')}
                </h4>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {t('يمكن إخفاء الرقم دون إخفاء السهم أو تغيير مكانه.', 'Hide the number without hiding or moving the arrow.')}
                </p>
              </div>
              <Switch data-testid="switch-drawer-right-page-number" checked={readerDrawerSettings.showPageNumber}
                onCheckedChange={(showPageNumber) => onReaderDrawerSettingsChange({ ...readerDrawerSettings, showPageNumber })}
                aria-label={readerDrawerSettings.showPageNumber ? t('إخفاء رقم الصفحة', 'Hide page number') : t('إظهار رقم الصفحة', 'Show page number')} />
            </section>
            <Button type="button" variant="ghost" size="sm" data-testid="button-restore-bottom-drawer-defaults"
              onClick={() => onReaderDrawerSettingsChange(DEFAULT_READER_DRAWER_SETTINGS)}
              className="mt-3 h-8 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground">
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{t('استعادة ترتيب اللسانين', 'Restore tongue defaults')}</span>
            </Button>
          </section>

          <section aria-labelledby="current-toolbar-heading">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 id="current-toolbar-heading" data-testid="text-current-toolbar-heading" className="text-sm font-semibold">
                  {t('العناصر الظاهرة', 'Visible controls')}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('اسحب ترتيبها باستخدام أزرار الأعلى والأسفل.', 'Reorder them with the move up and down buttons.')}
                </p>
              </div>
              <span data-testid="text-current-toolbar-count" className="rounded-full border border-border bg-secondary/70 px-2.5 py-1 font-mono-num text-xs text-muted-foreground">
                {currentItems.length}
              </span>
            </div>
            {currentItems.length > 0 ? (
              <ol
                aria-label={t('عناصر شريط التحكم الحالية', 'Current toolbar controls')}
                className="space-y-2"
                data-testid="list-current-toolbar-items"
              >
                {currentItems.map((item, index) => renderEntry(item, index, true))}
              </ol>
            ) : (
              <div data-testid="empty-current-toolbar" className="rounded-xl border border-dashed border-border px-4 py-6 text-center">
                <p className="text-sm font-medium">{t('الشريط فارغ حاليًا', 'Your toolbar is empty')}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t('أضف أداة من القائمة أدناه.', 'Add a control from the list below.')}</p>
              </div>
            )}
          </section>

          <div className="my-5 h-px bg-border/80" />

          <section aria-labelledby="available-toolbar-heading">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h3 id="available-toolbar-heading" data-testid="text-available-toolbar-heading" className="text-sm font-semibold">
                  {t('عناصر متاحة', 'Available controls')}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('أضف الأدوات التي تحتاجها فقط.', 'Add only the controls you need.')}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-testid="button-restore-toolbar-defaults"
                onClick={() => updateItems([...DEFAULT_MAIN_TOOLBAR_ITEMS])}
                className="h-8 shrink-0 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{t('استعادة الافتراضي', 'Restore defaults')}</span>
              </Button>
            </div>

            {availableItems.length === 0 ? (
              <div data-testid="empty-available-toolbar" className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-xs text-muted-foreground">
                {t('أُضيفت جميع الأدوات المتاحة إلى الشريط.', 'All available controls are already on the toolbar.')}
              </div>
            ) : (
              <div className="space-y-4" data-testid="list-available-toolbar-items">
                {groupOrder.map((group) => {
                  const groupItems = availableItems.filter((entry) => entry.group === group);
                  if (!groupItems.length) return null;
                  const groupLabel = t(groupItems[0].groupLabelAr, groupItems[0].groupLabelEn);
                  return (
                    <div key={group} data-testid={`group-available-toolbar-${group}`}>
                      <h4 className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--gold)/0.88)]">
                        {groupLabel}
                      </h4>
                      <ul className="space-y-2">
                        {groupItems.map((entry) => renderEntry(entry.id, -1, false))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
        </ToolSettingsPanel>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border/80 bg-background/40 px-5 py-3.5 sm:px-7">
          <span data-testid="text-toolbar-save-state" className="text-xs text-muted-foreground">
            {t('يُحفظ تلقائيًا على هذا الجهاز', 'Saved locally as you make changes')}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="button-done-main-toolbar-customizer"
            onClick={() => onOpenChange(false)}
            className="min-w-20 rounded-lg"
          >
            {t('تم', 'Done')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default MainToolbarCustomizer;
