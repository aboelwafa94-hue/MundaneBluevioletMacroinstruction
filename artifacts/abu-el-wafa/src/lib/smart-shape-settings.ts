export const SMART_SHAPE_SETTINGS_KEY = 'aew:smart-shapes';

export interface SmartShapeSettings {
  enabled: boolean;
}

export const DEFAULT_SMART_SHAPE_SETTINGS: SmartShapeSettings = {
  enabled: false,
};

export function normalizeSmartShapeSettings(value: unknown): SmartShapeSettings {
  const candidate = value && typeof value === 'object'
    ? value as Partial<SmartShapeSettings>
    : {};
  return {
    enabled: candidate.enabled === true,
  };
}
