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
