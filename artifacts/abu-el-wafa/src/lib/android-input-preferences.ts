import {
  TACT_GESTURE_ACTIONS,
  type TactGestureAction,
} from './tact-input-shortcuts';

export const ANDROID_INPUT_PREFERENCES_KEY = 'aew:android-input-preferences:v1';
export const ANDROID_INPUT_PREFERENCES_EVENT = 'aew:android-input-preferences-change';

export interface AndroidInputPreferences {
  fingerWritingEnabled: boolean;
  penDoubleTap: {
    enabled: boolean;
    action: TactGestureAction;
    windowMs: number;
  };
  multiTouchGestures: AndroidMultiTouchGestureSettings;
}

export type AndroidMultiTouchGestureId = 'twoFingerDoubleTap' | 'twoFingerTripleTap' | 'threeFingerTap';

export interface AndroidMultiTouchGestureBinding {
  enabled: boolean;
  action: TactGestureAction;
}

export interface AndroidMultiTouchGestureSettings {
  twoFingerDoubleTap: AndroidMultiTouchGestureBinding;
  twoFingerTripleTap: AndroidMultiTouchGestureBinding;
  threeFingerTap: AndroidMultiTouchGestureBinding;
  tapIntervalMs: number;
}

export interface AndroidPenTapSample {
  x: number;
  y: number;
  startedAt: number;
  endedAt: number;
}

export interface AndroidMultiTouchTapSample {
  fingerCount: number;
  x: number;
  y: number;
  startedAt: number;
  endedAt: number;
  moved: boolean;
}

export interface AndroidTwoFingerTapSequence {
  taps: 1 | 2;
  x: number;
  y: number;
  endedAt: number;
}

export const ANDROID_PEN_STROKE_START_THRESHOLD_PX = 8;
export const ANDROID_PEN_MOVE_BUFFER_LIMIT = 512;
export const ANDROID_MULTI_TOUCH_TAP_MOVE_TOLERANCE_PX = 12;
export const ANDROID_MULTI_TOUCH_TAP_MAX_DURATION_MS = 260;
export const ANDROID_MULTI_TOUCH_FINGER_JOIN_MS = 120;
export const ANDROID_MULTI_TOUCH_TAP_INTERVAL_MS = 340;
export const ANDROID_MULTI_TOUCH_TAP_POSITION_TOLERANCE_PX = 72;

export function shouldStartAndroidPenStroke(
  start: { x: number; y: number },
  current: { x: number; y: number },
  bufferedMoveCount: number,
): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) > ANDROID_PEN_STROKE_START_THRESHOLD_PX
    || bufferedMoveCount >= ANDROID_PEN_MOVE_BUFFER_LIMIT;
}

export function replayBufferedAndroidPenMoves<T>(moves: readonly T[], replay: (move: T) => void) {
  for (const move of moves) replay(move);
}

export const DEFAULT_ANDROID_INPUT_PREFERENCES: AndroidInputPreferences = {
  fingerWritingEnabled: false,
  penDoubleTap: {
    enabled: false,
    action: 'togglePenEraser',
    windowMs: 300,
  },
  multiTouchGestures: {
    twoFingerDoubleTap: { enabled: true, action: 'undo' },
    twoFingerTripleTap: { enabled: true, action: 'redo' },
    threeFingerTap: { enabled: true, action: 'fitPage' },
    tapIntervalMs: ANDROID_MULTI_TOUCH_TAP_INTERVAL_MS,
  },
};

const validActions = new Set<TactGestureAction>(TACT_GESTURE_ACTIONS.map(({ id }) => id));

