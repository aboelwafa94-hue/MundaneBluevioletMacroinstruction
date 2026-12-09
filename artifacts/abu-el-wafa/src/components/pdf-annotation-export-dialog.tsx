import { useEffect, useMemo, useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { parsePageSelection } from '@/lib/whiteboard-state';
import { useSettings } from '@/lib/settings';

export function PdfAnnotationExportDialog({
  open, onOpenChange, page, pageCount, busy, progress, onExport,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  page: number;
  pageCount: number;
  busy: boolean;
  progress: { done: number; total: number };
  onExport(pages: number[]): void;
}) {
  const { t } = useSettings();
  const [scope, setScope] = useState<'current' | 'selected' | 'all'>('current');
  const [selectedInput, setSelectedInput] = useState(String(page));
  useEffect(() => {
    if (open) {
      setScope('current');
      setSelectedInput(String(page));
    }
  }, [open, page]);
  const pages = useMemo(() => {
    if (scope === 'current') return [page];
    if (scope === 'all') return Array.from({ length: pageCount }, (_, index) => index + 1);
    return parsePageSelection(selectedInput, pageCount);
  }, [scope, page, pageCount, selectedInput]);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <ToolSettingsPanel asChild variant="dialog">
      <DialogContent data-testid="pdf-annotation-export-dialog" dir="rtl"
        className="theme-chrome w-[min(500px,calc(100vw-24px))] border-border bg-card text-card-foreground">
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2 font-display text-lg">
            <FileDown className="size-5 text-[hsl(var(--gold))]" />
            {t('تصدير PDF مع التعليقات', 'Export PDF with annotations')}
          </DialogTitle>
          <DialogDescription>
            {t('ينشئ نسخة مستقلة دون تعديل الملف الأصلي. صفحات النسخة المصدّرة مسطحة بصريًا للحفاظ على شكل التعليقات.', 'Creates a separate copy without modifying the source. Exported pages are flattened visually so annotations keep their appearance.')}
          </DialogDescription>
        </DialogHeader>
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t('الصفحات', 'Pages')}</h3>
          <div className="grid grid-cols-3 gap-2">
            {([
              ['current', t('الحالية', 'Current')],
              ['selected', t('صفحات محددة', 'Selected')],
              ['all', t('كل الصفحات', 'All')],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" data-testid={`pdf-annotation-export-scope-${value}`}
                aria-pressed={scope === value} onClick={() => setScope(value)}
                className={`min-h-10 rounded-lg border px-2 text-xs ${
                  scope === value ? 'border-[hsl(var(--gold))] bg-[hsl(var(--gold)/.12)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary'
                }`}>
                {label}
              </button>
            ))}
          </div>
          {scope === 'selected' && (
            <label className="block space-y-1.5 text-xs">
              <span>{t(`أرقام الصفحات من 1 إلى ${pageCount}، وافصل بينها بفاصلة أو نطاق`, `Page numbers from 1 to ${pageCount}; use commas or ranges`)}</span>
              <input data-testid="pdf-annotation-export-selected-pages" inputMode="numeric" data-numeric-keypad-mode="page-list" dir="ltr"
                value={selectedInput} onChange={(event) => setSelectedInput(event.currentTarget.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono-num text-sm outline-none focus:border-ring" />
            </label>
          )}
          <p data-testid="pdf-annotation-export-count" className="text-[11px] text-muted-foreground">
            {t(`سيتم تصدير ${pages.length} صفحة`, `${pages.length} page(s) will be exported`)}
          </p>
        </section>
        {busy && (
          <p role="status" data-testid="pdf-annotation-export-progress" className="text-xs text-muted-foreground">
            {t(`جارٍ تجهيز الصفحة ${progress.done} من ${progress.total}…`, `Rendering page ${progress.done} of ${progress.total}…`)}
          </p>
        )}
        <DialogFooter className="gap-2 sm:justify-start">
          <button type="button" data-testid="button-export-annotated-pdf" disabled={busy || pages.length === 0}
            onClick={() => onExport(pages)}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[hsl(var(--petrol))] px-4 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
            {busy ? t('جارٍ التصدير…', 'Exporting…') : t('حفظ نسخة PDF', 'Save PDF copy')}
          </button>
          <button type="button" onClick={() => onOpenChange(false)} disabled={busy}
            className="min-h-10 rounded-lg border border-border px-4 text-sm hover:bg-secondary disabled:opacity-50">
            {t('إلغاء', 'Cancel')}
          </button>
        </DialogFooter>
      </DialogContent>
      </ToolSettingsPanel>
    </Dialog>
  );
}
