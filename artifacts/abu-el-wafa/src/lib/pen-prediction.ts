export interface ClientPoint { x: number; y: number }

/** A few predicted points are enough to cover one or two frames of display lag. */
export const MAX_PREDICTED_POINTS = 3;
/** Predictions further than this (screen px) from the last real sample are ignored. */
export const MAX_PREDICTED_DISTANCE_PX = 40;

/**
 * Pick the predicted pen points that are safe to draw. They are visual only:
 * never stored, and replaced by the real samples on the next move. Returns an
 * empty list for non-finite or far-away predictions.
 */
export function selectPredictedPoints(
  lastReal: ClientPoint,
  predicted: readonly ClientPoint[],
  maxPoints = MAX_PREDICTED_POINTS,
  maxDistancePx = MAX_PREDICTED_DISTANCE_PX,
): ClientPoint[] {
  if (!Number.isFinite(lastReal.x) || !Number.isFinite(lastReal.y)) return [];
  const result: ClientPoint[] = [];
  for (const point of predicted) {
    if (result.length >= maxPoints) break;
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) break;
    if (Math.hypot(point.x - lastReal.x, point.y - lastReal.y) > maxDistancePx) break;
    result.push({ x: point.x, y: point.y });
  }
  return result;
}
