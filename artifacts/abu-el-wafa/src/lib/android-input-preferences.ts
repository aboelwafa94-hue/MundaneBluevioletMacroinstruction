import {
  SCREEN_TOUCH_GESTURE_ACTIONS,
  TACT_GESTURE_ACTIONS,
  TACT_GESTURE_MOVE_TOLERANCE_PX,
  TACT_TEMPORARY_TOOL_ACTIONS,
  type TactGestureAction,
} from './tact-input-shortcuts';

export const ANDROID_INPUT_PREFERENCES_KEY = 'aew:android-input-preferences:v1';
export const ANDROID_INPUT_PREFERENCES_EVENT = 'aew:android-input-preferences-change';
export const WINDOWS_SCREEN_TOUCH_GESTURES_KEY = 'aew:windows-screen-touch-gestures:v1';
export const WINDOWS_SCREEN_TOUCH_GESTURES_EVENT = 'aew:windows-screen-touch-gestures-change';

export interface AndroidInputPreferences {
  fingerWritingEnabled: boolean;
  fingerOnlyEnabled: boolean;
  penDoubleTap: {
    enabled: boolean;
    action: TactGestureAction;
    windowMs: number;
  };
  /** Double-tap on the pen BODY (Huawei M-Pencil key 718 / BUTTON_DOUBLE_PRESSED), reported by the native layer. */
  penBodyDoubleTap: {
    enabled: boolean;
    action: TactGestureAction;
  };
  fingerLongPress: {
    enabled: boolean;
    action: TactGestureAction;
  };
  multiTouchGestures: AndroidMultiTouchGestureSettings;
}

export type AndroidInputMode = 'pen-only' | 'pen-and-finger' | 'finger-only';

export function androidInputModeFromPreferences(preferences: Pick<AndroidInputPreferences, 'fingerWritingEnabled' | 'fingerOnlyEnabled'>): AndroidInputMode {
  if (preferences.fingerOnlyEnabled) return 'finger-only';
  return preferences.fingerWritingEnabled ? 'pen-and-finger' : 'pen-only';
}

export function nextAndroidInputMode(mode: AndroidInputMode): AndroidInputMode {
  return mode === 'pen-only' ? 'pen-and-finger' : mode === 'pen-and-finger' ? 'finger-only' : 'pen-only';
}

export type ScreenTouchGestureId =
  | 'oneFingerDoubleTap' | 'oneFingerTripleTap'
  | 'twoFingerTap' | 'twoFingerDoubleTap' | 'twoFingerTripleTap'
  | 'threeFingerTap' | 'threeFingerDoubleTap' | 'threeFingerTripleTap';

export interface ScreenTouchGestureBinding {
  enabled: boolean;
  action: TactGestureAction;
}

export interface ScreenTouchGestureSettings {
  oneFingerDoubleTap: ScreenTouchGestureBinding;
  oneFingerTripleTap: ScreenTouchGestureBinding;
  twoFingerTap: ScreenTouchGestureBinding;
  twoFingerDoubleTap: ScreenTouchGestureBinding;
  twoFingerTripleTap: ScreenTouchGestureBinding;
  threeFingerTap: ScreenTouchGestureBinding;
  threeFingerDoubleTap: ScreenTouchGestureBinding;
  threeFingerTripleTap: ScreenTouchGestureBinding;
  tapIntervalMs: number;
}

export type AndroidMultiTouchGestureId = ScreenTouchGestureId;
export type AndroidMultiTouchGestureBinding = ScreenTouchGestureBinding;
export type AndroidMultiTouchGestureSettings = ScreenTouchGestureSettings;
export type ScreenTouchGesturePatch = Partial<{
  [K in ScreenTouchGestureId]: Partial<ScreenTouchGestureBinding>;
}> & { tapIntervalMs?: number };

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

