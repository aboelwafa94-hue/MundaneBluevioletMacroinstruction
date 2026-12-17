import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, FileText, RotateCw, SlidersHorizontal, X, ZoomIn } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { ConfirmDialog } from '@/components/dialogs';
import { cn } from '@/lib/utils';
import { useSettings } from '@/lib/settings';
import { isHorizontalPageScrollDisabled, type PageSettings } from '@/lib/page-settings';

type QuickAction = 'single' | 'spread' | 'rotate' | 'fit' | 'reset';

export function PageSettingsPanel({
  open, onOpenChange, settings, onChange, onQuickAction, onReset, onSaveDefault, allowAndroidBookMode = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: PageSettings;
  onChange: (settings: PageSettings) => void;
  onQuickAction: (action: QuickAction) => void;
  onReset: () => void;
  onSaveDefault: () => void;
  allowAndroidBookMode?: boolean;
}) {
  const { t } = useSettings();
  const [confirmReset, setConfirmReset] = useState(false);
  const [rotationDraft, setRotationDraft] = useState(settings.rotation);
  const selectedTurnMode = allowAndroidBookMode && settings.androidPdfBookMode ? 'book' : settings.turnMode;
  useEffect(() => setRotationDraft(settings.rotation), [settings.rotation]);
  const patch = <K extends keyof PageSettings>(key: K, value: PageSettings[K]) => onChange({ ...settings, [key]: value });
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
        <DialogContent dir="rtl" className="flex h-[min(90dvh,850px)] max-h-[min(90dvh,850px)] max-w-3xl flex-col overflow-hidden rounded-[24px] border border-[hsl(221_30%_80%)] bg-[hsl(40_30%_98%)] p-0 text-[hsl(221_46%_10%)] shadow-[0_28px_100px_-25px_hsl(221_46%_7%/.65)] [&>button]:hidden">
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

          <ToolSettingsPanel asChild variant="body">
          <section dir="rtl" className="min-h-0 flex-1 bg-[hsl(40_30%_98%)] p-4 sm:p-7">
              <div className="mx-auto max-w-2xl space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold">{t('عرض الصفحة والتنقل', 'Page view and navigation')}</h2>
                    <p className="mt-1 text-xs text-slate-500">{t('الإعدادات الموجودة لهذا المستند مجمعة هنا دون إنشاء بدائل مكررة.', 'Existing settings for this document are grouped here without duplicate controls.')}</p>
                  </div>
                  <span className="rounded-full bg-[hsl(var(--petrol)/.09)] px-3 py-1 text-[10px] font-medium text-[hsl(var(--petrol))]">{t('يحفظ تلقائيًا', 'Auto-saved')}</span>
                </div>

                <div className="space-y-3">
                  {select(t('اتجاه التمرير', 'Scroll direction'), settings.scrollDirection,
                    (value) => patch('scrollDirection', value as PageSettings['scrollDirection']),
                    [['vertical', 'رأسي', 'Vertical'], ['horizontal', 'أفقي', 'Horizontal', isHorizontalPageScrollDisabled(settings.turnMode)], ['auto', 'تلقائي حسب شكل الصفحة', 'Automatic by page shape']], 'select-page-scroll-direction')}
                  {select(t('طريقة تقليب الصفحات', 'Page turn mode'), selectedTurnMode,
                    (value) => {
                      if (allowAndroidBookMode && value === 'book') {
                        onChange({ ...settings, androidPdfBookMode: true });
                        return;
                      }
                      onChange({
                        ...settings,
                        androidPdfBookMode: false,
                        turnMode: value as PageSettings['turnMode'],
                      });
                    },
                    [
                      ['continuous', 'تمرير متصل', 'Continuous'],
                      ['single', 'صفحة واحدة', 'Single page'],
                      ['page', 'صفحة بصفحة', 'Page by page'],
                      ['spread', 'صفحتان متقابلتان', 'Two-page spread'],
                      ...(allowAndroidBookMode ? [['book', 'تقليب كتاب واقعي', 'Realistic book curl'] as [string, string, string]] : []),
                    ], 'select-page-turn-mode')}
                  {selectedTurnMode === 'book' && <p role="note" data-testid="page-settings-book-mode-note"
                    className="rounded-xl border border-[hsl(var(--gold)/.45)] bg-[hsl(var(--gold)/.12)] px-4 py-3 text-xs leading-relaxed text-slate-700">
                    {t('اسحب الصفحة من الحافة بالقلم أو الإصبع. تبقى أدوات الكتابة والتعليق متاحة داخل الصفحة.', 'Drag from a page edge with the pen or finger. Writing and annotation tools remain available inside the page.')}
                  </p>}
                  {selectedTurnMode === 'spread' && <p role="note" data-testid="page-settings-spread-scroll-note"
                    className="rounded-xl border border-[hsl(var(--gold)/.45)] bg-[hsl(var(--gold)/.12)] px-4 py-3 text-xs leading-relaxed text-slate-700">
                    {t('وضع الصفحتين يرتب الأزواج في صفوف رأسية؛ لذلك التمرير الأفقي غير متاح هنا.', 'Two-page spread is arranged in vertical rows, so horizontal scrolling is unavailable in this mode.')}
                  </p>}
                  {select(t('مكان إضافة صفحة الملاحظة', 'New note page placement'), settings.insertPage,
                    (value) => patch('insertPage', value as PageSettings['insertPage']),
                    [['end', 'في نهاية الدفتر', 'At end of notebook'], ['after-current', 'بعد الصفحة الحالية', 'After current page']], 'select-page-insertion')}
                  {select(t('خطوة التنقل', 'Navigation step'), String(settings.navigationStep),
                    (value) => patch('navigationStep', Number(value) as PageSettings['navigationStep']),
                    [['1', 'صفحة واحدة', 'One page'], ['2', 'صفحتان', 'Two pages']], 'select-page-navigation-step')}
                  {select(t('موضع رقم الصفحة', 'Page number position'), settings.pageNumberPosition,
                    (value) => patch('pageNumberPosition', value as PageSettings['pageNumberPosition']),
                    [['top', 'أعلى مساحة العرض', 'Top of viewer'], ['bottom', 'أسفل مساحة العرض', 'Bottom of viewer'], ['hidden', 'إخفاء', 'Hidden']], 'select-page-number-position')}
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4">
                    <div className="text-sm font-medium">{t('تحديد النص وتحريره', 'Text selection & editing')}</div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{t('غير متاح حاليًا في عارض الصفحات المعتمد على الرسم. يمكن استخدام أداة النص لإضافة ملاحظات، دون تغيير النص الأصلي داخل PDF.', 'Unavailable in the current canvas-based page renderer. Use the Text tool to add notes; original PDF text is not edited.')}</p>
                  </div>
                  <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">{t('إضافة الصفحات متاحة في دفاتر الملاحظات. صفحات PDF وPPTX الأصلية لا تتغير.', 'Page insertion is available in notes. Original PDF and PPTX pages are never changed.')}</p>
                </div>

                <div className="space-y-3">
                  <h3 className="font-display text-base font-semibold">{t('السحب والتفاعل', 'Dragging and interaction')}</h3>
                  {toggle(t('السماح بتحريك الصفحة بالسحب', 'Allow free page dragging'),
                    t('يعمل في وضع التمرير أفقيًا ورأسيًا، بما في ذلك عند التكبير. وضع الكتابة يظل مخصصًا للتعليق بالقلم.', 'In Scroll mode, drag the page horizontally and vertically, including while zoomed. Write mode remains dedicated to pen annotations.'),
                    settings.freeMoving, (value) => patch('freeMoving', value), 'toggle-free-moving-page')}
                  {toggle(t('تحريك الورقة بحرية', 'Free paper movement'),
                    t('مغلق: الصفحة تملأ الشاشة ولا تتحرك يمينًا أو يسارًا. مفتوح: اسحب الصفحة يمينًا ويسارًا بحرية.', 'Off: the page fills the screen and does not move left or right. On: drag the page left and right freely.'),
                    settings.freePaperMovement, (value) => patch('freePaperMovement', value), 'toggle-free-paper-movement')}
                  <label className="block rounded-xl border border-slate-200 bg-white p-4">
                    <span className="flex items-center justify-between gap-3 text-sm font-medium"><span>{t('مقاومة السحب', 'Drag resistance')}</span><span data-testid="text-drag-resistance" className="font-mono-num text-[hsl(var(--petrol))]">{settings.dragResistance}%</span></span>
                    <input data-testid="slider-drag-resistance" type="range" min="0" max="80" step="5" value={settings.dragResistance}
                      onChange={(event) => patch('dragResistance', Number(event.target.value))}
                      className="mt-4 h-2 w-full cursor-pointer accent-[hsl(var(--petrol))]" />
                    <span className="mt-1 flex justify-between text-[10px] text-slate-500"><span>{t('حركة حرة', 'Free')}</span><span>{t('أكثر مقاومة', 'More resistance')}</span></span>
                  </label>
                  <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">{t('إعدادات سرعة القلم والتنعيم المتقدمة موجودة في قسم قلم TACT.', 'Detailed pen speed and smoothing are in TACT Pen settings.')}</p>
                </div>

                <details className="rounded-xl border border-slate-200 bg-white p-4">
                  <summary className="cursor-pointer text-sm font-semibold">{t('إعدادات متقدمة', 'Advanced settings')}</summary>
                  <div className="mt-3 space-y-3">
                  {select(t('ملاءمة العرض الافتراضية', 'Default fit mode'), settings.fitMode,
                    (value) => patch('fitMode', value as PageSettings['fitMode']),
                    [['width', 'ملاءمة العرض', 'Fit width'], ['page', 'ملاءمة الصفحة', 'Fit page']], 'select-page-fit-mode')}
                  {select(t('دوران الصفحات', 'Page rotation'), String(settings.rotation),
                    (value) => patch('rotation', Number(value) as PageSettings['rotation']),
                    [
                      ['0', '0°', '0°'], ['90', '90°', '90°'], ['180', '180°', '180°'], ['270', '270°', '270°'],
                      ...([0, 90, 180, 270].includes(settings.rotation) ? [] : [[String(settings.rotation), `${settings.rotation}° مخصصة`, `${settings.rotation}° custom`] as [string, string, string]]),
                    ], 'select-page-rotation')}
                  <label className="flex min-h-[58px] items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
                    <span className="text-sm font-medium">{t('زاوية مخصصة', 'Custom rotation')}</span>
                    <span dir="ltr" className="flex items-center gap-2">
                      <input data-testid="input-page-rotation-custom" type="number" min="0" max="359.9" step="1"
                        value={rotationDraft} onChange={(event) => {
                          const value = Number(event.target.value);
                          if (Number.isFinite(value)) setRotationDraft(Math.max(0, Math.min(359.9, value)));
                        }}
                        onBlur={() => patch('rotation', rotationDraft)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') event.currentTarget.blur();
                          if (event.key === 'Escape') setRotationDraft(settings.rotation);
                        }}
                        className="h-10 w-24 rounded-lg border border-slate-300 bg-white px-3 text-center text-sm text-slate-900 outline-none focus:border-[hsl(var(--petrol))] focus:ring-2 focus:ring-[hsl(var(--petrol)/.18)]" />
                      <span aria-hidden="true" className="text-sm text-slate-500">°</span>
                    </span>
                  </label>
                  {toggle(t('حفظ التكبير وموضع القراءة عند تغيير حجم النافذة', 'Preserve zoom and reading position on resize'),
                    t('لكل مستند بصورة مستقلة.', 'Remembered separately for each document.'),
                    settings.preserveViewOnResize, (value) => patch('preserveViewOnResize', value), 'toggle-preserve-view-on-resize')}
                  <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">{t('يعرض ملء الشاشة صفحات PDF كلها متتابعة رأسيًا لتتمكن من التمرير خلال الملف كاملًا. وضع الملء يحافظ على نسبة الصفحات ويتيح تحريك الجزء المقصوص، بينما التمديد خيار يدوي منفصل. يُستعاد عرض القراءة السابق عند الخروج.', 'PDF fullscreen keeps every page in a continuous vertical flow so you can scroll through the whole document. Fill preserves page proportions and allows panning over cropped edges; Stretch is a separate manual choice. Your previous reading view is restored on exit.')}</p>
                  </div>
                </details>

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
          </ToolSettingsPanel>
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
