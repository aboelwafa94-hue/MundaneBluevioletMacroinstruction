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
}

export interface AndroidPenTapSample {
  x: number;
  y: number;
  startedAt: number;
  endedAt: number;
}

export const DEFAULT_ANDROID_INPUT_PREFERENCES: AndroidInputPreferences = {
  fingerWritingEnabled: false,
  penDoubleTap: {
    enabled: false,
    action: 'togglePenEraser',
    windowMs: 300,
  },
};

const validActions = new Set<TactGestureAction>(TACT_GESTURE_ACTIONS.map(({ id }) => id));

export function normalizeAndroidInputPreferences(value: unknown): AndroidInputPreferences {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const rawTap = source.penDoubleTap && typeof source.penDoubleTap === 'object'
    ? source.penDoubleTap as Record<string, unknown>
    : {};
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
  };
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
