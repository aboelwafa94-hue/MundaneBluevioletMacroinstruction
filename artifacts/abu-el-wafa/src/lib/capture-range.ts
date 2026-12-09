// Value math for CaptureRange, the pointer-capture slider that replaces native
// <input type="range"> where a stylus needs the app to own the pointer stream.

export type RangeDirection = 'ltr' | 'rtl';

const stepDecimals = (step: number) => (String(step).split('.')[1] ?? '').length;

/** Snap a raw value to the same grid a native range uses: min + n * step, clamped. */
export function snapRangeValue(min: number, max: number, step: number, raw: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (!Number.isFinite(raw)) return lo;
  const clamped = Math.max(lo, Math.min(hi, raw));
  if (!(step > 0)) return clamped;
  const snapped = lo + Math.round((clamped - lo) / step) * step;
  // Step grids like 0.3 + n * 0.1 drift in binary; keep the decimal the step implies.
  const cleaned = Number(snapped.toFixed(Math.min(stepDecimals(step) + 2, 10)));
  return Math.max(lo, Math.min(hi, cleaned));
}

/** Value at a pointer x position over the track; rtl tracks put min on the right. */
export function rangeValueAt(
  clientX: number, rectLeft: number, rectWidth: number,
  min: number, max: number, step: number, direction: RangeDirection,
): number {
  if (!(rectWidth > 0)) return snapRangeValue(min, max, step, min);
  const ratio = Math.max(0, Math.min(1, (clientX - rectLeft) / rectWidth));
  const t = direction === 'rtl' ? 1 - ratio : ratio;
  return snapRangeValue(min, max, step, min + t * (max - min));
}

/** Keyboard value steps, mirroring native range keys. Returns null for unhandled keys. */
export function rangeKeyValue(
  current: number, min: number, max: number, step: number, key: string, direction: RangeDirection,
): number | null {
  if (!(step > 0)) return null;
  const span = Math.abs(max - min);
  const page = Math.max(step, span / 10);
  let delta: number;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      delta = step;
      break;
    case 'ArrowLeft':
    case 'ArrowDown':
      delta = -step;
      break;
    case 'PageUp':
      delta = page;
      break;
    case 'PageDown':
      delta = -page;
      break;
    case 'Home':
      return snapRangeValue(min, max, step, min);
    case 'End':
      return snapRangeValue(min, max, step, max);
    default:
      return null;
  }
  // Native ranges in RTL flip the horizontal arrows so the key follows the visual end.
  if (direction === 'rtl' && (key === 'ArrowRight' || key === 'ArrowLeft')) delta = -delta;
  return snapRangeValue(min, max, step, current + delta);
}
