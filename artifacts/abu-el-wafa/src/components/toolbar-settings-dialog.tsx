import { ArrowDown, ArrowUp, Brush as BrushIcon, ClipboardCheck, Eraser, Grip, Highlighter, MousePointer2, PanelBottom, PanelLeft, PanelRight, PanelTop, PenLine, Pencil, PenTool, Redo2, Ruler, RotateCcw, Shapes, Trash2, Type, Undo2, type LucideIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { ClosedRadialItemsControl } from '@/components/closed-radial-items-control';
import { MatepadArcItemsSettings } from '@/components/matepad-arc-items-settings';
import { DEFAULT_TOOLBAR, DEFAULT_TOOLBAR_PRESENTATION, RADIAL_TOOL_CATALOG, type FloatingBarTool, type RadialToolItem, type ToolbarItem, type ToolbarPresentation, type ToolbarState } from '@/components/floating-toolbar';
import { MAIN_TOOLBAR_CATALOG } from '@/components/main-toolbar-customizer';
import { useSettings } from '@/lib/settings';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: ToolbarState;
  onState: (state: ToolbarState) => void;
  presentation: ToolbarPresentation;
  onPresentation: (presentation: ToolbarPresentation) => void;
  onOpenPenSettings: () => void;
}

const docks: { id: ToolbarState['dock']; icon: typeof PanelTop; ar: string; en: string }[] = [
  { id: 'top', icon: PanelTop, ar: 'أعلى', en: 'Top' },
  { id: 'left', icon: PanelLeft, ar: 'يسار', en: 'Left' },
  { id: 'right', icon: PanelRight, ar: 'يمين', en: 'Right' },
  { id: 'bottom', icon: PanelBottom, ar: 'أسفل', en: 'Bottom' },
  { id: 'float', icon: Grip, ar: 'عائم حر', en: 'Free float' },
];
const radialToolMeta = {
  select: { icon: MousePointer2, ar: 'تحديد', en: 'Select' },
  pen: { icon: PenLine, ar: 'قلم', en: 'Pen' },
  pencil: { icon: Pencil, ar: 'قلم رصاص', en: 'Pencil' },
  highlight: { icon: Highlighter, ar: 'تظليل', en: 'Highlighter' },
  eraser: { icon: Eraser, ar: 'ممحاة', en: 'Eraser' },
  shapes: { icon: Shapes, ar: 'مكتبة الأشكال', en: 'Shape library' },
  text: { icon: Type, ar: 'نص', en: 'Text' },
  teacherTools: { icon: ClipboardCheck, ar: 'أدوات المعلم', en: 'Teacher tools' },
} as const;
const floatingBarUtilityOptions: Array<{ tool: FloatingBarTool; icon: LucideIcon; ar: string; en: string }> = [
  { tool: 'undo', icon: Undo2, ar: 'تراجع', en: 'Undo' },
  { tool: 'redo', icon: Redo2, ar: 'إعادة', en: 'Redo' },
  { tool: 'ruler', icon: Ruler, ar: 'المسطرة والمنقلة والفرجار', en: 'Ruler, protractor and compass' },
  { tool: 'delete', icon: Trash2, ar: 'حذف المحدد', en: 'Delete selection' },
  { tool: 'viewControls', icon: PanelBottom, ar: 'أدوات العرض والتنقل', en: 'View and navigation controls' },
  { tool: 'my-brushes', icon: BrushIcon, ar: 'أقلامي وخطوطي', en: 'My pens and strokes' },
];
const CORE_RADIAL_DRAWING_TOOLS = new Set<RadialToolItem>(['select', 'pen', 'pencil', 'highlight', 'eraser', 'shapes', 'text']);