export interface AndroidMultiTouchTapSequence {
  fingerCount: 1 | 2 | 3;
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
export const ANDROID_STYLUS_CAPTURE_RECOVERY_MS = 180;

export function shouldDeferAndroidStylusGuardRelease(
  pointerType: string,
  eventType: string,
  androidAutoRouting: boolean,
): boolean {
  return androidAutoRouting && pointerType === 'pen' && eventType === 'lostpointercapture';
}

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
  fingerOnlyEnabled: false,
  penDoubleTap: {
    enabled: false,
    action: 'togglePenEraser',
    windowMs: 300,
  },
  penBodyDoubleTap: { enabled: true, action: 'togglePenEraser' },
  fingerLongPress: { enabled: false, action: 'togglePenEraser' },
  multiTouchGestures: {
    oneFingerDoubleTap: { enabled: false, action: 'undo' },
    oneFingerTripleTap: { enabled: false, action: 'redo' },
    twoFingerTap: { enabled: false, action: 'togglePenEraser' },
    twoFingerDoubleTap: { enabled: true, action: 'undo' },
    twoFingerTripleTap: { enabled: true, action: 'redo' },
    threeFingerTap: { enabled: true, action: 'fitPage' },
    threeFingerDoubleTap: { enabled: false, action: 'undo' },
    threeFingerTripleTap: { enabled: false, action: 'redo' },
    tapIntervalMs: ANDROID_MULTI_TOUCH_TAP_INTERVAL_MS,
  },
};

// Windows touch shortcuts use an independent preference key and start disabled.
export const DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES: ScreenTouchGestureSettings = {
  oneFingerDoubleTap: { enabled: false, action: 'undo' },
  oneFingerTripleTap: { enabled: false, action: 'redo' },
  twoFingerTap: { enabled: false, action: 'togglePenEraser' },
  twoFingerDoubleTap: { enabled: false, action: 'undo' },
  twoFingerTripleTap: { enabled: false, action: 'redo' },
  threeFingerTap: { enabled: false, action: 'fitPage' },
  threeFingerDoubleTap: { enabled: false, action: 'undo' },
  threeFingerTripleTap: { enabled: false, action: 'redo' },
  tapIntervalMs: ANDROID_MULTI_TOUCH_TAP_INTERVAL_MS,
};

const validTactActions = new Set<TactGestureAction>(TACT_GESTURE_ACTIONS.map(({ id }) => id));
const validScreenTouchActions = new Set<TactGestureAction>(SCREEN_TOUCH_GESTURE_ACTIONS.map(({ id }) => id));

export function normalizeScreenTouchGestureSettings(
  value: unknown,
  fallback: ScreenTouchGestureSettings,
): ScreenTouchGestureSettings {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const normalizeGesture = (
    bindingValue: unknown,
    defaultBinding: ScreenTouchGestureBinding,
  ): ScreenTouchGestureBinding => {
    const binding = bindingValue && typeof bindingValue === 'object'
      ? bindingValue as Record<string, unknown>
      : {};
    return {
      enabled: typeof binding.enabled === 'boolean' ? binding.enabled : defaultBinding.enabled,
      action: typeof binding.action === 'string' && validScreenTouchActions.has(binding.action as TactGestureAction)
        ? binding.action as TactGestureAction
        : defaultBinding.action,
    };
  };
  const tapIntervalMs = Number(source.tapIntervalMs);
  return {
    oneFingerDoubleTap: normalizeGesture(source.oneFingerDoubleTap, fallback.oneFingerDoubleTap),
    oneFingerTripleTap: normalizeGesture(source.oneFingerTripleTap, fallback.oneFingerTripleTap),
    twoFingerTap: normalizeGesture(source.twoFingerTap, fallback.twoFingerTap),
    twoFingerDoubleTap: normalizeGesture(source.twoFingerDoubleTap, fallback.twoFingerDoubleTap),
    twoFingerTripleTap: normalizeGesture(source.twoFingerTripleTap, fallback.twoFingerTripleTap),
    threeFingerTap: normalizeGesture(source.threeFingerTap, fallback.threeFingerTap),
    threeFingerDoubleTap: normalizeGesture(source.threeFingerDoubleTap, fallback.threeFingerDoubleTap),
    threeFingerTripleTap: normalizeGesture(source.threeFingerTripleTap, fallback.threeFingerTripleTap),
    tapIntervalMs: Number.isFinite(tapIntervalMs)
      ? Math.max(220, Math.min(500, Math.round(tapIntervalMs)))
      : fallback.tapIntervalMs,
  };
}

