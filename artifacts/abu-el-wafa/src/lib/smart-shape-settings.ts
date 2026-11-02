export const SMART_SHAPE_SETTINGS_KEY = 'aew:smart-shapes';

export interface SmartShapeSettings {
  enabled: boolean;
  holdDelayMs: number;
}

export const DEFAULT_SMART_SHAPE_SETTINGS: SmartShapeSettings = {
  enabled: false,
  holdDelayMs: 650,
};

export function normalizeSmartShapeSettings(value: unknown): SmartShapeSettings {
  const candidate = value && typeof value === 'object'
    ? value as Partial<SmartShapeSettings>
    : {};
  const delay = Number(candidate.holdDelayMs);
  return {
    enabled: candidate.enabled === true,
    holdDelayMs: Number.isFinite(delay) ? Math.max(300, Math.min(1500, Math.round(delay / 50) * 50)) : DEFAULT_SMART_SHAPE_SETTINGS.holdDelayMs,
  };
}
