import { useEffect, useState } from 'react';
import { AlertCircle, LoaderCircle, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToolSettingsPanel } from '@/components/tool-settings-panel';
import { Textarea } from '@/components/ui/textarea';
import { rasterizeHandwritingStrokes, recognizeHandwritingLocally } from '@/lib/handwriting-recognition';
import type { StrokeObj } from '@/lib/annotations';
import { useSettings } from '@/lib/settings';

interface Props {
  open: boolean;
  strokes: StrokeObj[];
  onOpenChange: (open: boolean) => void;
  onConfirm: (text: string) => boolean;
}

export function HandwritingConversionDialog({ open, strokes, onOpenChange, onConfirm }: Props) {
  const { t } = useSettings();
  const [text, setText] = useState('');
  const [inkPreview, setInkPreview] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [recognizing, setRecognizing] = useState(false);
  const [recognitionFailed, setRecognitionFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sourceSignature = strokes.map((stroke) => stroke.id).join('|');
  const changeOpen = (nextOpen: boolean) => {
    if (!nextOpen) {
      setInkPreview(null);
      setText('');
      setConfidence(null);
      setError(null);
    }
    onOpenChange(nextOpen);
  };

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let active = true;
    setText('');
    setInkPreview(null);
    setConfidence(null);
    setProgress(0);
    setRecognizing(true);
    setRecognitionFailed(false);
    setError(null);

    void (async () => {
      try {
        const { canvas } = rasterizeHandwritingStrokes(strokes);
        if (active) setInkPreview(canvas.toDataURL('image/png'));
        const result = await recognizeHandwritingLocally(
          canvas,
          (value) => { if (active) setProgress(value); },
          controller.signal,
        );
        if (!active) return;
        setText(result.text);
        setConfidence(result.confidence);
        setRecognitionFailed(!result.text);
      } catch (reason) {
        if (!active || controller.signal.aborted) return;
        setRecognitionFailed(true);
        console.error('Local handwriting recognition failed.', reason);
        setError(t('تعذر تشغيل التعرف المحلي؛ يمكنك كتابة النص يدويًا.', 'Local recognition could not start; you can type the text manually.'));
      } finally {
        if (active) setRecognizing(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
    // The stable ID signature avoids restarting OCR on unrelated parent renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sourceSignature, t]);

  const confirm = () => {
    const value = text.trim();
    if (!value) return;
    if (onConfirm(value)) changeOpen(false);
    else setError(t('تغير الحبر المحدد؛ أغلق النافذة وحدد الكتابة مرة أخرى.', 'The selected ink changed. Close this dialog and select the handwriting again.'));
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <ToolSettingsPanel asChild variant="dialog">
      <DialogContent data-testid="dialog-handwriting-review" dir="rtl" className="max-h-[calc(100dvh-24px)] w-[min(680px,calc(100vw-24px))] border-border bg-card text-card-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PenLine className="size-5 text-[hsl(var(--petrol))]" />
            {t('راجع النص قبل استبدال الحبر', 'Review text before replacing ink')}
          </DialogTitle>
          <DialogDescription>
            {t('التعرّف يعمل محليًا على هذا الجهاز. لن يتغير الحبر الأصلي حتى تضغط «استبدال مع الاحتفاظ بالأصل».', 'Recognition runs locally on this device. Original ink stays unchanged until you choose “Replace and keep original”.')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {inkPreview && (
            <figure className="space-y-1.5">
              <figcaption className="text-xs font-medium text-muted-foreground">{t('الحبر المحدد للمقارنة', 'Selected ink for comparison')}</figcaption>
              <div className="flex max-h-40 items-center justify-center overflow-x-hidden overflow-y-auto rounded-lg border border-border bg-white p-2">
                <img data-testid="image-handwriting-source-preview" src={inkPreview} alt={t('معاينة الحبر المحدد', 'Preview of selected ink')} className="max-h-36 max-w-full object-contain" />
              </div>
            </figure>
          )}
          {recognizing && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status" data-testid="text-handwriting-progress">
              <LoaderCircle className="size-4 animate-spin" />
              {t('جارٍ تجهيز التعرف المحلي…', 'Preparing local recognition…')}
              <div className="ms-auto h-2 w-24 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <div className="h-full bg-[hsl(var(--petrol))] transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            </div>
          )}

          {recognitionFailed && !recognizing && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-900 dark:text-amber-100" role="status">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                {error ?? t('لم ينتج التعرف نصًا واضحًا. يمكنك كتابة النص أو تصحيحه يدويًا؛ لن يُستبدل الحبر قبل التأكيد.', 'Recognition did not return clear text. Type or correct the result manually; ink will not be replaced until you confirm.')}
              </span>
            </div>
          )}

          <label htmlFor="handwriting-review-text" className="text-sm font-medium">
            {t('النص القابل للتعديل', 'Editable text')}
          </label>
          <Textarea
            id="handwriting-review-text"
            data-testid="input-handwriting-review-text"
            dir="auto"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('راجع النتيجة أو اكتب النص هنا…', 'Review the result or type the text here…')}
            className="min-h-36 resize-y text-base leading-relaxed"
          />

          {confidence !== null && (
            <p className="text-xs text-muted-foreground" data-testid="text-handwriting-confidence">
              {t(`مؤشر OCR: ${confidence}% — ليس نسبة دقة؛ راجع كل كلمة.`, `OCR confidence: ${confidence}% — not an accuracy score; review every word.`)}
            </p>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('الحبر الأصلي سيظل محفوظًا ويمكن استعادته أو التراجع عن التحويل. دقة التعرف على الخط العربي والإنجليزي والمختلط غير مثبتة.', 'Original ink remains stored and can be restored or brought back with Undo. Arabic, English, and mixed handwriting accuracy is not validated.')}
          </p>
        </div>

        <DialogFooter className="gap-2 sm:justify-start">
          <Button type="button" data-testid="button-confirm-handwriting-conversion" onClick={confirm} disabled={!text.trim()}>
            {t('استبدال مع الاحتفاظ بالأصل', 'Replace and keep original')}
          </Button>
          <Button type="button" variant="outline" onClick={() => changeOpen(false)}>
            {t('إلغاء', 'Cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
      </ToolSettingsPanel>
    </Dialog>
  );
}
