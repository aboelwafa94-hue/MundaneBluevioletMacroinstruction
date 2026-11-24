export const SMART_SHAPE_SETTINGS_KEY = 'aew:smart-shapes:v2';
export const LEGACY_SMART_SHAPE_SETTINGS_KEY = 'aew:smart-shapes';

export type SmartShapeSensitivity = 'conservative' | 'balanced' | 'sensitive';

export interface SmartShapeSettings {
  enabled: boolean;
  holdDelayMs: number;
  sensitivity: SmartShapeSensitivity;
}

export const DEFAULT_SMART_SHAPE_SETTINGS: SmartShapeSettings = {
  enabled: true,
  holdDelayMs: 500,
  sensitivity: 'balanced',
};

export function loadSmartShapeSettings(current: unknown, legacy: unknown): SmartShapeSettings {
  if (current && typeof current === 'object') return normalizeSmartShapeSettings(current);
  if (legacy && typeof legacy === 'object') {
    return normalizeSmartShapeSettings({ ...(legacy as object), enabled: true });
  }
  return { ...DEFAULT_SMART_SHAPE_SETTINGS };
}

export function normalizeSmartShapeSettings(value: unknown): SmartShapeSettings {
  const candidate = value && typeof value === 'object'
    ? value as Partial<SmartShapeSettings>
    : {};
  return {
    enabled: candidate.enabled === true,
    holdDelayMs: Number.isFinite(candidate.holdDelayMs)
      ? Math.max(0, Math.min(2000, Math.round(candidate.holdDelayMs!)))
      : DEFAULT_SMART_SHAPE_SETTINGS.holdDelayMs,
    sensitivity: candidate.sensitivity === 'conservative' || candidate.sensitivity === 'sensitive'
      ? candidate.sensitivity
      : DEFAULT_SMART_SHAPE_SETTINGS.sensitivity,
  };
}
