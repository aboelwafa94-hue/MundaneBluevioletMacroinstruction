// The presenter dot glides toward the pointer for smoothness. After a gap with no pointer
// events (pen lifted out of hover range) or on a fresh pointerdown, it must jump to the
// pen tip instead of gliding from the last contact point.
export const PRESENTER_POINTER_SNAP_GAP_MS = 80;

export function shouldSnapPresenterPointer(lastEventAt, now, type) {
  if (type === 'pointerdown') return true;
  if (!Number.isFinite(lastEventAt) || lastEventAt <= 0) return true;
  return now - lastEventAt > PRESENTER_POINTER_SNAP_GAP_MS;
}