export function mergeScreenTouchGestureSettings(
  current: ScreenTouchGestureSettings,
  patch: ScreenTouchGesturePatch,
  fallback: ScreenTouchGestureSettings,
): ScreenTouchGestureSettings {
  return normalizeScreenTouchGestureSettings({
    ...current,
    ...patch,
    oneFingerDoubleTap: { ...current.oneFingerDoubleTap, ...patch.oneFingerDoubleTap },
    oneFingerTripleTap: { ...current.oneFingerTripleTap, ...patch.oneFingerTripleTap },
    twoFingerTap: { ...current.twoFingerTap, ...patch.twoFingerTap },
    twoFingerDoubleTap: { ...current.twoFingerDoubleTap, ...patch.twoFingerDoubleTap },
    twoFingerTripleTap: { ...current.twoFingerTripleTap, ...patch.twoFingerTripleTap },
    threeFingerTap: { ...current.threeFingerTap, ...patch.threeFingerTap },
    threeFingerDoubleTap: { ...current.threeFingerDoubleTap, ...patch.threeFingerDoubleTap },
    threeFingerTripleTap: { ...current.threeFingerTripleTap, ...patch.threeFingerTripleTap },
  }, fallback);
}

export function normalizeWindowsScreenTouchGestures(value: unknown): ScreenTouchGestureSettings {
  return normalizeScreenTouchGestureSettings(value, DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES);
}

export function readWindowsScreenTouchGestures(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): ScreenTouchGestureSettings {
  try {
    const raw = storage?.getItem(WINDOWS_SCREEN_TOUCH_GESTURES_KEY);
    return normalizeWindowsScreenTouchGestures(raw ? JSON.parse(raw) : DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES);
  } catch {
    return normalizeWindowsScreenTouchGestures(DEFAULT_WINDOWS_SCREEN_TOUCH_GESTURES);
  }
}

export function writeWindowsScreenTouchGestures(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  value: ScreenTouchGestureSettings,
): void {
  try {
    storage?.setItem(WINDOWS_SCREEN_TOUCH_GESTURES_KEY, JSON.stringify(normalizeWindowsScreenTouchGestures(value)));
  } catch {
    // Keep touch shortcuts optional if local storage is unavailable.
  }
}

export function normalizeAndroidInputPreferences(value: unknown): AndroidInputPreferences {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const rawTap = source.penDoubleTap && typeof source.penDoubleTap === 'object'
    ? source.penDoubleTap as Record<string, unknown>
    : {};
  const rawGestures = source.multiTouchGestures && typeof source.multiTouchGestures === 'object'
    ? source.multiTouchGestures as Record<string, unknown>
    : {};
  const windowMs = Number(rawTap.windowMs);
  const fingerOnlyEnabled = source.fingerOnlyEnabled === true;
  const rawBody = source.penBodyDoubleTap && typeof source.penBodyDoubleTap === 'object'
    ? source.penBodyDoubleTap as Record<string, unknown>
    : {};
  const rawFingerLongPress = source.fingerLongPress && typeof source.fingerLongPress === 'object'
    ? source.fingerLongPress as Record<string, unknown>
    : {};
  return {
    fingerWritingEnabled: fingerOnlyEnabled || source.fingerWritingEnabled === true,
    fingerOnlyEnabled,
    penDoubleTap: {
      enabled: rawTap.enabled === true,
      action: typeof rawTap.action === 'string' && validTactActions.has(rawTap.action as TactGestureAction)
        ? rawTap.action as TactGestureAction
        : DEFAULT_ANDROID_INPUT_PREFERENCES.penDoubleTap.action,
      windowMs: Number.isFinite(windowMs)
        ? Math.max(180, Math.min(500, Math.round(windowMs)))
        : DEFAULT_ANDROID_INPUT_PREFERENCES.penDoubleTap.windowMs,
    },
    penBodyDoubleTap: {
      enabled: rawBody.enabled !== false,
      action: typeof rawBody.action === 'string' && validTactActions.has(rawBody.action as TactGestureAction)
        ? rawBody.action as TactGestureAction
        : DEFAULT_ANDROID_INPUT_PREFERENCES.penBodyDoubleTap.action,
    },
    fingerLongPress: {
      enabled: rawFingerLongPress.enabled === true,
      action: typeof rawFingerLongPress.action === 'string'
        && TACT_TEMPORARY_TOOL_ACTIONS.includes(rawFingerLongPress.action as TactGestureAction)
        ? rawFingerLongPress.action as TactGestureAction
        : DEFAULT_ANDROID_INPUT_PREFERENCES.fingerLongPress.action,
    },
    multiTouchGestures: normalizeScreenTouchGestureSettings(
      rawGestures,
      DEFAULT_ANDROID_INPUT_PREFERENCES.multiTouchGestures,
    ),
  };
}

