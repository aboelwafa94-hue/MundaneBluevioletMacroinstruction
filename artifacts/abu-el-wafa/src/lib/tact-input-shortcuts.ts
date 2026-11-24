export type TactGestureAction =
  | 'toggleMode'
  | 'eraser'
  | 'togglePenEraser'
  | 'togglePreviousTool'
  | 'undo'
  | 'redo'
  | 'fitPage'
  | 'fitWidth'
  | 'previousPage'
  | 'nextPage'
  | 'toggleLayer'
  | 'calculator';

export type TactGestureId = 'longPress' | 'doubleClick';

export interface TactGestureBinding {
  enabled: boolean;
  action: TactGestureAction;
}

export interface TactInputShortcutSettings {
  longPress: TactGestureBinding;
  doubleClick: TactGestureBinding;
  longPressMs: number;
  doubleClickMs: number;
}

export const TACT_INPUT_SHORTCUTS_KEY = 'aew:tact-input-shortcuts';
export const INPUT_MODE_BUTTON_POSITION_KEY = 'aew:input-mode-button-position';
export const DEFAULT_INPUT_MODE_BUTTON_POSITION = { x: 12, y: 60 };
export const TACT_GESTURE_MOVE_TOLERANCE_PX = 8;

export const TACT_GESTURE_ACTIONS: Array<{
  id: TactGestureAction;
  ar: string;
  en: string;
}> = [
  { id: 'toggleMode', ar: 'التبديل بين WRITE وSCROLL', en: 'Toggle WRITE / SCROLL' },
  { id: 'eraser', ar: 'تفعيل الممحاة', en: 'Activate eraser' },
  { id: 'togglePenEraser', ar: 'التبديل بين القلم والممحاة', en: 'Toggle pen / eraser' },
  { id: 'togglePreviousTool', ar: 'التبديل بين الأداة الحالية والسابقة', en: 'Toggle current / previous tool' },
  { id: 'undo', ar: 'تراجع', en: 'Undo' },
  { id: 'redo', ar: 'إعادة', en: 'Redo' },
  { id: 'fitPage', ar: 'ملاءمة الصفحة', en: 'Fit page' },
  { id: 'calculator', ar: 'إظهار / إخفاء الآلة الحاسبة', en: 'Show / hide calculator' },
];

export const SCREEN_TOUCH_GESTURE_ACTIONS: Array<{
  id: TactGestureAction;
  ar: string;
  en: string;
}> = [
  ...TACT_GESTURE_ACTIONS,
  { id: 'fitWidth', ar: 'ملاءمة العرض', en: 'Fit width' },
  { id: 'previousPage', ar: 'الصفحة السابقة', en: 'Previous page' },
  { id: 'nextPage', ar: 'الصفحة التالية', en: 'Next page' },
  { id: 'toggleLayer', ar: 'التبديل بين PDF والسبورة', en: 'Switch PDF / whiteboard' },
];

export const TACT_TEMPORARY_TOOL_ACTIONS: TactGestureAction[] = [
  'eraser',
  'togglePenEraser',
  'togglePreviousTool',
];

export const DEFAULT_TACT_INPUT_SHORTCUTS: TactInputShortcutSettings = {
  longPress: { enabled: false, action: 'toggleMode' },
  doubleClick: { enabled: false, action: 'togglePenEraser' },
  longPressMs: 650,
  doubleClickMs: 300,
};

const validActions = new Set<TactGestureAction>(TACT_GESTURE_ACTIONS.map((action) => action.id));

function normalizeBinding(value: unknown, fallback: TactGestureBinding): TactGestureBinding {
  const record = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    enabled: record.enabled === true,
    action: typeof record.action === 'string' && validActions.has(record.action as TactGestureAction)
      ? record.action as TactGestureAction
      : fallback.action,
  };
}

export function normalizeTactInputShortcutSettings(value: unknown): TactInputShortcutSettings {
  const record = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const longPressMs = Number(record.longPressMs);
  const doubleClickMs = Number(record.doubleClickMs);
  return {
    longPress: normalizeBinding(record.longPress, DEFAULT_TACT_INPUT_SHORTCUTS.longPress),
    doubleClick: normalizeBinding(record.doubleClick, DEFAULT_TACT_INPUT_SHORTCUTS.doubleClick),
    longPressMs: Number.isFinite(longPressMs) ? Math.max(500, Math.min(1500, Math.round(longPressMs))) : DEFAULT_TACT_INPUT_SHORTCUTS.longPressMs,
    doubleClickMs: Number.isFinite(doubleClickMs) ? Math.max(150, Math.min(400, Math.round(doubleClickMs))) : DEFAULT_TACT_INPUT_SHORTCUTS.doubleClickMs,
  };
}

export function readTactInputShortcutSettings(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): TactInputShortcutSettings {
  try {
    const raw = storage?.getItem(TACT_INPUT_SHORTCUTS_KEY);
    return normalizeTactInputShortcutSettings(raw ? JSON.parse(raw) : DEFAULT_TACT_INPUT_SHORTCUTS);
  } catch {
    return { ...DEFAULT_TACT_INPUT_SHORTCUTS };
  }
}

export function writeTactInputShortcutSettings(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  value: TactInputShortcutSettings,
): void {
  try {
    storage?.setItem(TACT_INPUT_SHORTCUTS_KEY, JSON.stringify(normalizeTactInputShortcutSettings(value)));
  } catch {
    // Gestures remain optional; storage failure must not affect writing or mode switching.
  }
}

