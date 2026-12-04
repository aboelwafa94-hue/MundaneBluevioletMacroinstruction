export const EXAM_CLOCK_KEY = 'aew:exam-clock:v1';
export const EXAM_CLOCK_EVENT = 'aew:exam-clock-change';

export interface ExamClockState {
  /** Absolute end timestamp in ms; the countdown survives hiding and in-app navigation. */
  endsAt: number | null;
  durationMinutes: number;
  warnBeforeMinutes: number;
  hidden: boolean;
}

export const DEFAULT_EXAM_CLOCK_STATE: ExamClockState = {
  endsAt: null,
  durationMinutes: 60,
  warnBeforeMinutes: 5,
  hidden: false,
};

const MIN_DURATION_MINUTES = 1;
const MAX_DURATION_MINUTES = 12 * 60;

function clampMinutes(value: unknown, fallback: number, max = MAX_DURATION_MINUTES): number {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(MIN_DURATION_MINUTES, parsed));
}

export function normalizeExamClockState(source: unknown): ExamClockState {
  const raw = (source && typeof source === 'object' ? source : {}) as Partial<ExamClockState>;
  const endsAt = typeof raw.endsAt === 'number' && Number.isFinite(raw.endsAt) && raw.endsAt > 0
    ? Math.round(raw.endsAt)
    : null;
  return {
    endsAt,
    durationMinutes: clampMinutes(raw.durationMinutes, DEFAULT_EXAM_CLOCK_STATE.durationMinutes),
    warnBeforeMinutes: Math.min(60, Math.max(0, typeof raw.warnBeforeMinutes === 'number' && Number.isFinite(raw.warnBeforeMinutes)
      ? Math.round(raw.warnBeforeMinutes)
      : DEFAULT_EXAM_CLOCK_STATE.warnBeforeMinutes)),
    hidden: raw.hidden === true,
  };
}

export function readExamClockState(storage: Storage = window.localStorage): ExamClockState {
  try {
    const saved = storage.getItem(EXAM_CLOCK_KEY);
    return normalizeExamClockState(saved ? JSON.parse(saved) : null);
  } catch {
    return { ...DEFAULT_EXAM_CLOCK_STATE };
  }
}

export function saveExamClockState(
  patch: Partial<ExamClockState>,
  storage: Storage = window.localStorage,
): ExamClockState {
  const next = normalizeExamClockState({ ...readExamClockState(storage), ...patch });
  try {
    storage.setItem(EXAM_CLOCK_KEY, JSON.stringify(next));
  } catch { /* Storage may be unavailable; the in-memory value still applies. */ }
  window.dispatchEvent(new Event(EXAM_CLOCK_EVENT));
  return next;
}

/** Start (or restart) the countdown from now. */
export function startExamClock(state: ExamClockState, now = Date.now()): ExamClockState {
  return { ...state, endsAt: now + state.durationMinutes * 60_000, hidden: false };
}

/** Start the countdown toward an explicit wall-clock end time. */
export function startExamClockUntil(state: ExamClockState, endsAt: number): ExamClockState {
  return { ...state, endsAt: Math.round(endsAt), hidden: false };
}

export function stopExamClock(state: ExamClockState): ExamClockState {
  return { ...state, endsAt: null, hidden: false };
}

export function examClockRemainingMs(endsAt: number | null, now = Date.now()): number {
  if (endsAt == null) return 0;
  return Math.max(0, endsAt - now);
}
