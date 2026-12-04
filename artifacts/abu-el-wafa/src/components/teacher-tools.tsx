import { useEffect, useState } from 'react';
import { BookOpen, ClipboardCheck, Crop, EyeOff, Plus, Timer, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { validateExamQuestion } from '@/lib/teacher-tools.mjs';
import { useSettings } from '@/lib/settings';
import {
  EXAM_CLOCK_EVENT, examClockRemainingMs, readExamClockState, saveExamClockState,
  startExamClock, stopExamClock, type ExamClockState,
} from '@/lib/exam-clock';

/** Compact exam-clock controls for the teacher tools menu: start by duration, hide/show, stop. */
function ExamClockQuickPanel({ onStarted }: { onStarted: () => void }) {
  const { t } = useSettings();
  const [state, setState] = useState<ExamClockState>(readExamClockState);
  const [duration, setDuration] = useState(() => String(readExamClockState().durationMinutes));
  useEffect(() => {
    const refresh = () => setState(readExamClockState());
    window.addEventListener(EXAM_CLOCK_EVENT, refresh);
    return () => window.removeEventListener(EXAM_CLOCK_EVENT, refresh);
  }, []);
  const running = state.endsAt != null;
  const start = () => {
    const minutes = Number.parseInt(duration, 10);
    if (!Number.isFinite(minutes) || minutes < 1) return;
    saveExamClockState({ durationMinutes: minutes });
    setState(saveExamClockState(startExamClock(readExamClockState())));
    onStarted();
  };
  return (
    <div data-testid="teacher-exam-clock-panel" className="mx-1 mb-1 space-y-2 rounded-lg border border-border/70 bg-secondary/30 p-2.5">
      {running && (
        <p data-testid="teacher-exam-clock-remaining" className="font-mono-num text-xs font-semibold">
          {t('متبقٍ الآن:', 'Remaining now:')} {Math.ceil(examClockRemainingMs(state.endsAt) / 60000)} {t('دقيقة', 'min')}
        </p>
      )}
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 space-y-1">
          <span className="block text-[11px] font-semibold text-muted-foreground">{t('مدة الامتحان بالدقائق', 'Exam duration in minutes')}</span>
          <input type="number" min={1} max={720} inputMode="numeric" data-testid="teacher-exam-clock-duration"
            value={duration} onChange={(event) => setDuration(event.target.value)}
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" />
        </label>
        <button type="button" data-testid="teacher-exam-clock-start" onClick={start}
          className="h-10 shrink-0 rounded-lg bg-[hsl(var(--petrol))] px-4 text-xs font-semibold text-white hover:opacity-90">
          {running ? t('إعادة البدء', 'Restart') : t('ابدأ', 'Start')}
        </button>
      </div>
      {running && (
        <div className="flex gap-2">
          <button type="button" data-testid="teacher-exam-clock-toggle-hidden"
            onClick={() => setState(saveExamClockState({ hidden: !state.hidden }))}
            className="h-9 flex-1 rounded-md border border-border text-xs hover:bg-secondary">
            {state.hidden ? t('إظهار الساعة', 'Show clock') : t('إخفاء مؤقتًا', 'Hide temporarily')}
          </button>
          <button type="button" data-testid="teacher-exam-clock-stop"
            onClick={() => setState(saveExamClockState(stopExamClock(readExamClockState())))}
            className="h-9 flex-1 rounded-md border border-destructive/50 text-xs text-destructive hover:bg-destructive/10">
            {t('إنهاء العد التنازلي', 'Stop countdown')}
          </button>
        </div>
      )}
    </div>
  );
}

export type TeacherAction = 'crop' | 'cover' | 'exam';
export interface ExamQuestionDraft { question: string; options: string[]; correctIndex: number }

const ACTIONS: Array<{ id: TeacherAction; title: string; titleEn: string; detail: string; detailEn: string; Icon: typeof Crop }> = [
  { id: 'crop', title: 'قص السؤال إلى السبورة', titleEn: 'Crop question to whiteboard', detail: 'تحديد مستطيل أو رسم حر، ثم إدراج تلقائي كصورة', detailEn: 'Select a rectangle or freehand region; insert it as an image.', Icon: Crop },
  { id: 'cover', title: 'إخفاء الحل', titleEn: 'Hide solution', detail: 'إضافة غطاء مستقل قابل للإظهار والإخفاء', detailEn: 'Add an independent cover that can be shown or hidden.', Icon: EyeOff },
  { id: 'exam', title: 'إنشاء سؤال تفاعلي', titleEn: 'Create interactive question', detail: 'أدخل الاختيارات وحدد الإجابة الصحيحة يدويًا', detailEn: 'Enter choices and mark the correct answer manually.', Icon: ClipboardCheck },
];

export function TeacherToolsMenu({ open, fullscreen, pdfActionsAvailable, onClose, onSelect, onOpenScientificLibrary }: {
  open: boolean; fullscreen: boolean; pdfActionsAvailable: boolean; onClose: () => void;
  onSelect: (action: TeacherAction) => void; onOpenScientificLibrary: () => void;
}) {
  const { t } = useSettings();
  const [examClockOpen, setExamClockOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <button type="button" aria-label={t('إغلاق أدوات المعلم', 'Close teaching tools')} data-testid="teacher-tools-outside-close"
        onClick={onClose} className="fixed inset-0 z-[70] cursor-default bg-transparent" />
      <div data-testid="teacher-tools-menu" data-pdf-actions-available={pdfActionsAvailable ? 'true' : 'false'}
        dir="rtl" role="menu" aria-label={t('أدوات المعلم', 'Teaching tools')}
        className={`fixed z-[71] w-[min(340px,calc(100vw-1.5rem))] rounded-xl border border-border/80 bg-card p-2 shadow-2xl ${fullscreen ? 'end-3 top-14' : 'end-3 top-14'}`}>
        <div className="flex items-center justify-between px-2 pb-1.5">
          <p className="text-sm font-bold">{t('أدوات المعلم', 'Teaching tools')}</p>
          <button type="button" aria-label={t('إغلاق', 'Close')} onClick={onClose} className="grid size-7 place-items-center rounded-md hover:bg-secondary"><X className="size-4" /></button>
        </div>
        {ACTIONS.map(({ id, title, titleEn, detail, detailEn, Icon }) => (
          <button key={id} type="button" role="menuitem" data-testid={`teacher-tool-${id}`}
            disabled={!pdfActionsAvailable}
            title={!pdfActionsAvailable ? t('متاحة داخل ملف PDF فقط', 'Available inside a PDF only') : undefined}
            onClick={() => onSelect(id)}
            className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:hover:bg-transparent">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-secondary text-foreground"><Icon className="size-4" /></span>
            <span className="min-w-0"><span className="block text-xs font-semibold">{t(title, titleEn)}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-foreground/75">
                {pdfActionsAvailable ? t(detail, detailEn) : t('متاحة داخل ملف PDF فقط.', 'Available inside a PDF only.')}
              </span>
            </span>
          </button>
        ))}
        <button type="button" role="menuitem" data-testid="teacher-tool-exam-clock" aria-expanded={examClockOpen}
          onClick={() => setExamClockOpen((value) => !value)}
          className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-secondary text-foreground"><Timer className="size-4" /></span>
          <span className="min-w-0"><span className="block text-xs font-semibold">{t('ساعة الامتحان', 'Exam clock')}</span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-foreground/75">{t('ابدأ العد التنازلي أو أوقفه أو أخفِه دون فتح الإعدادات.', 'Start, stop or hide the countdown without opening settings.')}</span>
          </span>
        </button>
        {examClockOpen && <ExamClockQuickPanel onStarted={onClose} />}
        <button type="button" role="menuitem" data-testid="teacher-tool-scientific-library"
          onClick={() => { onClose(); onOpenScientificLibrary(); }}
          className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-secondary text-foreground"><BookOpen className="size-4" /></span>
          <span className="min-w-0"><span className="block text-xs font-semibold">{t('المكتبة العلمية', 'Scientific library')}</span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-foreground/75">{t('رسوم تعليمية جاهزة في الأحياء والفيزياء والجيولوجيا والرياضيات وغيرها.', 'Ready-to-use diagrams for biology, physics, geology, mathematics, and more.')}</span></span>
        </button>
      </div>
    </>
  );
}

export function ExamQuestionDialog({ open, onOpenChange, onSave }: {
  open: boolean; onOpenChange: (open: boolean) => void; onSave: (draft: ExamQuestionDraft) => void;
}) {
  const { t } = useSettings();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setQuestion(''); setOptions(['', '', '', '']); setCorrectIndex(null); setError(''); }
  }, [open]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const valid = validateExamQuestion(question, options, correctIndex ?? -1);
    if (!valid.ok) {
      const messages: Record<string, string> = {
        'question-required': t('اكتب نص السؤال أولًا.', 'Enter a question first.'),
        'two-options-required': t('أضف اختيارين على الأقل.', 'Add at least two choices.'),
        'correct-answer-required': t('حدد الاختيار الصحيح يدويًا.', 'Mark the correct choice.'),
      };
      setError(messages[valid.error] ?? t('راجع بيانات السؤال.', 'Review the question details.'));
      return;
    }
    onSave(valid);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="dialog-create-exam-question" dir="rtl" className="max-h-[88dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{t('إنشاء سؤال تفاعلي', 'Create interactive question')}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <p className="text-xs leading-relaxed text-muted-foreground">{t('أدخل السؤال والاختيارات يدويًا وحدد الإجابة الصحيحة. تظهر الإجابة مخفية حتى تضغط «إظهار الإجابة».', 'Enter the question and choices manually, then mark the correct answer. It stays hidden until you reveal it.')}</p>
          <label className="block space-y-1.5 text-xs font-medium">
            <span>{t('السؤال', 'Question')}</span>
            <textarea data-testid="input-exam-question" value={question} onChange={(event) => setQuestion(event.target.value)} rows={3} dir="auto" required
              className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring" />
          </label>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-xs font-semibold">{t('الاختيارات — اختر الإجابة الصحيحة', 'Choices — select the correct answer')}</legend>
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <input type="radio" name="exam-correct-answer" aria-label={t(`تحديد الاختيار ${index + 1} إجابة صحيحة`, `Mark choice ${index + 1} correct`)}
                  checked={correctIndex === index} onChange={() => setCorrectIndex(index)} className="accent-[hsl(var(--petrol))]" />
                <input data-testid={`input-exam-option-${index + 1}`} value={option} onChange={(event) => setOptions((current) => current.map((item, i) => i === index ? event.target.value : item))}
                  placeholder={t(`الاختيار ${index + 1}`, `Choice ${index + 1}`)} dir="auto" className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring" />
                {options.length > 2 && <button type="button" aria-label={t(`حذف الاختيار ${index + 1}`, `Remove choice ${index + 1}`)}
                  onClick={() => { setOptions((current) => current.filter((_, i) => i !== index)); setCorrectIndex((current) => current === index ? null : current != null && current > index ? current - 1 : current); }}
                  className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><X className="size-4" /></button>}
              </div>
            ))}
            {options.length < 6 && <button type="button" data-testid="button-add-exam-option" onClick={() => setOptions((current) => [...current, ''])}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-[hsl(var(--petrol))] hover:bg-secondary"><Plus className="size-3.5" />{t('إضافة اختيار', 'Add choice')}</button>}
          </fieldset>
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-secondary">{t('إلغاء', 'Cancel')}</button>
            <button type="submit" data-testid="button-save-exam-question" className="rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90">{t('إضافة للسؤال الحالي', 'Add to current page')}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
