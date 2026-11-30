import type { StrokeObj } from './annotations';
import { fountainOutline, isDotSegment, strokePath } from './annotations';

export interface CapCircle { cx: number; cy: number; r: number }

/** End-cap (and dot) circles for a pressure stroke. Shared by PenStroke and the live layer. */
export function variableStrokeCapCircles(o: StrokeObj, dotFloor = false): CapCircle[] {
  if ((o.roundness ?? 100) < 50 || !o.points.length) return [];
  const pointCount = Math.floor(o.points.length / 2);
  const boundaries = [0, ...(o.breaks ?? []), pointCount];
  const capIndexes = new Set<number>();
  const dotIndexes = new Set<number>();
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i]!;
    const end = Math.max(start, boundaries[i + 1]! - 1);
    capIndexes.add(start);
    capIndexes.add(end);
    if (dotFloor && isDotSegment(o.points.slice(start * 2, (end + 1) * 2), o.width)) {
      for (let k = start; k <= end; k++) dotIndexes.add(k);
    }
  }
  return [...capIndexes].map((index) => {
    const factor = o.widths?.[index] ?? 1;
    const radius = Math.max(0, o.width * (dotIndexes.has(index) ? Math.max(1, factor) : factor) / 2);
    return { cx: o.points[index * 2]!, cy: o.points[index * 2 + 1]!, r: radius };
  });
}

/** Only the plain pen brush is drawn by the live layer; every other brush keeps the React path. */
export function canUseLiveStroke(o: StrokeObj): boolean {
  return o.type === 'pen' && (!o.brush || o.brush === 'pen') && !o.brushPresetId;
}

export interface LiveStrokeParts {
  d: string;
  fill: boolean;
  caps: CapCircle[];
  color: string;
  opacity: number;
  width: number;
}

/** Same geometry PenStroke renders for the plain pen brush, as plain data. */
export function liveStrokeParts(o: StrokeObj): LiveStrokeParts | null {
  if (!canUseLiveStroke(o)) return null;
  const opacity = Math.max(0, Math.min(1, o.opacity ?? 1));
  if (o.widths) {
    return {
      d: fountainOutline(o.points, o.widths, o.width, o.breaks, true), fill: true,
      caps: variableStrokeCapCircles(o, true), color: o.color, opacity, width: o.width,
    };
  }
  return { d: strokePath(o.points, o.breaks), fill: false, caps: [], color: o.color, opacity, width: o.width };
}
