import { useState } from 'react';
import { ArrowLeft, BookOpen, ChevronLeft, FileText, Hand, RotateCw, SlidersHorizontal, X, ZoomIn } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/dialogs';
import { cn } from '@/lib/utils';
import { useSettings } from '@/lib/settings';
import { isHorizontalPageScrollDisabled, type PageSettings } from '@/lib/page-settings';

type Section = 'display' | 'navigation' | 'touch' | 'advanced';
type QuickAction = 'single' | 'spread' | 'rotate' | 'fit' | 'reset';

export function PageSettingsPanel({
  open, onOpenChange, settings, onChange, onQuickAction, onReset, onSaveDefault,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: PageSettings;
  onChange: (settings: PageSettings) => void;
  onQuickAction: (action: QuickAction) => void;
  onReset: () => void;
  onSaveDefault: () => void;
}) {
  const { t } = useSettings();
  const [section, setSection] = useState<Section>('display');
  const [confirmReset, setConfirmReset] = useState(false);
  const patch = <K extends keyof PageSettings>(key: K, value: PageSettings[K]) => onChange({ ...settings, [key]: value });
  const sections: Array<{ id: Section; title: string; hint: string; icon: typeof FileText }> = [
    { id: 'display', title: t('عرض الصفحة', 'Page Display'), hint: t('اتجاه الصفحات وطريقة العرض', 'Direction and presentation'), icon: FileText },
    { id: 'navigation', title: t('التنقل والصفحات', 'Navigation & Pages'), hint: t('الإضافة وخطوة التقليب', 'Insertion and page steps'), icon: BookOpen },
    { id: 'touch', title: t('التفاعل باللمس والقلم', 'Touch & Pen Interaction'), hint: t('السحب ومقاومته', 'Dragging and resistance'), icon: Hand },
    { id: 'advanced', title: t('إعدادات متقدمة', 'Advanced Settings'), hint: t('التكبير والدوران ومساحة العمل', 'Zoom, rotation and workspace'), icon: SlidersHorizontal },
  ];
  const label = (ar: string, en: string) => t(ar, en);
  const select = (title: string, value: string, onValue: (value: string) => void, options: Array<[string, string, string, boolean?]>, testId: string) => (
    <label className="flex min-h-[58px] items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <span className="text-sm font-medium">{title}</span>
      <select data-testid={testId} value={value} onChange={(event) => onValue(event.target.value)}
        className="min-h-10 min-w-36 max-w-[58%] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[hsl(var(--petrol))] focus:ring-2 focus:ring-[hsl(var(--petrol)/.18)]">
        {options.map(([id, ar, en, disabled]) => <option key={id} value={id} disabled={disabled}>{label(ar, en)}</option>)}
      </select>
    </label>
  );
  const toggle = (title: string, detail: string, checked: boolean, onChecked: (checked: boolean) => void, testId: string) => (
    <label className="flex min-h-[58px] cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <input data-testid={testId} type="checkbox" role="switch" checked={checked} onChange={(event) => onChecked(event.target.checked)}
        className="mt-1 size-5 shrink-0 accent-[hsl(var(--petrol))]" />
      <span className="flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{detail}</span>
      </span>
    </label>
  );
  const quick = (action: QuickAction, title: string, icon: typeof FileText, testId: string) => {
    const Icon = icon;
    return <button key={action} data-testid={testId} type="button" onClick={() => action === 'reset' ? setConfirmReset(true) : onQuickAction(action)}
      className={cn('flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:border-[hsl(var(--petrol)/.5)] hover:bg-[hsl(var(--petrol)/.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--petrol))]')}>
      <Icon className="size-4 text-[hsl(var(--petrol))]" /><span>{title}</span>
    </button>;
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent dir="rtl" className="flex h-[min(90dvh,850px)] max-h-[min(90dvh,850px)] max-w-5xl flex-col overflow-hidden rounded-[24px] border border-[hsl(221_30%_80%)] bg-[hsl(40_30%_98%)] p-0 text-[hsl(221_46%_10%)] shadow-[0_28px_100px_-25px_hsl(221_46%_7%/.65)] [&>button]:hidden">
          <DialogHeader className="flex-row items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-5 py-4 text-start sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-[hsl(var(--gold)/.3)] bg-[hsl(var(--gold)/.12)] text-[hsl(221_46%_15%)]"><SlidersHorizontal className="size-5" /></span>
              <div className="min-w-0">
                <DialogTitle className="font-display text-xl sm:text-2xl">{t('إعدادات الصفحة', 'Page Settings')}</DialogTitle>
                <DialogDescription className="mt-1 text-xs text-slate-500">{t('تفضيلات العرض والتفاعل لهذا المستند، محفوظة محليًا.', 'Local display and interaction preferences for this document.')}</DialogDescription>
              </div>
            </div>
            <button type="button" data-testid="button-page-settings-close" onClick={() => onOpenChange(false)}
              aria-label={t('إغلاق إعدادات الصفحة', 'Close page settings')}
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[hsl(var(--petrol)/.4)] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--petrol))]">
              <X className="size-5" />
            </button>
          </DialogHeader>

          <div dir="ltr" className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
            <nav aria-label={t('فئات إعدادات الصفحة', 'Page settings categories')} className="flex shrink-0 gap-2 overflow-x-auto border-b border-slate-200 bg-[hsl(221_46%_9%)] p-3 text-white sm:w-[245px] sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r sm:border-slate-700 sm:p-4">
              {sections.map(({ id, title, hint, icon: Icon }) => (
                <button key={id} type="button" data-testid={`page-settings-section-${id}`} onClick={() => setSection(id)} dir="rtl"
                  aria-current={section === id ? 'page' : undefined}
                  className={cn('flex min-h-12 shrink-0 items-center gap-3 rounded-xl px-3 text-start transition-colors sm:w-full sm:py-3',
                    section === id ? 'bg-[hsl(var(--petrol)/.28)] text-white ring-1 ring-[hsl(var(--petrol)/.55)]' : 'text-slate-300 hover:bg-white/5 hover:text-white')}>
                  <Icon className={cn('size-4 shrink-0', section === id ? 'text-[hsl(var(--gold))]' : 'text-slate-400')} />
                  <span className="hidden min-w-0 sm:block"><span className="block text-sm font-medium">{title}</span><span className="mt-1 block text-[10px] text-slate-400">{hint}</span></span>
                  <span className="text-xs sm:hidden">{title}</span>
                  <ChevronLeft className="ms-auto hidden size-4 sm:block" />
                </button>
              ))}
            </nav>

            <section dir="rtl" className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-[hsl(40_30%_98%)] p-4 sm:p-7">
              <div className="mx-auto max-w-2xl space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold">{sections.find((item) => item.id === section)?.title}</h2>
                    <p className="mt-1 text-xs text-slate-500">{sections.find((item) => item.id === section)?.hint}</p>
                  </div>
                  <span className="rounded-full bg-[hsl(var(--petrol)/.09)] px-3 py-1 text-[10px] font-medium text-[hsl(var(--petrol))]">{t('يحفظ تلقائيًا', 'Auto-saved')}</span>
                </div>

                {section === 'display' && <div className="space-y-3">
                  {select(t('اتجاه التمرير', 'Scroll direction'), settings.scrollDirection,
                    (value) => patch('scrollDirection', value as PageSettings['scrollDirection']),
                    [['vertical', 'رأسي', 'Vertical'], ['horizontal', 'أفقي', 'Horizontal', isHorizontalPageScrollDisabled(settings.turnMode)], ['auto', 'تلقائي حسب شكل الصفحة', 'Automatic by page shape']], 'select-page-scroll-direction')}
                  {select(t('طريقة تقليب الصفحات', 'Page turn mode'), settings.turnMode,
                    (value) => patch('turnMode', value as PageSettings['turnMode']),
                    [['continuous', 'تمرير متصل', 'Continuous'], ['single', 'صفحة واحدة', 'Single page'], ['page', 'صفحة بصفحة', 'Page by page'], ['spread', 'صفحتان متقابلتان', 'Two-page spread']], 'select-page-turn-mode')}
                  {settings.turnMode === 'spread' && <p role="note" data-testid="page-settings-spread-scroll-note"
                    className="rounded-xl border border-[hsl(var(--gold)/.45)] bg-[hsl(var(--gold)/.12)] px-4 py-3 text-xs leading-relaxed text-slate-700">
                    {t('وضع الصفحتين يرتب الأزواج في صفوف رأسية؛ لذلك التمرير الأفقي غير متاح هنا.', 'Two-page spread is arranged in vertical rows, so horizontal scrolling is unavailable in this mode.')}
                  </p>}
                  {select(t('موضع رقم الصفحة', 'Page number position'), settings.pageNumberPosition,
                    (value) => patch('pageNumberPosition', value as PageSettings['pageNumberPosition']),
                    [['top', 'أعلى مساحة العرض', 'Top of viewer'], ['bottom', 'أسفل مساحة العرض', 'Bottom of viewer'], ['hidden', 'إخفاء', 'Hidden']], 'select-page-number-position')}
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4">
                    <div className="text-sm font-medium">{t('تحديد النص وتحريره', 'Text selection & editing')}</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{t('غير متاح حاليًا في عارض الصفحات المعتمد على الرسم. يمكن استخدام أداة النص لإضافة ملاحظات، دون تغيير النص الأصلي داخل PDF.', 'Unavailable in the current canvas-based page renderer. Use the Text tool to add notes; original PDF text is not edited.')}</p>
                  </div>
                </div>}

                {section === 'navigation' && <div className="space-y-3">
                  {select(t('مكان إضافة صفحة الملاحظة', 'New note page placement'), settings.insertPage,
                    (value) => patch('insertPage', value as PageSettings['insertPage']),
                    [['end', 'في نهاية الدفتر', 'At end of notebook'], ['after-current', 'بعد الصفحة الحالية', 'After current page']], 'select-page-insertion')}
                  {select(t('خطوة التنقل', 'Navigation step'), String(settings.navigationStep),
                    (value) => patch('navigationStep', Number(value) as PageSettings['navigationStep']),
                    [['1', 'صفحة واحدة', 'One page'], ['2', 'صفحتان', 'Two pages']], 'select-page-navigation-step')}
                  <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">{t('إضافة الصفحات متاحة في دفاتر الملاحظات. صفحات PDF وPPTX الأصلية لا تتغير.', 'Page insertion is available in notes. Original PDF and PPTX pages are never changed.')}</p>
                </div>}

                {section === 'touch' && <div className="space-y-3">
                  {toggle(t('السماح بتحريك الصفحة بالسحب', 'Allow free page dragging'),
                    t('يعمل في وضع التمرير فقط. وضع الكتابة يظل مخصصًا للتعليق بالقلم.', 'Applies only in Scroll mode. Write mode remains dedicated to pen annotations.'),
                    settings.freeMoving, (value) => patch('freeMoving', value), 'toggle-free-moving-page')}
                  <label className="block rounded-xl border border-slate-200 bg-white p-4">
                    <span className="flex items-center justify-between gap-3 text-sm font-medium"><span>{t('مقاومة السحب', 'Drag resistance')}</span><span data-testid="text-drag-resistance" className="font-mono-num text-[hsl(var(--petrol))]">{settings.dragResistance}%</span></span>
                    <input data-testid="slider-drag-resistance" type="range" min="0" max="80" step="5" value={settings.dragResistance}
                      onChange={(event) => patch('dragResistance', Number(event.target.value))}
                      className="mt-4 h-2 w-full cursor-pointer accent-[hsl(var(--petrol))]" />
                    <span className="mt-1 flex justify-between text-[10px] text-slate-500"><span>{t('حركة حرة', 'Free')}</span><span>{t('أكثر مقاومة', 'More resistance')}</span></span>
                  </label>
                  <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">{t('إعدادات سرعة القلم والتنعيم المتقدمة موجودة في قسم قلم TACT.', 'Detailed pen speed and smoothing are in TACT Pen settings.')}</p>
                </div>}

                {section === 'advanced' && <div className="space-y-3">
                  {select(t('ملاءمة العرض الافتراضية', 'Default fit mode'), settings.fitMode,
                    (value) => patch('fitMode', value as PageSettings['fitMode']),
                    [['width', 'ملاءمة العرض', 'Fit width'], ['page', 'ملاءمة الصفحة', 'Fit page']], 'select-page-fit-mode')}
                  {select(t('دوران الصفحات', 'Page rotation'), String(settings.rotation),
                    (value) => patch('rotation', Number(value) as PageSettings['rotation']),
                    [['0', '0°', '0°'], ['90', '90°', '90°'], ['180', '180°', '180°'], ['270', '270°', '270°']], 'select-page-rotation')}
                  {toggle(t('حفظ التكبير وموضع القراءة عند تغيير حجم النافذة', 'Preserve zoom and reading position on resize'),
                    t('لكل مستند بصورة مستقلة.', 'Remembered separately for each document.'),
                    settings.preserveViewOnResize, (value) => patch('preserveViewOnResize', value), 'toggle-preserve-view-on-resize')}
                  {toggle(t('ملاءمة الصفحة عند دخول ملء الشاشة', 'Fit page when entering fullscreen'),
                    t('يُطبق نمط الملاءمة المحدد أعلاه مرة واحدة عند الدخول، دون تغيير موضع المستند المحفوظ.', 'Applies the selected fit mode once on entry without changing saved document data.'),
                    settings.fitOnFullscreen, (value) => patch('fitOnFullscreen', value), 'toggle-fit-on-fullscreen')}
                  <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">{t('زر إعدادات الصفحة يظل متاحًا في وضع ملء الشاشة. هذه التفضيلات لا تحذف أو تعيد ضبط التعليقات.', 'Page Settings remains available in fullscreen. These preferences never delete or reset annotations.')}</p>
                </div>}

                <div className="space-y-2 border-t border-slate-200 pt-5">
                  <h3 className="text-xs font-semibold text-slate-500">{t('إجراءات سريعة', 'Quick actions')}</h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {quick('single', t('صفحة واحدة', 'Single Page'), FileText, 'button-page-quick-single')}
                    {quick('spread', t('صفحتان', 'Two Pages'), BookOpen, 'button-page-quick-spread')}
                    {quick('rotate', t('تدوير', 'Rotate'), RotateCw, 'button-page-quick-rotate')}
                    {quick('fit', t('ملاءمة العرض', 'Fit to View'), ZoomIn, 'button-page-quick-fit')}
                    {quick('reset', t('إعادة ضبط', 'Reset'), ArrowLeft, 'button-page-quick-reset')}
                  </div>
                  <button type="button" data-testid="button-page-settings-save-default" onClick={onSaveDefault}
                    className="mt-2 min-h-10 w-full rounded-xl border border-[hsl(var(--petrol)/.3)] bg-[hsl(var(--petrol)/.06)] px-4 text-xs font-medium text-[hsl(var(--petrol))] hover:bg-[hsl(var(--petrol)/.11)]">
                    {t('استخدام هذه الإعدادات للمستندات الجديدة', 'Use these settings for new documents')}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t('إعادة إعدادات الصفحة؟', 'Reset page settings?')}
        description={t('سيُعاد ضبط تفضيلات هذا المستند فقط. لن تتأثر الصفحات أو التعليقات أو موضع القراءة المحفوظ.', 'Only this document’s page preferences will reset. Pages, annotations and saved reading data remain unchanged.')}
        confirmLabel={t('إعادة الضبط', 'Reset')}
        onConfirm={() => { setConfirmReset(false); onReset(); }}
      />
    </>
  );
}
