import type { AnnObj } from './annotations';

/**
 * Keep freehand pen/highlighter thickness stable in screen pixels while the
 * page-space SVG viewBox scales with zoom. Stored annotation widths stay intact.
 */
// Cache per source object so unchanged strokes keep the same reference between
// renders; otherwise AnnShape's memo never hits and every stroke outline is rebuilt
// on every pen move.
const scaledInkCache = new WeakMap<object, { zoom: number; result: object }>();

export function scaleInkStrokeForZoom<T extends AnnObj>(object: T, zoom: number): T {
  if (object.type !== 'pen' && object.type !== 'highlight') return object;
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const cached = scaledInkCache.get(object);
  if (cached && cached.zoom === safeZoom) return cached.result as T;
  const result = { ...object, width: object.width / safeZoom } as T;
  scaledInkCache.set(object, { zoom: safeZoom, result });
  return result;
}
