import {
  AlertTriangle,
  ArrowDownToLine,
  Eye,
  EyeOff,
  FileDown,
  LoaderCircle,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

export interface PptxDocumentActionsProps {
  t: (ar: string, en: string) => string;
  currentSlide: number;
  slideCount: number;
  annotationsVisible: boolean;
  onToggleAnnotations: () => void;
  hasRecoverySnapshot: boolean;
  onRestoreAnnotations: () => void;
  exportBusy: null | 'pdf' | 'pptx';
  onExportPdf: () => void;
  onExportPptx: () => void;
  onClearSlide: () => void;
  onClearAll: () => void;
}

function BilingualLabel({ ar, en }: { ar: string; en: string }) {
  return (
    <span className="flex min-w-0 flex-col items-start leading-tight">
      <span>{ar}</span>
      <span dir="ltr" className="text-[10px] font-normal opacity-70">{en}</span>
    </span>
  );
}

export function PptxDocumentActions({
  t,
  currentSlide,
  slideCount,
  annotationsVisible,
  onToggleAnnotations,
  hasRecoverySnapshot,
  onRestoreAnnotations,
  exportBusy,
  onExportPdf,
  onExportPptx,
  onClearSlide,
  onClearAll,
}: PptxDocumentActionsProps) {
  const busy = exportBusy !== null;
  const exportLabel = (kind: 'pdf' | 'pptx', ar: string, en: string) =>
    exportBusy === kind ? t('جارٍ التصدير…', 'Exporting…') : t(ar, en);

  return (
    <section
      dir="rtl"
      aria-label={t('إجراءات العرض التقديمي', 'Presentation actions')}
      data-testid="pptx-document-actions"
      className="w-full max-w-sm rounded-2xl border border-border bg-card/95 p-3 text-card-foreground shadow-lg backdrop-blur-sm sm:p-4"
    >
      <header className="mb-3 flex items-center justify-between gap-3 border-b border-border/80 pb-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">
            {t('ملف عرض تقديمي', 'PRESENTATION FILE')}
          </p>
          <p className="mt-1 text-sm font-medium">
            {t('الشريحة', 'Slide')}{' '}
            <span className="font-mono-num text-gold-contrast" data-testid="text-pptx-slide-position">
              {currentSlide} / {slideCount}
            </span>
          </p>
        </div>
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[hsl(var(--petrol)/0.14)] text-[hsl(var(--petrol))]" aria-hidden="true">
          <FileDown className="size-[18px]" />
        </span>
      </header>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('تصدير الملف', 'Export document')}>
        <Button
          type="button"
          data-testid="button-export-pptx"
          onClick={onExportPptx}
          disabled={busy}
          aria-busy={exportBusy === 'pptx'}
          className="h-auto min-h-12 justify-start gap-2.5 whitespace-normal bg-primary px-3 py-2 text-start text-primary-foreground hover:bg-primary/90"
        >
          {exportBusy === 'pptx' ? <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" /> : <ArrowDownToLine className="size-4 shrink-0" aria-hidden="true" />}
          <BilingualLabel ar={exportLabel('pptx', 'تصدير PPTX', 'Export PPTX')} en={exportBusy === 'pptx' ? '' : 'PowerPoint'} />
        </Button>
        <Button
          type="button"
          variant="secondary"
          data-testid="button-export-pdf"
          onClick={onExportPdf}
          disabled={busy}
          aria-busy={exportBusy === 'pdf'}
          className="h-auto min-h-12 justify-start gap-2.5 whitespace-normal px-3 py-2 text-start"
        >
          {exportBusy === 'pdf' ? <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" /> : <FileDown className="size-4 shrink-0" aria-hidden="true" />}
          <BilingualLabel ar={exportLabel('pdf', 'تصدير PDF', 'Export PDF')} en={exportBusy === 'pdf' ? '' : 'Portable document'} />
        </Button>
      </div>

      <div className="mt-3 grid gap-2">
        <Button
          type="button"
          variant="outline"
          data-testid="button-toggle-pptx-annotations"
          onClick={onToggleAnnotations}
          aria-pressed={annotationsVisible}
          className="h-auto min-h-11 justify-start gap-2.5 whitespace-normal px-3 py-2 text-start"
        >
          {annotationsVisible ? <Eye className="size-4 shrink-0 text-[hsl(var(--petrol))]" aria-hidden="true" /> : <EyeOff className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
          <BilingualLabel
            ar={annotationsVisible ? 'إخفاء التعليقات' : 'إظهار التعليقات'}
            en={annotationsVisible ? 'Hide annotations' : 'Show annotations'}
          />
        </Button>

        {hasRecoverySnapshot && (
          <Button
            type="button"
            variant="outline"
            data-testid="button-restore-pptx-annotations"
            onClick={onRestoreAnnotations}
            className="h-auto min-h-11 justify-start gap-2.5 whitespace-normal border-[hsl(var(--gold)/0.45)] px-3 py-2 text-start"
          >
            <RotateCcw className="size-4 shrink-0 text-gold-contrast" aria-hidden="true" />
            <BilingualLabel ar="استعادة التعليقات" en="Restore annotations" />
          </Button>
        )}
      </div>

      <div className="my-3 border-t border-border/80" />

      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('مسح التعليقات', 'Clear annotations')}>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              data-testid="button-clear-pptx-slide"
              className="h-auto min-h-11 justify-start gap-2 whitespace-normal px-2.5 py-2 text-start text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4 shrink-0" aria-hidden="true" />
              <BilingualLabel ar="مسح الشريحة" en="Clear slide" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent dir="rtl">
            <AlertDialogHeader>
              <AlertDialogTitle>{t('مسح تعليقات هذه الشريحة؟', 'Clear annotations on this slide?')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('سيتم حذف التعليقات من الشريحة الحالية فقط.', 'Only annotations on the current slide will be removed.')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('إلغاء', 'Cancel')}</AlertDialogCancel>
              <AlertDialogAction
                onClick={onClearSlide}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {t('مسح الشريحة', 'Clear slide')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              data-testid="button-clear-pptx-all"
              className="h-auto min-h-11 justify-start gap-2 whitespace-normal px-2.5 py-2 text-start text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4 shrink-0" aria-hidden="true" />
              <BilingualLabel ar="مسح الكل" en="Clear all" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent dir="rtl">
            <AlertDialogHeader>
              <AlertDialogTitle>{t('مسح كل التعليقات؟', 'Clear all annotations?')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('ستُنقل التعليقات من كل الشرائح إلى نسخة استعادة محلية، ويمكن إرجاعها من هذه اللوحة.', 'Annotations on every slide will be moved to a local recovery snapshot. You can restore them from this panel.')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('إلغاء', 'Cancel')}</AlertDialogCancel>
              <AlertDialogAction
                onClick={onClearAll}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {t('مسح الكل', 'Clear all')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <aside className="mt-3 rounded-xl border border-[hsl(var(--gold)/0.25)] bg-[hsl(var(--gold)/0.07)] p-3" aria-label={t('ملاحظات توافق PPTX', 'PPTX compatibility notes')}>
        <p className="flex items-center gap-2 text-xs font-semibold text-gold-contrast">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          {t('ملاحظات التوافق', 'Compatibility notes')}
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {t(
            'تعمل انتقالات الشرائح عند التنقل بينها. حركات العناصر داخل الشريحة وبعض عناصر PPTX المتقدمة قد لا تظهر.',
            'Slide transitions play when navigating. In-slide object animations and some advanced PPTX elements may not render.',
          )}
        </p>
      </aside>

      <span className="sr-only" aria-live="polite" data-testid="status-pptx-export">
        {exportBusy === 'pptx' ? t('جارٍ تصدير PPTX', 'Exporting PPTX') : exportBusy === 'pdf' ? t('جارٍ تصدير PDF', 'Exporting PDF') : ''}
      </span>
    </section>
  );
}
