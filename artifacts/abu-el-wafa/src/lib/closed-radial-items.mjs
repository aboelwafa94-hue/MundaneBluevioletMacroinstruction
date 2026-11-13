export const CLOSED_RADIAL_ITEM_IDS = Object.freeze([
  'quickColor1',
  'quickColor2',
  'quickColor3',
  'inputMode',
  'select',
  'pen',
  'highlight',
  'eraser',
  'shapes',
  'text',
]);

export const DEFAULT_CLOSED_RADIAL_ITEMS = Object.freeze([
  'quickColor1',
  'quickColor2',
  'quickColor3',
  'inputMode',
]);

const validItems = new Set(CLOSED_RADIAL_ITEM_IDS);
export const MAX_CLOSED_RADIAL_ITEMS = 4;

export function normalizeClosedRadialItems(value) {
  if (!Array.isArray(value)) return [...DEFAULT_CLOSED_RADIAL_ITEMS];

  const normalized = [];
  for (const item of value) {
    if (validItems.has(item) && !normalized.includes(item)) {
      normalized.push(item);
    }
    if (normalized.length === MAX_CLOSED_RADIAL_ITEMS) break;
  }

  return normalized.length ? normalized : [...DEFAULT_CLOSED_RADIAL_ITEMS];
}

export function toggleClosedRadialItem(value, item, checked) {
  const current = normalizeClosedRadialItems(value);
  if (!validItems.has(item)) return current;
  if (checked) {
    return current.includes(item) || current.length >= MAX_CLOSED_RADIAL_ITEMS
      ? current
      : [...current, item];
  }
  return current.length <= 1 ? current : current.filter((candidate) => candidate !== item);
}

export function moveClosedRadialItem(value, item, delta) {
  const current = normalizeClosedRadialItems(value);
  const index = current.indexOf(item);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= current.length) return current;

  [current[index], current[target]] = [current[target], current[index]];
  return current;
}
