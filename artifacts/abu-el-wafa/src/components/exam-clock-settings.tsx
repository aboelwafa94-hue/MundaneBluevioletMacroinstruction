import { useEffect, useState } from 'react';
import {
  readExamClockState,
  saveExamClockState,
  startExamClock,
  startExamClockUntil,
  stopExamClock,
  examClockRemainingMs,
  EXAM_CLOCK_EVENT,
  EXAM_CLOCK_KEY,
  type ExamClockState,
} from '@/lib/exam-clock';

export function ExamClockSettingsCard() {
  const [state, setState] = useState<ExamClockState>(readExamClockState);
  const [durationDraft, setDurationDraft] = useState(String(readExamClockState().durationMinutes));
  const [endTimeDraft, setEndTimeDraft] = useState('');
  const isEnglish = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem('aew:settings') ?? '{}');
      return saved?.english === true || saved?.language === 'en';
    } catch { return false; }
  })();
  const t = (ar: string, en: string) => isEnglish ? en : ar;

  useEffect(() => {
    const refresh = () => setState(readExamClockState());
    const onStorage = (event: StorageEvent) => {
      if (event.key === EXAM_CLOCK_KEY) refresh();
    };
    window.addEventListener(EXAM_CLOCK_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EXAM_CLOCK_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (patch: Partial<ExamClockState>) => {
    setState(saveExamClockState(patch));
  };

  const running = state.endsAt != null;
  const fieldClass = 'min-h-11 rounded-lg border border-border bg-background px-3 text-sm text-foreground';

  const startByDuration = () => {
    const minutes = Number.parseInt(durationDraft, 10);
    if (!Number.isFinite(minutes) || minutes < 1) return;
    setState(saveExamClockState({ durationMinutes: minutes }));
    setState(saveExamClockState(startExamClock(readExamClockState())));
  };

  const startByEndTime = () => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(endTimeDraft.trim());
    if (!match) return;
    const target = new Date();
    target.setHours(Number(match[1]), Number(match[2]), 0, 0);
    if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);
    setState(saveExamClockState(startExamClockUntil(readExamClockState(), target.getTime())));
  };

  return (
    <div className="space-y-3" data-testid="exam-clock-settings">
      <p className="text-xs text-muted-foreground">
        {t(
          'ساعة كبيرة في منتصف الشاشة تعرض الوقت المتبقي للامتحان. العد التنازلي يستمر حتى عند إخفاء الساعة أو التنقل داخل التطبيق، وتبقى الساعة الصغيرة الهادئة متاحة كما هي.',
          'A large center-screen clock with the remaining exam time. The countdown keeps running while the clock is hidden or you navigate the app, and the small stealth clock stays available.',
        )}
      </p>
      {running && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[hsl(var(--gold))]/50 bg-secondary/40 px-3 py-2 text-sm">
          <span data-testid="exam-clock-settings-remaining" className="font-mono-num font-semibold">
            {t('متبقٍ الآن:', 'Remaining now:')} {Math.ceil(examClockRemainingMs(state.endsAt) / 60000)} {t('دقيقة', 'min')}
          </span>
          <div className="flex gap-2">
            <button type="button" data-testid="button-exam-clock-toggle-hidden"
              onClick={() => update({ hidden: !state.hidden })}
              className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-secondary">
              {state.hidden ? t('إظهار الساعة', 'Show clock') : t('إخفاء مؤقتًا', 'Hide temporarily')}
            </button>
            <button type="button" data-testid="button-exam-clock-stop"
              onClick={() => setState(saveExamClockState(stopExamClock(readExamClockState())))}
              className="rounded-md border border-destructive/50 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10">
              {t('إنهاء العد التنازلي', 'Stop countdown')}
            </button>
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="block text-xs font-semibold text-muted-foreground">{t('مدة الامتحان بالدقائق', 'Exam duration in minutes')}</span>
          <input type="number" min={1} max={720} inputMode="numeric"
            data-testid="input-exam-clock-duration" className={fieldClass + ' w-full'}
            value={durationDraft}
            onChange={(event) => setDurationDraft(event.target.value)}
            onBlur={() => {
              const minutes = Number.parseInt(durationDraft, 10);
              if (Number.isFinite(minutes) && minutes >= 1) update({ durationMinutes: minutes });
            }} />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-semibold text-muted-foreground">{t('التنبيه قبل النهاية (دقائق)', 'Warn before end (minutes)')}</span>
          <input type="number" min={0} max={60} inputMode="numeric"
            data-testid="input-exam-clock-warn" className={fieldClass + ' w-full'}
            value={state.warnBeforeMinutes}
            onChange={(event) => {
              const minutes = Number.parseInt(event.target.value, 10);
              if (Number.isFinite(minutes) && minutes >= 0) update({ warnBeforeMinutes: minutes });
            }} />
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-semibold text-muted-foreground">{t('أو حدد وقت الانتهاء', 'Or set an end time')}</span>
          <input type="time" data-testid="input-exam-clock-end-time" className={fieldClass + ' w-full'}
            value={endTimeDraft}
            onChange={(event) => setEndTimeDraft(event.target.value)} />
        </label>
        <div className="flex items-end gap-2">
          <button type="button" data-testid="button-exam-clock-start-duration" onClick={startByDuration}
            className="min-h-11 flex-1 rounded-lg bg-[hsl(var(--petrol))] px-3 text-sm font-semibold text-white hover:opacity-90">
            {t('بدء بالمدة', 'Start by duration')}
          </button>
          <button type="button" data-testid="button-exam-clock-start-end-time" onClick={startByEndTime}
            disabled={!endTimeDraft}
            className="min-h-11 flex-1 rounded-lg border border-[hsl(var(--petrol))] px-3 text-sm font-semibold text-[hsl(var(--petrol))] hover:bg-secondary disabled:opacity-50">
            {t('بدء حتى وقت الانتهاء', 'Start until end time')}
          </button>
        </div>
      </div>
    </div>
  );
}