export function shouldRecognizeAndroidFingerLongPress(input: {
  enabled: boolean;
  fingerWritingEnabled: boolean;
  fingerOnlyEnabled: boolean;
  mode: 'scroll' | 'write';
  pointerType: string;
  isPrimary: boolean;
  stylusContactActive: boolean;
  contactCount: number;
  rejectedByInputGuard: boolean;
  elapsedMs: number;
  durationMs: number;
  movementPx: number;
}): boolean {
  return input.enabled
    && (input.fingerWritingEnabled || input.fingerOnlyEnabled)
    && input.mode === 'write'
    && input.pointerType === 'touch'
    && input.isPrimary
    && !input.stylusContactActive
    && input.contactCount === 1
    && !input.rejectedByInputGuard
    && Number.isFinite(input.elapsedMs)
    && Number.isFinite(input.durationMs)
    && input.elapsedMs >= input.durationMs
    && Number.isFinite(input.movementPx)
    && input.movementPx <= TACT_GESTURE_MOVE_TOLERANCE_PX;
}

export function shouldRecognizeAndroidMultiTouchTap(sample: AndroidMultiTouchTapSample): boolean {
  const duration = sample.endedAt - sample.startedAt;
  return (sample.fingerCount === 1 || sample.fingerCount === 2 || sample.fingerCount === 3)
    && Number.isFinite(duration)
    && duration >= 0
    && duration <= ANDROID_MULTI_TOUCH_TAP_MAX_DURATION_MS
    && !sample.moved;
}