export function ToolbarSettingsDialog({ open, onOpenChange, state, onState, presentation, onPresentation, onOpenPenSettings }: Props) {
  const { t } = useSettings();
  const patch = (next: Partial<ToolbarState>) => onState({ ...state, ...next });
  const patchPresentation = (next: Partial<ToolbarPresentation>) => onPresentation({ ...presentation, ...next });
  const isFloatingBar = state.style === 'compact';
  const opacity = isFloatingBar ? presentation.floatingBarOpacity : presentation.opacity;
  const theme = isFloatingBar ? presentation.floatingBarTheme : presentation.theme;
  const floatingBarOptions = [
    ...presentation.order.map((tool) => ({ tool, ...radialToolMeta[tool] })),
    ...floatingBarUtilityOptions,
    ...MAIN_TOOLBAR_CATALOG.map((item) => ({
      tool: item.id, icon: item.icon, ar: item.labelAr, en: item.labelEn,
    })),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ToolSettingsPanel asChild variant="dialog">
      <DialogContent dir="rtl" data-testid="dialog-toolbar-settings" className="max-w-md border-border bg-card text-card-foreground">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{t('شكل وموضع الشريط العائم', 'Floating toolbar style & position')}</DialogTitle>
          <DialogDescription>{t('اختار شكل الأدوات ومكان ظهورها. تتطبق تغييرات العرض فوراً.', 'Choose the toolbar layout and placement. Presentation changes apply immediately.')}</DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t('نوع الشريط', 'Toolbar type')}</h3>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('نوع الشريط', 'Toolbar type')}>
            {([
              { id: 'compact', label: t('Floating Bar', 'Floating Bar'), note: t('شريط أفقي عائم', 'Compact horizontal toolbar') },
              { id: 'radial', label: 'Radial Bar', note: t('قائمة دائرية عائمة', 'Circular floating toolbar') },
            ] as const).map((item) => {
              const selected = item.id === 'compact' ? state.style === 'compact' : state.style !== 'compact';
              return <button key={item.id} type="button" role="radio" aria-checked={selected}
                data-testid={item.id === 'compact' ? 'toolbar-style-compact' : `toolbar-kind-${item.id}`}
                onClick={() => patch({ style: item.id === 'compact' ? 'compact' : state.style === 'classic' ? 'classic' : 'matepad' })}
                className={cn('rounded-xl border p-3 text-start transition-colors', selected ? 'border-[hsl(var(--gold))] bg-[hsl(41_55%_57%/0.10)]' : 'border-border bg-background/40 hover:bg-secondary/70')}>
                <span aria-hidden className="mb-2 grid h-12 place-items-center rounded-md border">
                  <i className={cn('relative block border border-[hsl(var(--gold)/.6)]', item.id === 'compact' ? 'h-4 w-20 rounded-md' : 'size-9 rounded-full')}>
                    <b className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[hsl(var(--gold))]" />
                    {item.id === 'radial' && <b className="absolute left-1/2 top-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[hsl(var(--petrol))]" />}
                    {item.id === 'compact' && <b className="absolute left-1 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-[hsl(var(--petrol))]" />}
                  </i>
                </span>
                <span className="block text-sm font-semibold">{item.label}</span>
                <span className="block text-xs text-muted-foreground">{item.note}</span>
              </button>;
            })}
          </div>
          {state.style !== 'compact' && <div className="space-y-2">
            <h4 className="text-xs font-semibold text-muted-foreground">{t('شكل القائمة الدائرية', 'Radial design')}</h4>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('شكل القائمة الدائرية', 'Radial design')}>
              {([
                { id: 'matepad', label: t('MatePad هادئ', 'MatePad radial'), note: t('الاختيار الافتراضي', 'Default choice') },
                { id: 'classic', label: t('دائري مقسّم', 'Segmented classic'), note: t('قطاعات واضحة حول المركز', 'Distinct segments around the center') },
              ] as const).map((item) => <button key={item.id} type="button" role="radio" aria-checked={state.style === item.id}
                data-testid={`toolbar-style-${item.id}`} onClick={() => patch({ style: item.id })}
                className={cn('rounded-xl border p-3 text-start transition-colors', state.style === item.id ? 'border-[hsl(var(--gold))] bg-[hsl(41_55%_57%/0.10)]' : 'border-border bg-background/40 hover:bg-secondary/70')}>
                 <span aria-hidden className="mb-2 grid h-12 place-items-center rounded-md border">
                   <i className={cn('relative block size-9 rounded-full border border-[hsl(var(--gold)/.6)]', item.id === 'classic' && 'radial-segmented-preview')}>
                     {item.id === 'classic'
                       ? <b className="radial-segmented-preview-core" />
                       : <b className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[hsl(var(--gold))]" />}
                     {item.id === 'matepad' && <b className="absolute left-1/2 top-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[hsl(var(--petrol))]" />}
                   </i>
                 </span>
                <span className="block text-sm font-semibold">{item.label}</span><span className="block text-xs text-muted-foreground">{item.note}</span>
              </button>)}
            </div>
          </div>}
        </section>

        <section className="space-y-3 rounded-xl border border-border p-3">
          <h3 className="text-sm font-semibold">{t('راحة الاستخدام', 'Comfort')}</h3>
          <label className="flex items-center gap-3 text-sm">
            <span className="min-w-20">{t('الشفافية', 'Opacity')}</span>
            <input data-testid="input-toolbar-opacity" aria-label={t('شفافية الشريط', 'Toolbar opacity')} type="range" min="10" max="100" value={opacity} onChange={(e) => patchPresentation(isFloatingBar ? { floatingBarOpacity: Number(e.target.value) } : { opacity: Number(e.target.value) })} className="min-w-0 flex-1 accent-[hsl(var(--gold))]" />
            <output data-testid="text-toolbar-opacity" className="w-10 text-end font-mono-num text-xs">{opacity}%</output>
          </label>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('حجم الشريط', 'Toolbar size')}>
            {(['small', 'medium', 'large'] as const).map((size) => <button key={size} type="button" role="radio" aria-checked={presentation.size === size} data-testid={`toolbar-size-${size}`} onClick={() => patchPresentation({ size, classicRadialSize: size === 'small' ? 260 : size === 'medium' ? 320 : 440 })} className={cn('h-8 rounded-lg border px-3 text-xs', presentation.size === size ? 'border-[hsl(var(--gold))] bg-secondary' : 'border-border hover:bg-secondary')}>{t(size === 'small' ? 'صغير' : size === 'large' ? 'كبير' : 'متوسط', size)}</button>)}
          </div>
          <label className="flex items-center gap-2 text-sm"><input data-testid="checkbox-toolbar-lock" type="checkbox" checked={presentation.locked} onChange={(e) => patchPresentation({ locked: e.target.checked })} className="accent-[hsl(var(--gold))]" />{t('قفل موضع الشريط', 'Lock toolbar position')}</label>
          {isFloatingBar && <>
            <label className="flex items-center gap-2 text-sm">
              <input data-testid="checkbox-floating-bar-auto-collapse" type="checkbox" checked={presentation.floatingBarAutoCollapse}
                onChange={(e) => patchPresentation({ floatingBarAutoCollapse: e.target.checked })} className="accent-[hsl(var(--gold))]" />
              {t('طي Floating Bar تلقائيًا بعد اختيار أداة', 'Auto-collapse Floating Bar after choosing a tool')}
            </label>
            {presentation.floatingBarAutoCollapse && <label className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,1.4fr)_3.5rem] items-center gap-2 text-xs">
              <span>{t('مهلة الطي', 'Collapse delay')}</span>
              <input data-testid="range-floating-bar-auto-collapse-delay" aria-label={t('مهلة طي Floating Bar', 'Floating Bar collapse delay')}
                type="range" min="300" max="3000" step="100" value={presentation.floatingBarAutoCollapseDelay}
                onChange={(e) => patchPresentation({ floatingBarAutoCollapseDelay: Number(e.currentTarget.value) })}
                className="accent-[hsl(var(--petrol))]" />
              <output data-testid="text-floating-bar-auto-collapse-delay" className="text-end font-mono-num">{presentation.floatingBarAutoCollapseDelay}ms</output>
            </label>}
          </>}
          {!isFloatingBar && <label className="flex items-center gap-2 text-sm"><input data-testid="checkbox-toolbar-autoclose" type="checkbox" checked={presentation.autoClose} onChange={(e) => patchPresentation({ autoClose: e.target.checked })} className="accent-[hsl(var(--gold))]" />{t('إغلاق الدائرة بعد اختيار الأداة', 'Close radial after choosing a tool')}</label>}
          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-muted-foreground">{t(isFloatingBar ? 'خلفية Floating Bar' : 'مظهر الشريط', isFloatingBar ? 'Floating Bar background' : 'Toolbar appearance')}</h4>
            <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label={t('مظهر الشريط', 'Toolbar appearance')}>
              {(['dark', 'light'] as const).map((theme) => <button key={theme} type="button" role="radio" aria-checked={(isFloatingBar ? presentation.floatingBarTheme : presentation.theme) === theme}
                data-testid={`toolbar-theme-${theme}`} onClick={() => patchPresentation(isFloatingBar ? { floatingBarTheme: theme } : { theme })}
                className={cn('h-8 rounded-lg border text-xs', (isFloatingBar ? presentation.floatingBarTheme : presentation.theme) === theme ? 'border-[hsl(var(--gold))] bg-secondary' : 'border-border hover:bg-secondary')}>
                {t(theme === 'dark' ? 'داكن' : 'فاتح', theme === 'dark' ? 'Dark' : 'Light')}
              </button>)}
            </div>
          </div>
          {!isFloatingBar && <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-muted-foreground">{t('سرعة الحركة', 'Animation speed')}</h4>
            <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label={t('سرعة الحركة', 'Animation speed')}>
              {(['fast', 'normal', 'slow'] as const).map((animationSpeed) => <button key={animationSpeed} type="button" role="radio" aria-checked={presentation.animationSpeed === animationSpeed}
                data-testid={`toolbar-animation-${animationSpeed}`} onClick={() => patchPresentation({ animationSpeed })}
                className={cn('h-8 rounded-lg border text-xs', presentation.animationSpeed === animationSpeed ? 'border-[hsl(var(--gold))] bg-secondary' : 'border-border hover:bg-secondary')}>
                {t(animationSpeed === 'fast' ? 'سريع' : animationSpeed === 'slow' ? 'بطيء' : 'متوسط', animationSpeed)}
              </button>)}
            </div>
          </div>}
        </section>

        {isFloatingBar && <section data-testid="floating-bar-appearance-settings" className="space-y-3 rounded-xl border border-border p-3">
          <h3 className="text-sm font-semibold">{t('شكل Floating Bar', 'Floating Bar style')}</h3>
          <label className="flex min-h-10 items-center justify-between gap-3 text-sm">
            <span>{t('رسومات الأدوات', 'Tool artwork')}</span>
            <select data-testid="select-floating-bar-icon-style" value={presentation.floatingBarIconStyle}
              onChange={(event) => patchPresentation({ floatingBarIconStyle: event.target.value as ToolbarPresentation['floatingBarIconStyle'] })}
              className="min-h-9 min-w-40 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="modern3d">{t('Modern 3D · أدوات واقعية', 'Modern 3D · realistic tools')}</option>
              <option value="classic">{t('Classic · أيقونات خطية', 'Classic · outline icons')}</option>
            </select>
          </label>
          <label className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,1.4fr)_2rem] items-center gap-2 text-xs">
            <span>{t('حجم أيقونات الأدوات', 'Tool icon size')}</span>
            <input data-testid="range-floating-bar-icon-size" type="range" min="12" max="32" step="1"
              value={presentation.iconSizes.dock}
              onChange={(event) => patchPresentation({ iconSizes: { ...presentation.iconSizes, dock: Number(event.currentTarget.value) } })}
              className="accent-[hsl(var(--petrol))]" />
            <output data-testid="text-floating-bar-icon-size" className="text-end font-mono-num">{presentation.iconSizes.dock}</output>
          </label>
          <p className="text-[10px] text-muted-foreground">{t('يصبح رأسيًا عند تثبيته على جانب الشاشة، ويمكن طيه عند العوم. تُحفظ إعداداته بعيدًا عن الراديال وSmart Dock.', 'The bar becomes vertical when docked to a side and can collapse while floating. Its settings stay independent from the radial toolbar and Smart Dock.')}</p>
        </section>}

        <section className="flex flex-wrap items-center gap-3 rounded-xl border border-[hsl(var(--petrol)/0.4)] bg-[hsl(var(--petrol)/0.06)] p-3">
          <PenTool className="size-4 shrink-0 text-[hsl(var(--petrol))]" />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold">{t('إعدادات قلم TACT', 'TACT pen settings')}</h3>
            <p className="text-xs text-muted-foreground">{t('السرعة والتنعيم والتثبيت واختبار القلم. إعدادات مستقلة عن أدوات الشريط.', 'Speed, smoothing, stabilization, and pen tests. Separate from toolbar tools.')}</p>
          </div>
          <button type="button" data-testid="button-settings-pen" onClick={() => {
            onOpenChange(false);
            window.setTimeout(onOpenPenSettings, 120);
          }} className="h-9 shrink-0 rounded-lg bg-secondary px-3 text-sm hover:bg-secondary/80">
            {t('فتح الإعدادات', 'Open settings')}
          </button>
        </section>

        <section className="space-y-2 rounded-xl border border-border p-3">
          <div><h3 className="text-sm font-semibold">{t('ترتيب الأدوات', 'Tool order')}</h3><p className="text-xs text-muted-foreground">{t('يُحفظ نفس الترتيب عند التبديل بين الأشكال الثلاثة للشريط.', 'The same order is preserved across all three toolbar layouts.')}</p></div>
          <ol className="max-h-48 space-y-1 overflow-y-auto">
            {presentation.order.map((tool, index) => {
              const labels: Record<string, [string, string]> = { select: ['تحديد', 'Select'], pen: ['قلم', 'Pen'], highlight: ['تظليل', 'Highlighter'], eraser: ['ممحاة', 'Eraser'], text: ['نص', 'Text'], shapes: ['مكتبة الأشكال', 'Shape library'], teacherTools: ['أدوات المعلم', 'Teacher tools'] };
              const move = (delta: number) => {
                const target = index + delta;
                if (target < 0 || target >= presentation.order.length) return;
                const order = [...presentation.order]; [order[index], order[target]] = [order[target], order[index]];
                patchPresentation({ order });
              };
              return <li key={tool} data-testid={`toolbar-order-${tool}`} className="flex h-9 items-center gap-2 rounded-lg bg-background/40 px-2">
                <Grip className="size-3.5 text-muted-foreground" /><span className="flex-1 text-sm">{t(...labels[tool])}</span>
                <button type="button" data-testid={`toolbar-order-up-${tool}`} aria-label={t('تحريك للأعلى', 'Move up')} disabled={index === 0} onClick={() => move(-1)} className="grid size-7 place-items-center rounded-md hover:bg-secondary disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                <button type="button" data-testid={`toolbar-order-down-${tool}`} aria-label={t('تحريك للأسفل', 'Move down')} disabled={index === presentation.order.length - 1} onClick={() => move(1)} className="grid size-7 place-items-center rounded-md hover:bg-secondary disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
              </li>;
            })}
          </ol>
          {state.style === 'matepad' ? <div className="border-t border-border pt-3">
            <MatepadArcItemsSettings
              toolArcItems={presentation.matepadToolArcItems}
              fixedArcItems={presentation.matepadFixedArcItems}
              onToolArcItems={(matepadToolArcItems) => patchPresentation({ matepadToolArcItems })}
              onFixedArcItems={(matepadFixedArcItems) => patchPresentation({ matepadFixedArcItems })}
            />
          </div> : state.style !== 'compact' && <div className="space-y-2 border-t border-border pt-3">
            <div>
              <h4 className="text-xs font-semibold">{t('أيقونات الحلقة الرئيسية', 'Main radial icons')}</h4>
              <p className="text-[11px] leading-relaxed text-muted-foreground">{t('اختر أدوات الحلقة الأولى. الأدوات المخفية تبقى في صفحة المزيد، بينما تختفي أدوات المعلم بالكامل عند إلغاء تحديدها.', 'Choose the first-ring tools. Hidden tools remain on More; unchecking Teacher Tools removes it from the radial toolbar.')}</p>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="group" aria-label={t('الأدوات الظاهرة في الحلقة الرئيسية', 'Tools on the main radial ring')}>
              {RADIAL_TOOL_CATALOG.map((item) => {
                const Icon = item.icon;
                const checked = presentation.radialTools.includes(item.id);
                const selectedCoreCount = presentation.radialTools.filter((candidate) => CORE_RADIAL_DRAWING_TOOLS.has(candidate)).length;
                const lockedAtMinimum = checked && CORE_RADIAL_DRAWING_TOOLS.has(item.id) && selectedCoreCount <= 3;
                const toggle = () => {
                  if (checked && lockedAtMinimum) return;
                  const radialTools = checked
                    ? presentation.radialTools.filter((candidate) => candidate !== item.id)
                    : [...presentation.radialTools, item.id];
                  const radialOrder = checked || presentation.radialOrder.includes(item.id)
                    ? presentation.radialOrder
                    : [...presentation.radialOrder, item.id];
                  patchPresentation({ radialTools, radialOrder });
                };
                return <button key={item.id} type="button" role="checkbox" aria-checked={checked}
                  aria-label={t(item.labelAr, item.labelEn)} disabled={lockedAtMinimum}
                  data-testid={`toolbar-radial-tool-${item.id}`} onClick={toggle}
                  className={cn('flex min-h-10 items-center gap-2 rounded-lg border px-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-55',
                    checked ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] text-foreground' : 'border-border bg-background/40 text-muted-foreground hover:bg-secondary')}>
                  <Icon className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-start">{t(item.labelAr, item.labelEn)}</span>
                  <span aria-hidden className={cn('grid size-4 shrink-0 place-items-center rounded-full border text-[9px]',
                    checked ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol))] text-white' : 'border-muted-foreground/50')}>
                    {checked ? '✓' : ''}
                  </span>
                </button>;
              })}
            </div>
            <p className="text-[10px] text-muted-foreground">{t('اترك 3 أدوات كتابة على الأقل لتظل الحلقة متوازنة؛ ويمكنك دائمًا إزالة أدوات المعلم.', 'Keep 3 drawing tools for balance; Teacher Tools can always be removed.')}</p>
          </div>}
          {state.style === 'matepad' && (
            <ClosedRadialItemsControl
              className="border-t border-border pt-3"
              items={presentation.closedRadialItems}
              onChange={(closedRadialItems) => patchPresentation({ closedRadialItems })}
            />
          )}
        </section>

        {state.style === 'compact' && <section className="space-y-2 rounded-xl border border-border p-3">
          <div>
            <h3 className="text-sm font-semibold">{t('أدوات الشريط العادي', 'Floating bar tools')}</h3>
            <p className="text-xs text-muted-foreground">{t('اختاري أدوات الرسم وأوامر التطبيق التي تريدينها في الشريط. ترتيب العناصر من قسم ترتيب الشريط، ويظل وضع السحب/الكتابة متاحًا عند الطي.', 'Choose the drawing tools and app actions you want on the bar. Reorder them in the toolbar order settings; Scroll/Write stays available when collapsed.')}</p>
          </div>
          <div className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3" role="group" aria-label={t('الأدوات الظاهرة في الشريط العادي', 'Visible floating bar tools')}>
            {floatingBarOptions.map((option) => {
              const Icon = option.icon;
              const checked = presentation.barTools.includes(option.tool);
              const lockedAtMinimum = checked && presentation.barTools.length <= 1 && option.tool !== 'teacherTools';
              const toggle = () => {
                if (lockedAtMinimum) return;
                const barTools = checked
                  ? presentation.barTools.filter((candidate) => candidate !== option.tool)
                  : [...presentation.barTools, option.tool];
                patchPresentation({ barTools });
              };
              return <button key={option.tool} type="button" role="checkbox" aria-checked={checked}
                aria-label={t(option.ar, option.en)} disabled={lockedAtMinimum}
                data-testid={`toolbar-bar-tool-${option.tool}`} onClick={toggle}
                className={cn('flex min-h-10 items-center gap-2 rounded-lg border px-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-55',
                  checked ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.12)] text-foreground' : 'border-border bg-background/40 text-muted-foreground hover:bg-secondary')}>
                <Icon className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate text-start">{t(option.ar, option.en)}</span>
                <span aria-hidden className={cn('grid size-4 shrink-0 place-items-center rounded-full border text-[9px]',
                  checked ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol))] text-white' : 'border-muted-foreground/50')}>
                  {checked ? '✓' : ''}
                </span>
              </button>;
            })}
          </div>
          <p className="text-[10px] text-muted-foreground">{t('يجب إبقاء أداة واحدة ظاهرة على الأقل.', 'Keep at least one tool visible.')}</p>
          <label className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,1.4fr)_2rem] items-center gap-2 border-t border-border pt-3 text-xs">
            <span>{t('الأيقونات الظاهرة قبل السحب', 'Icons visible before scrolling')}</span>
            <input
              data-testid="range-toolbar-visible-count"
              type="range"
              min={3}
              max={10}
              step={1}
              value={presentation.barVisibleCount}
              onChange={(event) => patchPresentation({ barVisibleCount: Number(event.currentTarget.value) })}
              className="accent-[hsl(var(--petrol))]"
            />
            <output data-testid="text-toolbar-visible-count" className="text-end font-mono-num">
              {presentation.barVisibleCount}
            </output>
          </label>
          <p className="text-[10px] text-muted-foreground">{t('يتغير عرض الشريط حسب العدد؛ وقد يحد عرض الهاتف من الأيقونات الظاهرة فعليًا.', 'The bar width follows this count; phone width may cap the number actually visible.')}</p>
        </section>}

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t('مكان الشريط', 'Position')}</h3>
          <div className="grid grid-cols-3 gap-2">
            {docks.map(({ id, icon: Icon, ar, en }) => (
              <button key={id} type="button" aria-pressed={state.dock === id}
                data-testid={`toolbar-position-${id}`}
                onClick={() => patch({ dock: id })}
                className={cn('flex h-10 items-center justify-center gap-1.5 rounded-lg border text-sm transition-colors', state.dock === id ? 'border-primary bg-primary/15 text-foreground' : 'border-border hover:bg-secondary')}>
                <Icon className="size-4" />{t(ar, en)}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t('كل المواضع عائمة فوق الصفحة ولا تحجز مساحة منها. اسحب المقبض لتحريك الشريط.', 'Every position floats over the page without taking reading space. Drag the grip to move it.')}</p>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <button type="button" data-testid="button-toolbar-visibility" onClick={() => patch({ hidden: !state.hidden })}
            className="h-9 rounded-lg bg-secondary px-3 text-sm hover:bg-secondary/80">
            {state.hidden ? t('إظهار الشريط الآن', 'Show toolbar now') : t('إخفاء الشريط', 'Hide toolbar')}
          </button>
          <button type="button" data-testid="button-toolbar-reset" onClick={() => { onState({ ...DEFAULT_TOOLBAR }); onPresentation({ ...DEFAULT_TOOLBAR_PRESENTATION }); }}
            className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground">
            <RotateCcw className="size-4" />{t('إعادة الافتراضي', 'Reset defaults')}
          </button>
        </div>
      </DialogContent>
      </ToolSettingsPanel>
    </Dialog>
  );
}
