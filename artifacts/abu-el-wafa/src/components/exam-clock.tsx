import { useEffect, useRef, useState } from 'react';
import {
  examClockRemainingMs,
  readExamClockState,
  saveExamClockState,
  EXAM_CLOCK_EVENT,
  EXAM_CLOCK_KEY,
  type ExamClockState,
} from '@/lib/exam-clock';

function formatRemaining(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const two = (value: number) => String(value).padStart(2, '0');
  return hours > 0
    ? `${hours}:${two(minutes)}:${two(seconds)}`
    : `${two(minutes)}:${two(seconds)}`;
}

/**
 * Large center-screen exam countdown. The target is an absolute timestamp, so
 * hiding the clock or navigating inside the app never disturbs the countdown.
 * A calm amber ring appears when the end is near; the whole overlay is
 * pointer-events:none except its small hide/restore controls.
 */
export function ExamClock() {
  const [state, setState] = useState<ExamClockState>(readExamClockState);
  const [now, setNow] = useState(() => Date.now());
  const stateRef = useRef(state);
  stateRef.current = state;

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

  const running = state.endsAt != null;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [running]);

  if (!running) return null;

  const remaining = examClockRemainingMs(state.endsAt, now);
  const finished = remaining <= 0;
  const warning = !finished && remaining <= state.warnBeforeMinutes * 60_000;

  if (state.hidden && !finished) {
    return (
      <button
        type="button"
        data-testid="exam-clock-restore"
        onClick={() => setState(saveExamClockState({ hidden: false }))}
        className="fixed bottom-3 left-1/2 z-[80] -translate-x-1/2 rounded-full border border-border/40 bg-background/60 px-3 py-1 font-mono-num text-xs text-foreground/75 shadow-sm backdrop-blur-sm"
        aria-label="إظهار ساعة الامتحان"
      >
        {formatRemaining(remaining)}
      </button>
    );
  }

  return (
    <div
      data-testid="exam-clock"
      data-state={finished ? 'finished' : warning ? 'warning' : 'running'}
      className="pointer-events-none fixed inset-0 z-[75] flex items-center justify-center"
      aria-hidden="true"
    >
      <div className={`rounded-3xl border px-10 py-6 text-center shadow-lg backdrop-blur-md transition-colors duration-700 ${
        finished
          ? 'border-destructive/50 bg-background/70'
          : warning
            ? 'border-[hsl(var(--gold))]/60 bg-background/60'
            : 'border-border/30 bg-background/45'
      }`}>
        <div data-testid="exam-clock-remaining" className={`font-mono-num text-6xl font-bold tabular-nums tracking-wide ${
          finished ? 'text-destructive' : warning ? 'text-[hsl(var(--gold))]' : 'text-foreground/90'
        }`}>
          {formatRemaining(remaining)}
        </div>
        <div className="mt-1 text-xs text-muted-foreground">
          {finished ? 'انتهى وقت الامتحان' : warning ? 'اقترب انتهاء الوقت' : 'الوقت المتبقي للامتحان'}
        </div>
        <button
          type="button"
          data-testid="exam-clock-hide"
          onClick={() => setState(saveExamClockState({ hidden: true }))}
          className="pointer-events-auto mt-3 rounded-md border border-border/40 bg-secondary/60 px-3 py-1 text-[11px] text-foreground/80 hover:bg-secondary"
        >
          إخفاء مؤقتًا
        </button>
      </div>
    </div>
  );
}
