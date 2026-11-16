import type { AnnObj } from './annotations';

/**
 * Keep freehand pen/highlighter thickness stable in screen pixels while the
 * page-space SVG viewBox scales with zoom. Stored annotation widths stay intact.
 */
export function scaleInkStrokeForZoom<T extends AnnObj>(object: T, zoom: number): T {
  if (object.type !== 'pen' && object.type !== 'highlight') return object;
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return { ...object, width: object.width / safeZoom } as T;
}