export function isGesturePointerType(pointerType: string): pointerType is 'mouse' | 'pen' {
  return pointerType === 'mouse' || pointerType === 'pen';
}

export function isTemporaryTactToolAction(action: TactGestureAction): boolean {
  return TACT_TEMPORARY_TOOL_ACTIONS.includes(action);
}

export function isEligibleTactPointerContact({
  pointerType,
  button,
  buttons,
  isPrimary,
  windowsDesktopInput = false,
}: {
  pointerType: string;
  button: number;
  buttons: number;
  isPrimary: boolean;
  windowsDesktopInput?: boolean;
}): boolean {
  if (!isGesturePointerType(pointerType) || (buttons & 1) !== 1) return false;
  if (button === 0 && isPrimary) return true;
  return windowsDesktopInput && pointerType === 'pen' && (button === 0 || button === -1);
}

export function isTactGestureExcludedTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const candidate = target as { closest?: (selector: string) => Element | null };
  return !!candidate.closest?.(
    'button,input,textarea,select,a,summary,[contenteditable="true"],[role="button"],[role="menuitem"],[role="tab"],[role="switch"],[role="checkbox"],[role="slider"],[data-tact-gesture-ignore]',
  );
}

export function canStartTactGesture(
  mode: 'scroll' | 'write',
  pointerType: string,
  primaryButton: boolean,
  settings: TactInputShortcutSettings,
): boolean {
  return isGesturePointerType(pointerType)
    && primaryButton
    && ((mode === 'scroll'
      && ((settings.longPress.enabled && !!settings.longPress.action)
        || (settings.doubleClick.enabled && !!settings.doubleClick.action)))
      || (mode === 'write'
        && settings.longPress.enabled
        && isTemporaryTactToolAction(settings.longPress.action)));
}

export interface GestureTap {
  pointerType: 'mouse' | 'pen';
  x: number;
  y: number;
  startedAt: number;
  endedAt: number;
}

export function shouldRecognizeLongPress(
  settings: TactInputShortcutSettings,
  mode: 'scroll' | 'write',
  pointerType: string,
  durationMs: number,
  distancePx: number,
): boolean {
  return (mode === 'scroll'
    || (mode === 'write' && isTemporaryTactToolAction(settings.longPress.action)))
    && settings.longPress.enabled
    && isGesturePointerType(pointerType)
    && durationMs >= settings.longPressMs
    && distancePx <= TACT_GESTURE_MOVE_TOLERANCE_PX;
}

export function shouldRecognizeDoubleClick(
  settings: TactInputShortcutSettings,
  mode: 'scroll' | 'write',
  previous: GestureTap | null,
  current: GestureTap,
): boolean {
  if (mode !== 'scroll' || !settings.doubleClick.enabled || !previous
    || previous.pointerType !== current.pointerType) return false;
  const interval = current.startedAt - previous.endedAt;
  const previousDuration = previous.endedAt - previous.startedAt;
  const currentDuration = current.endedAt - current.startedAt;
  return interval >= 0 && interval <= settings.doubleClickMs
    && previousDuration < settings.longPressMs
    && currentDuration < settings.longPressMs
    && Math.hypot(current.x - previous.x, current.y - previous.y) <= TACT_GESTURE_MOVE_TOLERANCE_PX;
}

export interface InputModeButtonPosition {
  x: number;
  y: number;
}

export interface InputModeButtonSize {
  width: number;
  height: number;
}

export function normalizeInputModeButtonPosition(value: unknown): InputModeButtonPosition {
  const record = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    x: Number.isFinite(record.x) ? Math.max(0, Number(record.x)) : DEFAULT_INPUT_MODE_BUTTON_POSITION.x,
    y: Number.isFinite(record.y) ? Math.max(0, Number(record.y)) : DEFAULT_INPUT_MODE_BUTTON_POSITION.y,
  };
}

export function clampInputModeButtonPosition(
  value: InputModeButtonPosition,
  viewport: InputModeButtonSize,
  button: InputModeButtonSize,
): InputModeButtonPosition {
  const maxX = Math.max(8, viewport.width - button.width - 8);
  const maxY = Math.max(8, viewport.height - button.height - 8);
  return {
    x: Math.round(Math.min(maxX, Math.max(8, value.x))),
    y: Math.round(Math.min(maxY, Math.max(8, value.y))),
  };
}

export function readInputModeButtonPosition(storage: Pick<Storage, 'getItem'> | null | undefined): InputModeButtonPosition {
  try {
    const raw = storage?.getItem(INPUT_MODE_BUTTON_POSITION_KEY);
    return normalizeInputModeButtonPosition(raw ? JSON.parse(raw) : DEFAULT_INPUT_MODE_BUTTON_POSITION);
  } catch {
    return { ...DEFAULT_INPUT_MODE_BUTTON_POSITION };
  }
}

export function writeInputModeButtonPosition(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  value: InputModeButtonPosition,
): void {
  try {
    storage?.setItem(INPUT_MODE_BUTTON_POSITION_KEY, JSON.stringify(normalizeInputModeButtonPosition(value)));
  } catch {
    // Keep the floating control usable if local storage is blocked or full.
  }
}

export function resetInputModeButtonPosition(storage: Pick<Storage, 'setItem'> | null | undefined): void {
  writeInputModeButtonPosition(storage, DEFAULT_INPUT_MODE_BUTTON_POSITION);
}
