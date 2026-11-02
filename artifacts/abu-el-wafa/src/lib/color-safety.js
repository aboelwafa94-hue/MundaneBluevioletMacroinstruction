export const COLOR_RECOVERY_KEY = 'aew:color-recovery-v1';

const FALLBACK_INK = '#13213a';
const COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isSupportedStoredColor(value) {
  return typeof value === 'string' && COLOR_PATTERN.test(value.trim());
}

export function normalizeStoredColor(value, fallback = FALLBACK_INK) {
  const safeFallback = typeof fallback === 'string' && /^#[0-9a-f]{6}$/i.test(fallback)
    ? fallback.toLowerCase()
    : FALLBACK_INK;
  if (typeof value !== 'string') return safeFallback;

  const match = value.trim().match(COLOR_PATTERN);
  if (!match) return safeFallback;
  const hex = match[0].slice(1).toLowerCase();
  return `#${hex.length === 3 ? [...hex].map((digit) => `${digit}${digit}`).join('') : hex}`;
}

export function colorValueType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

export function inspectAndPreserveInvalidColors({ storageKey, source, fields, storage = globalThis.localStorage }) {
  if (!storage) return [];
  let settingsJson;
  let settings;
  try {
    settingsJson = storage.getItem(storageKey);
    if (!settingsJson || settingsJson.length > 8192) return [];
    settings = JSON.parse(settingsJson);
  } catch {
    return [];
  }

  const issues = [];
  for (const field of fields) {
    const value = field.split('.').reduce((current, part) => current?.[part], settings);
    if (value === undefined || isSupportedStoredColor(value)) continue;
    preserveInvalidColorSnapshot({ source, field, value, settingsJson, storage });
    issues.push({ source, field, valueType: colorValueType(value) });
  }
  return issues;
}

/**
 * Preserve the original preference JSON before a malformed color is replaced
 * in live state. This copy is local-only and intentionally excludes document
 * names, file paths, and the raw color value from the diagnostics report.
 */
export function preserveInvalidColorSnapshot({ source, field, value, settingsJson, storage = globalThis.localStorage }) {
  if (isSupportedStoredColor(value) || typeof settingsJson !== 'string' || settingsJson.length > 8192 || !storage) return false;

  try {
    const parsed = JSON.parse(storage.getItem(COLOR_RECOVERY_KEY) ?? '{"version":1,"entries":[]}');
    const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
    if (entries.some((entry) => entry?.source === source && entry?.field === field && entry?.settingsJson === settingsJson)) return false;
    entries.push({
      source,
      field,
      valueType: colorValueType(value),
      settingsJson,
      capturedAt: new Date().toISOString(),
    });
    storage.setItem(COLOR_RECOVERY_KEY, JSON.stringify({ version: 1, entries: entries.slice(-12) }));
    return true;
  } catch {
    return false;
  }
}
