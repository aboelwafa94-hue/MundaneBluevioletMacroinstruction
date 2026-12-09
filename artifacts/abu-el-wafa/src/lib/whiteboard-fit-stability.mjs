const MIN_WHITEBOARD_FIT_ZOOM_CHANGE = 0.01;
const WHITEBOARD_FIT_ZOOM_HYSTERESIS = 0.02;

export function shouldUpdateWhiteboardFitZoom(currentZoom, targetZoom, fitApplied, explicitlyRequested) {
  if (!Number.isFinite(currentZoom) || !Number.isFinite(targetZoom)) return true;
  if (!fitApplied || explicitlyRequested) return true;

  const tolerance = Math.max(
    MIN_WHITEBOARD_FIT_ZOOM_CHANGE,
    Math.abs(currentZoom) * WHITEBOARD_FIT_ZOOM_HYSTERESIS,
  );
  return Math.abs(targetZoom - currentZoom) > tolerance;
}