export function normalizeAndroidInputPreferences(value: unknown): AndroidInputPreferences {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const rawTap = source.penDoubleTap && typeof source.penDoubleTap === 'object'
    ? source.penDoubleTap as Record<string, unknown>
    : {};
  const rawGestures = source.multiTouchGestures && typeof source.multiTouchGestures === 'object'
    ? source.multiTouchGestures as Record<string, unknown>
    : {};
  const normalizeGesture = (
    value: unknown,
    fallback: AndroidMultiTouchGestureBinding,
  ): AndroidMultiTouchGestureBinding => {
    const binding = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    return {
      enabled: typeof binding.enabled === 'boolean' ? binding.enabled : fallback.enabled,
      action: typeof binding.action === 'string' && validActions.has(binding.action as TactGestureAction)
        ? binding.action as TactGestureAction
        : fallback.action,
    };
  };
  const tapIntervalMs = Number(rawGestures.tapIntervalMs);
  const windowMs = Number(rawTap.windowMs);
  return {
    fingerWritingEnabled: source.fingerWritingEnabled === true,
    penDoubleTap: {
      enabled: rawTap.enabled === true,
      action: typeof rawTap.action === 'string' && validActions.has(rawTap.action as TactGestureAction)
        ? rawTap.action as TactGestureAction
        : DEFAULT_ANDROID_INPUT_PREFERENCES.penDoubleTap.action,
      windowMs: Number.isFinite(windowMs)
        ? Math.max(180, Math.min(500, Math.round(windowMs)))
        : DEFAULT_ANDROID_INPUT_PREFERENCES.penDoubleTap.windowMs,
    },
    multiTouchGestures: {
      twoFingerDoubleTap: normalizeGesture(
        rawGestures.twoFingerDoubleTap,
        DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.twoFingerDoubleTap,
      ),
      twoFingerTripleTap: normalizeGesture(
        rawGestures.twoFingerTripleTap,
        DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.twoFingerTripleTap,
      ),
      threeFingerTap: normalizeGesture(
        rawGestures.threeFingerTap,
        DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.threeFingerTap,
      ),
      tapIntervalMs: Number.isFinite(tapIntervalMs)
        ? Math.max(220, Math.min(500, Math.round(tapIntervalMs)))
        : DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures.tapIntervalMs,
    },
  };
}

export function shouldRecognizeAndroidMultiTouchTap(sample: AndroidMultiTouchTapSample): boolean {
  const duration = sample.endedAt - sample.startedAt;
  return (sample.fingerCount === 2 || sample.fingerCount === 3)
    && Number.isFinite(duration)
    && duration >= 0
    && duration <= ANDROID_MULTI_TOUCH_TAP_MAX_DURATION_MS
    && !sample.moved;
}

export function shouldJoinAndroidTwoFingerTapSequence(
  previous: AndroidTwoFingerTapSequence,
  current: AndroidMultiTouchTapSample,
  intervalMs: number,
): boolean {
  const interval = current.startedAt - previous.endedAt;
  return current.fingerCount === 2
    && interval >= 0
    && interval <= intervalMs
    && Math.hypot(current.x - previous.x, current.y - previous.y) <= ANDROID_MULTI_TOUCH_TAP_POSITION_TOLERANCE_PX;
}

export function getAndroidMultiTouchGestureAction(
  settings: AndroidMultiTouchGestureSettings,
  fingerCount: number,
  tapCount: number,
): TactGestureAction | null {
  const binding = fingerCount === 2 && tapCount === 2
    ? settings.twoFingerDoubleTap
    : fingerCount === 2 && tapCount === 3
      ? settings.twoFingerTripleTap
      : fingerCount === 3 && tapCount === 1
        ? settings.threeFingerTap
        : null;
  return binding?.enabled ? binding.action : null;
}

export function readAndroidInputPreferences(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): AndroidInputPreferences {
  try {
    const raw = storage?.getItem(ANDROID_INPUT_PREFERENCES_KEY);
    return normalizeAndroidInputPreferences(raw ? JSON.parse(raw) : DEFAULT_ANDROID_INPUT_PREFERENCES);
  } catch {
    return normalizeAndroidInputPreferences(DEFAULT_ANDROID_INPUT_PREFERENCES);
  }
}

export function writeAndroidInputPreferences(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  value: AndroidInputPreferences,
): void {
  try {
    storage?.setItem(ANDROID_INPUT_PREFERENCES_KEY, JSON.stringify(normalizeAndroidInputPreferences(value)));
  } catch {
    // Input preferences are optional; storage failures must not disrupt drawing.
  }
}

export function shouldRecognizeAndroidPenDoubleTap(
  enabled: boolean,
  windowMs: number,
  previous: AndroidPenTapSample | null,
  current: AndroidPenTapSample,
): boolean {
  if (!enabled || !previous) return false;
  const interval = current.startedAt - previous.endedAt;
  const maxTapDuration = Math.min(250, windowMs);
  return interval >= 0 && interval <= windowMs
    && previous.endedAt - previous.startedAt <= maxTapDuration
    && current.endedAt - current.startedAt <= maxTapDuration
    && Math.hypot(current.x - previous.x, current.y - previous.y) <= 24;
}