export function shouldAllowAndroidSingleFingerShortcut(
  fingerWritingEnabled: boolean,
): boolean {
  return !fingerWritingEnabled;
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

export function shouldJoinAndroidMultiTouchTapSequence(
  previous: AndroidMultiTouchTapSequence,
  current: AndroidMultiTouchTapSample,
  intervalMs: number,
): boolean {
  const interval = current.startedAt - previous.endedAt;
  return current.fingerCount === previous.fingerCount
    && interval >= 0
    && interval <= intervalMs
    && Math.hypot(current.x - previous.x, current.y - previous.y) <= ANDROID_MULTI_TOUCH_TAP_POSITION_TOLERANCE_PX;
}

export function getAndroidMultiTouchGestureAction(
  settings: AndroidMultiTouchGestureSettings,
  fingerCount: number,
  tapCount: number,
): TactGestureAction | null {
  const key = fingerCount === 1 && tapCount === 2 ? 'oneFingerDoubleTap'
    : fingerCount === 1 && tapCount === 3 ? 'oneFingerTripleTap'
      : fingerCount === 2 && tapCount === 1 ? 'twoFingerTap'
        : fingerCount === 2 && tapCount === 2 ? 'twoFingerDoubleTap'
          : fingerCount === 2 && tapCount === 3 ? 'twoFingerTripleTap'
          : fingerCount === 3 && tapCount === 1 ? 'threeFingerTap'
            : fingerCount === 3 && tapCount === 2 ? 'threeFingerDoubleTap'
              : fingerCount === 3 && tapCount === 3 ? 'threeFingerTripleTap'
                : null;
  const binding = key ? settings[key] : null;
  return binding?.enabled ? binding.action : null;
}

export function settleAndroidMultiTouchTapSequence(
  settings: AndroidMultiTouchGestureSettings,
  sequence: AndroidMultiTouchTapSequence,
): TactGestureAction[] {
  const singleTapAction = getAndroidMultiTouchGestureAction(settings, sequence.fingerCount, 1);
  if (sequence.taps === 2) {
    const doubleTapAction = getAndroidMultiTouchGestureAction(settings, sequence.fingerCount, 2);
    if (doubleTapAction) return [doubleTapAction];
    return singleTapAction ? [singleTapAction, singleTapAction] : [];
  }
  return singleTapAction ? [singleTapAction] : [];
}

export function advanceAndroidMultiTouchTapSequence(
  settings: AndroidMultiTouchGestureSettings,
  previous: AndroidMultiTouchTapSequence | null,
  current: AndroidMultiTouchTapSample,
  intervalMs: number,
): { sequence: AndroidMultiTouchTapSequence | null; actions: TactGestureAction[] } {
  const actions: TactGestureAction[] = [];
  const currentIsTap = shouldRecognizeAndroidMultiTouchTap(current);
  const joinsPrevious = currentIsTap && previous
    ? shouldJoinAndroidMultiTouchTapSequence(previous, current, intervalMs)
    : false;

  if (previous && !joinsPrevious) {
    actions.push(...settleAndroidMultiTouchTapSequence(settings, previous));
  }
  if (!currentIsTap) return { sequence: null, actions };

  if (joinsPrevious && previous) {
    if (previous.taps === 1) {
      const tripleTapAction = getAndroidMultiTouchGestureAction(settings, current.fingerCount, 3);
      if (tripleTapAction) {
        return {
          sequence: { fingerCount: current.fingerCount as 1 | 2 | 3, taps: 2, x: current.x, y: current.y, endedAt: current.endedAt },
          actions,
        };
      }
      const doubleTapAction = getAndroidMultiTouchGestureAction(settings, current.fingerCount, 2);
      if (doubleTapAction) actions.push(doubleTapAction);
      return { sequence: null, actions };
    }
    const tripleTapAction = getAndroidMultiTouchGestureAction(settings, current.fingerCount, 3);
    if (tripleTapAction) actions.push(tripleTapAction);
    return { sequence: null, actions };
  }

  const doubleTapAction = getAndroidMultiTouchGestureAction(settings, current.fingerCount, 2);
  const tripleTapAction = getAndroidMultiTouchGestureAction(settings, current.fingerCount, 3);
  if (doubleTapAction || tripleTapAction) {
    return {
      sequence: { fingerCount: current.fingerCount as 1 | 2 | 3, taps: 1, x: current.x, y: current.y, endedAt: current.endedAt },
      actions,
    };
  }

  const singleTapAction = getAndroidMultiTouchGestureAction(settings, current.fingerCount, 1);
  if (singleTapAction) actions.push(singleTapAction);
  return { sequence: null, actions };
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

export const PEN_TAP_MAX_DURATION_MS = 150;
export const PEN_TAP_MAX_DISTANCE_PX = 6;

export function shouldRecognizeAndroidPenDoubleTap(
  enabled: boolean,
  windowMs: number,
  previous: AndroidPenTapSample | null,
  current: AndroidPenTapSample,
): boolean {
  if (!enabled || !previous) return false;
  const interval = current.startedAt - previous.endedAt;
  // Strict on purpose: Arabic letters carry two close dots (ت ي ث ن ق ة). A real double-tap lands on
  // the same spot, so the second tap must be within a few pixels of the first and both must be quick.
  const maxTapDuration = Math.min(PEN_TAP_MAX_DURATION_MS, windowMs);
  return interval >= 0 && interval <= windowMs
    && previous.endedAt - previous.startedAt <= maxTapDuration
    && current.endedAt - current.startedAt <= maxTapDuration
    && Math.hypot(current.x - previous.x, current.y - previous.y) <= PEN_TAP_MAX_DISTANCE_PX;
}
