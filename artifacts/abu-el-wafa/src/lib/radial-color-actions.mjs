export function isRepeatedQuickColorTap(previousColor, nextColor) {
  return typeof previousColor === 'string'
    && typeof nextColor === 'string'
    && previousColor.trim().toLowerCase() === nextColor.trim().toLowerCase();
}
