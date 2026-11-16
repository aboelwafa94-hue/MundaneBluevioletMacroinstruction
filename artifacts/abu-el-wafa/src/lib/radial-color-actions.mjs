export function isRepeatedQuickColorTap(previousColor, nextColor) {
  return typeof previousColor === 'string'
    && typeof nextColor === 'string'
    && previousColor.trim().toLowerCase() === nextColor.trim().toLowerCase();
}

export function replaceQuickColorSlot(colors, index, color) {
  if (!Array.isArray(colors) || colors.length !== 3
    || !Number.isInteger(index) || index < 0 || index >= colors.length
    || typeof color !== 'string') return null;
  const next = [...colors];
  next[index] = color;
  return next;
}

export function replacePaletteColorSlot(colors, index, color) {
  if (!Array.isArray(colors) || !Number.isInteger(index) || index < 0 || index >= colors.length
    || typeof color !== 'string') return null;
  const next = [...colors];
  next[index] = color;
  return next;
}

export function movePaletteColorSlot(colors, fromIndex, toIndex) {
  if (!Array.isArray(colors)
    || !Number.isInteger(fromIndex) || fromIndex < 0 || fromIndex >= colors.length
    || !Number.isInteger(toIndex) || toIndex < 0 || toIndex >= colors.length) return null;
  const next = [...colors];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
