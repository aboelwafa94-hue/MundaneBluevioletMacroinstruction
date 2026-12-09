import { useEffect, useMemo, useState } from 'react';
import { FileDown, Image, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { parsePageSelection } from '@/lib/whiteboard-state';
import { useSettings } from '@/lib/settings';

export type WhiteboardExportFormat = 'pdf' | 'png' | 'jpg';

export function WhiteboardExportDialog({
  open, onOpenChange, page, pageCount, busy, onExport,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  page: number;
  pageCount: number;
  busy: boolean;
  onExport(format: WhiteboardExportFormat, pages: number[]): void;
}) {
  const { t } = useSettings();
  const [scope, setScope] = useState<'current' | 'selected' | 'all'>('current');
  const [selectedInput, setSelectedInput] = useState(String(page));
  const [format, setFormat] = useState<WhiteboardExportFormat>('pdf');
  useEffect(() => {
    if (open) {
      setScope('current');
      setSelectedInput(String(page));
      setFormat('pdf');
    }
  }, [open, page]);
  const pages = useMemo(() => {
    if (scope === 'current') return [page];
    if (scope === 'all') return Array.from({ length: pageCount }, (_, index) => index + 1);
    return parsePageSelection(selectedInput, pageCount);
  }, [scope, page, pageCount, selectedInput]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ToolSettingsPanel asChild variant="dialog">
      <DialogContent data-testid="whiteboard-export-dialog" dir="rtl"
        className="theme-chrome w-[min(520px,calc(100vw-24px))] border-border bg-card text-card-foreground">
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2 font-display text-lg">
            <FileDown className="size-5 text-[hsl(var(--gold))]" />
            {t('تصدير السبورة', 'Export whiteboard')}
          </DialogTitle>
          <DialogDescription>
            {t('ينشئ نسخة محلية ويُبقي مشروع السبورة وتعليقاته قابلين للتعديل.', 'Creates a local copy while keeping the editable whiteboard project and annotations intact.')}
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t('الصفحات', 'Pages')}</h3>
          <div className="grid grid-cols-3 gap-2">
            {([
              ['current', t('الحالية', 'Current')],
              ['selected', t('صفحات محددة', 'Selected pages')],
              ['all', t('كل الصفحات', 'All pages')],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" data-testid={`whiteboard-export-scope-${value}`}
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
              <span>{t(`أرقام الصفحات من 1 إلى ${pageCount}، افصل بينها بفاصلة`, `Page numbers from 1 to ${pageCount}, separated by commas`)}</span>
              <input data-testid="whiteboard-export-selected-pages" inputMode="numeric" data-numeric-keypad-mode="page-list" dir="ltr"
                value={selectedInput} onChange={(event) => setSelectedInput(event.currentTarget.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono-num text-sm outline-none focus:border-ring" />
            </label>
          )}
          <p data-testid="whiteboard-export-page-count" className="text-[11px] text-muted-foreground">
            {t(`سيتم تصدير ${pages.length} صفحة`, `${pages.length} page(s) will be exported`)}
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t('صيغة الملف', 'File format')}</h3>
          <div className="grid grid-cols-3 gap-2">
            {([
              ['pdf', 'PDF'],
              ['png', 'PNG'],
              ['jpg', 'JPG'],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" data-testid={`whiteboard-export-format-${value}`}
                aria-pressed={format === value} onClick={() => setFormat(value)}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs ${
                  format === value ? 'border-[hsl(var(--petrol))] bg-[hsl(var(--petrol)/.14)] text-foreground' : 'border-border text-muted-foreground hover:bg-secondary'
                }`}>
                {value === 'pdf' ? <FileDown className="size-3.5" /> : <Image className="size-3.5" />}
                {label}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {t('يُحفظ الملف على الجهاز دون اتصال. عند اختيار عدة صور تُجمع في ZIP واحد لتجنب حظر التنزيلات المتعددة.', 'Files are created offline. Multiple images are bundled in one ZIP to avoid browser download blocking.')}
          </p>
        </section>

        <DialogFooter className="gap-2 sm:justify-start">
          <button type="button" data-testid="button-export-whiteboard" disabled={busy || pages.length === 0}
            onClick={() => onExport(format, pages)}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[hsl(var(--petrol))] px-4 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
            {busy ? t('جارٍ التصدير…', 'Exporting…') : t('تصدير إلى الجهاز', 'Export to device')}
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
