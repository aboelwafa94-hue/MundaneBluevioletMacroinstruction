export type CalculatorKeypadMode = 'basic' | 'scientific';

export interface CalculatorSize {
  w: number;
  h: number;
}

export type CalculatorSizeMode = 'windowed' | 'fullscreen';
export interface CalculatorSizePreference {
  size: CalculatorSize | null;
  customized: boolean;
}
export type CalculatorSizePreferences = Record<CalculatorSizeMode, CalculatorSizePreference>;

export function normalizeCalculatorSizePreference(value: unknown): CalculatorSize | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.w !== 'number' || !Number.isFinite(candidate.w) || candidate.w <= 0
    || typeof candidate.h !== 'number' || !Number.isFinite(candidate.h) || candidate.h <= 0
  ) return null;
  return { w: Math.round(candidate.w), h: Math.round(candidate.h) };
}

export function resolveCalculatorSizePreference(
  savedPreference: unknown,
  legacySize: unknown,
  legacyCustomized: unknown,
): { size: CalculatorSize | null; customized: boolean } {
  const preference = savedPreference && typeof savedPreference === 'object' && !Array.isArray(savedPreference)
    ? savedPreference as Record<string, unknown>
    : {};
  const size = normalizeCalculatorSizePreference(preference.size)
    ?? normalizeCalculatorSizePreference(legacySize);
  const customized = typeof preference.customized === 'boolean'
    ? preference.customized
    : typeof legacyCustomized === 'boolean'
      ? legacyCustomized
      : size !== null;
  return { size, customized };
}

export function resolveCalculatorSizePreferences(
  savedPreferences: unknown,
  legacySize: unknown,
  legacyCustomized: unknown,
): CalculatorSizePreferences {
  const saved = savedPreferences && typeof savedPreferences === 'object' && !Array.isArray(savedPreferences)
    ? savedPreferences as Record<string, unknown>
    : {};
  const hasModePreferences = Object.prototype.hasOwnProperty.call(saved, 'windowed')
    || Object.prototype.hasOwnProperty.call(saved, 'fullscreen');
  if (!hasModePreferences) {
    const migrated = resolveCalculatorSizePreference(savedPreferences, legacySize, legacyCustomized);
    return { windowed: { ...migrated }, fullscreen: { ...migrated } };
  }

  const legacyFallback = resolveCalculatorSizePreference(null, legacySize, legacyCustomized);
  const resolveMode = (value: unknown): CalculatorSizePreference =>
    resolveCalculatorSizePreference(value, legacyFallback.size, legacyFallback.customized);
  return {
    windowed: resolveMode(saved.windowed),
    fullscreen: resolveMode(saved.fullscreen),
  };
}

export type CalculatorResizeAxis = 'horizontal' | 'vertical' | 'corner';

export function resolveCalculatorKeypadMode(
  savedMode: unknown,
  explicitChoice: boolean,
): CalculatorKeypadMode {
  return explicitChoice && savedMode === 'basic' ? 'basic' : 'scientific';
}

function availableCalculatorSize(viewport: { width: number; height: number }): CalculatorSize {
  const maxWidth = Math.max(280, Math.min(760, viewport.width - 16));
  const maxHeight = Math.max(300, Math.min(850, viewport.height - 16));
  return { w: maxWidth, h: maxHeight };
}

export function maximumCalculatorSize(viewport: { width: number; height: number }): CalculatorSize {
  return availableCalculatorSize(viewport);
}

export function minimumCalculatorSize(
  viewport: { width: number; height: number },
  mode: CalculatorKeypadMode,
): CalculatorSize {
  const available = availableCalculatorSize(viewport);
  const minimum = mode === 'scientific' ? { w: 280, h: 280 } : { w: 260, h: 260 };
  return {
    w: Math.min(available.w, minimum.w),
    h: Math.min(available.h, minimum.h),
  };
}

export function calculatorContentScale(
  size: CalculatorSize,
  mode: CalculatorKeypadMode,
  showHistory = false,
): number {
  const base = mode === 'scientific'
    ? { w: 420, h: showHistory ? 960 : 800 }
    : { w: 380, h: showHistory ? 660 : 600 };
  return Math.min(1, size.w / base.w, size.h / base.h);
}

export function constrainCalculatorSize(
  viewport: { width: number; height: number },
  mode: CalculatorKeypadMode,
  requested: CalculatorSize,
  minimumOverride?: CalculatorSize,
): CalculatorSize {
  const available = availableCalculatorSize(viewport);
  const baseMinimum = minimumCalculatorSize(viewport, mode);
  const minimum = minimumOverride ? {
    w: Number.isFinite(minimumOverride.w)
      ? Math.min(available.w, Math.max(baseMinimum.w, Math.round(minimumOverride.w)))
      : baseMinimum.w,
    h: Number.isFinite(minimumOverride.h)
      ? Math.min(available.h, Math.max(baseMinimum.h, Math.round(minimumOverride.h)))
      : baseMinimum.h,
  } : baseMinimum;
  const width = Number.isFinite(requested.w) ? requested.w : minimum.w;
  const height = Number.isFinite(requested.h) ? requested.h : minimum.h;
  return {
    w: Math.round(Math.min(available.w, Math.max(minimum.w, width))),
    h: Math.round(Math.min(available.h, Math.max(minimum.h, height))),
  };
}

export function resizeCalculatorFromDrag(input: {
  viewport: { width: number; height: number };
  mode: CalculatorKeypadMode;
  start: CalculatorSize;
  deltaX: number;
  deltaY: number;
  axis: CalculatorResizeAxis;
  minimumSize?: CalculatorSize;
}): CalculatorSize {
  const start = constrainCalculatorSize(input.viewport, input.mode, input.start, input.minimumSize);
  const deltaX = Number.isFinite(input.deltaX) ? input.deltaX : 0;
  const deltaY = Number.isFinite(input.deltaY) ? input.deltaY : 0;
  let requested: CalculatorSize;

  if (input.axis === 'horizontal') {
    requested = { w: start.w + deltaX, h: start.h };
  } else if (input.axis === 'vertical') {
    requested = { w: start.w, h: start.h + deltaY };
  } else {
    const horizontalScale = deltaX / start.w;
    const verticalScale = deltaY / start.h;
    const scale = Math.max(0.05, 1 + (
      Math.abs(horizontalScale) >= Math.abs(verticalScale) ? horizontalScale : verticalScale
    ));
    requested = { w: start.w * scale, h: start.h * scale };
  }

  return constrainCalculatorSize(input.viewport, input.mode, requested, input.minimumSize);
}

export function fittedCalculatorSize(
  viewport: { width: number; height: number },
  mode: CalculatorKeypadMode,
): CalculatorSize {
  const preferred = mode === 'scientific' ? { w: 420, h: 800 } : { w: 380, h: 600 };
  return constrainCalculatorSize(viewport, mode, preferred);
}
