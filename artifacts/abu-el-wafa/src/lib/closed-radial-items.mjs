export const CLOSED_RADIAL_ITEM_IDS = Object.freeze([
  'quickColor1',
  'quickColor2',
  'quickColor3',
  'quickWidth1',
  'quickWidth2',
  'quickWidth3',
  'widthSettings',
  'inputMode',
  'select',
  'pen',
  'highlight',
  'eraser',
  'shapes',
  'text',
  'laser',
  'teacherTools',
  'library',
  'whiteboard',
  'calculator',
  'files',
  'fullscreen',
  'scroll-settings',
  'pen-settings',
  'shortcuts',
  'toolbar-settings',
  'previous-page',
  'next-page',
  'undo',
  'redo',
  'zoom-in',
  'zoom-out',
  'fit-width',
  'fit-page',
  'zoom-lock',
  'geometry-tools',
  'clear-page',
  'delete-selection',
  'clear-laser-dot',
  'toggle-toolbar',
]);

export const DEFAULT_CLOSED_RADIAL_ITEMS = Object.freeze([
  'quickColor1',
  'quickColor2',
  'quickColor3',
  'inputMode',
  'laser',
]);

const validItems = new Set(CLOSED_RADIAL_ITEM_IDS);

export function normalizeClosedRadialItems(value) {
  if (!Array.isArray(value)) return [...DEFAULT_CLOSED_RADIAL_ITEMS];

  const normalized = [];
  for (const item of value) {
    if (validItems.has(item) && !normalized.includes(item)) {
      normalized.push(item);
    }
  }

  return normalized;
}

export function toggleClosedRadialItem(value, item, checked) {
  const current = normalizeClosedRadialItems(value);
  if (!validItems.has(item)) return current;
  if (checked) {
    return current.includes(item)
      ? current
      : [...current, item];
  }
  return current.filter((candidate) => candidate !== item);
}

export function moveClosedRadialItem(value, item, delta) {
  const current = normalizeClosedRadialItems(value);
  const index = current.indexOf(item);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= current.length) return current;

  [current[index], current[target]] = [current[target], current[index]];
  return current;
}

export function closedRadialOrbitRadius(count, spacingFactor = 1, minimumSpacing = 29) {
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));
  const safeSpacing = Math.max(0.5, Number(spacingFactor) || 1);
  const baseRadius = 31 * safeSpacing;
  if (safeCount <= 1) return Math.round(baseRadius);

  const step = (136 / (safeCount - 1)) * Math.PI / 180;
  const requiredRadius = (minimumSpacing * safeSpacing) / (2 * Math.sin(step / 2));
  return Math.ceil(Math.max(baseRadius, requiredRadius));
}

/** A vertical finger drag moves the visible shortcuts in that same direction. */
export function closedRadialDragDelta(deltaY, itemExtent = 30) {
  const delta = Number.isFinite(deltaY) ? deltaY : 0;
  const extent = Math.max(1, Number(itemExtent) || 30);
  return delta === 0 ? 0 : -delta / extent;
}
