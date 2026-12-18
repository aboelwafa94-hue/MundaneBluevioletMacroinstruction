import type { StrokeObj } from './annotations';
import { fountainOutline, isDotSegment, strokePath } from './annotations';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Finished outline chunk size (points). Chunks overlap by two vertices so no seam shows. */
export const LIVE_CHUNK_POINTS = 24;
const MIN_INCREMENTAL_POINTS = 12;

export interface CapCircle { cx: number; cy: number; r: number }

/** End-cap (and dot) circles for a pressure stroke. Shared by PenStroke and the live layer. */
export function variableStrokeCapCircles(
  o: StrokeObj,
  dotFloor = false,
  visualTailPoints: readonly number[] = [],
  visualTailWidths: readonly number[] = [],
): CapCircle[] {
  if ((o.roundness ?? 100) < 50 || !o.points.length) return [];
  const storedPointCount = Math.floor(o.points.length / 2);
  const pointCount = storedPointCount + Math.floor(visualTailPoints.length / 2);
  const coordinate = (index: number, axis: 0 | 1) => index < storedPointCount
    ? o.points[index * 2 + axis]!
    : visualTailPoints[(index - storedPointCount) * 2 + axis]!;
  const widthFactor = (index: number) => index < (o.widths?.length ?? 0)
    ? o.widths?.[index] ?? 1
    : visualTailWidths[index - (o.widths?.length ?? 0)] ?? o.widths?.at(-1) ?? 1;
  const boundaries = [0, ...(o.breaks ?? []), pointCount];
  const capIndexes = new Set<number>();
  const dotIndexes = new Set<number>();
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i]!;
    const end = Math.max(start, boundaries[i + 1]! - 1);
    capIndexes.add(start);
    capIndexes.add(end);
    const segmentPoints = visualTailPoints.length
      ? Array.from({ length: (end - start + 1) * 2 }, (_, index) =>
        coordinate(start + Math.floor(index / 2), index % 2 as 0 | 1))
      : o.points.slice(start * 2, (end + 1) * 2);
    if (dotFloor && isDotSegment(segmentPoints, o.width)) {
      for (let k = start; k <= end; k++) dotIndexes.add(k);
    }
  }
  return [...capIndexes].map((index) => {
    const factor = widthFactor(index);
    const radius = Math.max(0, o.width * (dotIndexes.has(index) ? Math.max(1, factor) : factor) / 2);
    return { cx: coordinate(index, 0), cy: coordinate(index, 1), r: radius };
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

export interface PlainStrokeFrame {
  /** Newly frozen SVG path chunks. Each contains at most LIVE_CHUNK_POINTS quadratic segments. */
  chunks: string[];
  /** The short, replaceable tail, including any display-only predicted samples. */
  tail: string;
  /** First quadratic control point not yet frozen. */
  nextControl: number;
}

function plainStrokePathRange(
  points: number[],
  fromControl: number,
  toControl: number,
  visualTailPoints: readonly number[] = [],
) {
  const storedPointCount = Math.floor(points.length / 2);
  const point = (index: number, axis: 0 | 1) => index < storedPointCount
    ? points[index * 2 + axis]!
    : visualTailPoints[(index - storedPointCount) * 2 + axis]!;
  const startX = fromControl <= 1
    ? point(0, 0)
    : (point(fromControl - 1, 0) + point(fromControl, 0)) / 2;
  const startY = fromControl <= 1
    ? point(0, 1)
    : (point(fromControl - 1, 1) + point(fromControl, 1)) / 2;
  let d = `M${startX} ${startY}`;
  for (let i = fromControl; i <= toControl; i++) {
    const midX = (point(i, 0) + point(i + 1, 0)) / 2;
    const midY = (point(i, 1) + point(i + 1, 1)) / 2;
    d += `Q${point(i, 0)} ${point(i, 1)} ${midX} ${midY}`;
  }
  return d;
}

/**
 * Freeze stable quadratic commands for a uniform pen and rebuild only its short
 * tail. This keeps an unpressured TACT/mouse stroke from reparsing its full path
 * on every input event, while preserving the same curve as strokePath().
 */
export function plainStrokeFrame(
  points: number[],
  realCount: number,
  emittedControls: number,
  visualTailPoints: readonly number[] = [],
): PlainStrokeFrame {
  const count = Math.floor(points.length / 2) + Math.floor(visualTailPoints.length / 2);
  if (count < 2) return { chunks: [], tail: strokePath(points), nextControl: 1 };

  const lastStableControl = Math.min(count - 2, Math.floor(realCount) - 2);
  let nextControl = Math.max(1, Math.min(emittedControls, lastStableControl + 1));
  const chunks: string[] = [];
  while (lastStableControl - nextControl + 1 >= LIVE_CHUNK_POINTS) {
    const endControl = nextControl + LIVE_CHUNK_POINTS - 1;
    chunks.push(plainStrokePathRange(points, nextControl, endControl, visualTailPoints));
    nextControl = endControl + 1;
  }

  const tailEndControl = count - 2;
  const storedPointCount = Math.floor(points.length / 2);
  const lastPointIndex = count - 1;
  const lastX = lastPointIndex < storedPointCount
    ? points[lastPointIndex * 2]!
    : visualTailPoints[(lastPointIndex - storedPointCount) * 2]!;
  const lastY = lastPointIndex < storedPointCount
    ? points[lastPointIndex * 2 + 1]!
    : visualTailPoints[(lastPointIndex - storedPointCount) * 2 + 1]!;
  const tail = `${plainStrokePathRange(points, nextControl, tailEndControl, visualTailPoints)}L${lastX} ${lastY}`;
  return { chunks, tail, nextControl };
}

type Pt = { l: string; r: string };

/** One outline vertex pair, same math as fountainSegmentOutline (non-dot). Final once point i+1 exists. */
export function penOutlineVertex(
  p: number[],
  ws: number[],
  w: number,
  i: number,
  n: number,
  visualTailPoints: readonly number[] = [],
  visualTailWidths: readonly number[] = [],
): Pt {
  const storedPointCount = Math.floor(p.length / 2);
  const coordinate = (index: number, axis: 0 | 1) => index < storedPointCount
    ? p[index * 2 + axis]!
    : visualTailPoints[(index - storedPointCount) * 2 + axis]!;
  const widthFactor = (index: number) => index < ws.length
    ? ws[index] ?? 1
    : visualTailWidths[index - ws.length] ?? ws.at(-1) ?? 1;
  const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
  let tx = coordinate(b, 0) - coordinate(a, 0), ty = coordinate(b, 1) - coordinate(a, 1);
  const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
  const taper = Math.min(1, (i + 1) / 3, (n - i) / 3);
  const r = (w * widthFactor(i) * (0.35 + 0.65 * taper)) / 2;
  const x = coordinate(i, 0), y = coordinate(i, 1);
  return {
    l: `${(x - ty * r).toFixed(2)} ${(y + tx * r).toFixed(2)}`,
    r: `${(x + ty * r).toFixed(2)} ${(y - tx * r).toFixed(2)}`,
  };
}

/** Polygon over vertices from..to (inclusive); n is the point count used for tangents/taper. */
export function penOutlineRange(
  p: number[],
  ws: number[],
  w: number,
  from: number,
  to: number,
  n: number,
  visualTailPoints: readonly number[] = [],
  visualTailWidths: readonly number[] = [],
): string {
  const left: string[] = [], right: string[] = [];
  for (let i = from; i <= to; i++) {
    const v = penOutlineVertex(p, ws, w, i, n, visualTailPoints, visualTailWidths);
    left.push(v.l); right.push(v.r);
  }
  return `M${left.join('L')}L${right.reverse().join('L')}Z`;
}

/**
 * Paints the plain-pen live stroke into an SVG group. Uniform strokes and
 * pressure strokes without breaks freeze stable geometry into chunks; only the
 * short tail is rebuilt per move. Dot-sized strokes and strokes with breaks use
 * the existing full-path fallback.
 */
export function createLivePenRenderer(group: SVGGElement) {
  let mode: 'none' | 'full' | 'inc' | 'plain-inc' = 'none';
  let emitted = 0;
  let emittedPlainControls = 1;
  let key = '';
  let notDot = false;
  let dotCheckedCount = 0;
  let dotPathLength = 0;
  let tail: SVGPathElement | null = null;
  const caps: SVGCircleElement[] = [];

  const clear = () => {
    while (group.firstChild) group.removeChild(group.firstChild);
    caps.length = 0;
    tail = null;
    emitted = 0;
    emittedPlainControls = 1;
    notDot = false;
    dotCheckedCount = 0;
    dotPathLength = 0;
  };
  const newPath = (before: Node | null) => {
    const el = document.createElementNS(SVG_NS, 'path');
    group.insertBefore(el, before);
    return el;
  };
  const stylePlainPath = (path: SVGPathElement, stroke: StrokeObj) => {
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', stroke.color);
    path.setAttribute('stroke-width', String(stroke.width));
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
  };

  return {
    /** stroke = what to draw (may end with display-only predicted points); realCount = real points in it. */
    update(
      stroke: StrokeObj,
      realCount: number,
      visualTailPoints: readonly number[] = [],
      visualTailWidths: readonly number[] = [],
    ): boolean {
      if (!canUseLiveStroke(stroke)) return false;
      const opacity = Math.max(0, Math.min(1, stroke.opacity ?? 1));
      group.setAttribute('opacity', String(opacity));
      const n = stroke.points.length / 2 + Math.floor(visualTailPoints.length / 2);
      const ws = stroke.widths;
      const hasBreaks = !!(stroke.breaks && stroke.breaks.length);
      const canPlainInc = !ws && !hasBreaks && realCount > 0 && realCount <= n;
      if (canPlainInc) {
        const nextKey = `${stroke.width}|${stroke.color}`;
        if (mode !== 'plain-inc' || key !== nextKey) {
          clear();
          mode = 'plain-inc';
          key = nextKey;
        }
        const frame = plainStrokeFrame(stroke.points, realCount, emittedPlainControls, visualTailPoints);
        for (const d of frame.chunks) {
          const chunk = newPath(tail);
          chunk.setAttribute('d', d);
          stylePlainPath(chunk, stroke);
        }
        if (!tail) tail = newPath(null);
        tail.setAttribute('d', frame.tail);
        stylePlainPath(tail, stroke);
        emittedPlainControls = frame.nextControl;
        return true;
      }
      const canInc = !!ws && !(stroke.breaks && stroke.breaks.length) && realCount >= MIN_INCREMENTAL_POINTS
        && realCount <= n && ws.length >= realCount;
      if (canInc && !notDot) {
        for (let index = Math.max(1, dotCheckedCount); index < realCount; index++) {
          dotPathLength += Math.hypot(
            stroke.points[index * 2]! - stroke.points[(index - 1) * 2]!,
            stroke.points[index * 2 + 1]! - stroke.points[(index - 1) * 2 + 1]!,
          );
        }
        dotCheckedCount = realCount;
        if (dotPathLength >= stroke.width * 1.5) notDot = true;
      }
      if (canInc && notDot) {
        const nextKey = `${stroke.width}|${stroke.color}`;
        if (mode !== 'inc' || key !== nextKey) { clear(); mode = 'inc'; key = nextKey; notDot = true; }
        const p = stroke.points;
        const finals = Math.max(0, realCount - 2);
        while (finals - emitted >= LIVE_CHUNK_POINTS) {
          const chunk = newPath(tail);
          chunk.setAttribute('d', penOutlineRange(p, ws!, stroke.width, Math.max(0, emitted - 2), emitted + LIVE_CHUNK_POINTS - 1, realCount));
          chunk.setAttribute('fill', stroke.color); chunk.setAttribute('fill-opacity', '1');
          emitted += LIVE_CHUNK_POINTS;
        }
        if (!tail) { tail = newPath(group.firstChild); tail.setAttribute('fill', stroke.color); tail.setAttribute('fill-opacity', '1'); }
        tail.setAttribute('d', penOutlineRange(
          p, ws!, stroke.width, Math.max(0, emitted - 2), n - 1, n, visualTailPoints, visualTailWidths,
        ));
        const capList = variableStrokeCapCircles(stroke, false, visualTailPoints, visualTailWidths);
        while (caps.length > capList.length) caps.pop()!.remove();
        capList.forEach((cap, index) => {
          let circle = caps[index];
          if (!circle) { circle = document.createElementNS(SVG_NS, 'circle'); caps[index] = circle; group.appendChild(circle); }
          circle.setAttribute('cx', String(cap.cx)); circle.setAttribute('cy', String(cap.cy));
          circle.setAttribute('r', String(cap.r)); circle.setAttribute('fill', stroke.color);
        });
        return true;
      }
      const strokeWithPreview = visualTailPoints.length
        ? {
          ...stroke,
          points: [...stroke.points, ...visualTailPoints],
          ...(stroke.widths ? { widths: [...stroke.widths, ...visualTailWidths] } : {}),
        } as StrokeObj
        : stroke;
      const parts = liveStrokeParts(strokeWithPreview);
      if (!parts) return false;
      if (!canInc || !notDot) {
        if (mode !== 'full') { clear(); mode = 'full'; key = ''; }
        let path = group.firstElementChild as SVGPathElement | null;
        if (!path) { path = newPath(null); }
        path.setAttribute('d', parts.d);
        if (parts.fill) {
          path.setAttribute('fill', parts.color); path.setAttribute('fill-opacity', '1'); path.removeAttribute('stroke');
        } else {
          path.setAttribute('fill', 'none'); path.setAttribute('stroke', parts.color);
          path.setAttribute('stroke-width', String(parts.width));
          path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
        }
        // path is children[0]; caps follow it
        caps.length = 0;
        while (group.children.length > 1) group.lastElementChild!.remove();
        parts.caps.forEach((cap) => {
          const circle = document.createElementNS(SVG_NS, 'circle');
          circle.setAttribute('cx', String(cap.cx)); circle.setAttribute('cy', String(cap.cy));
          circle.setAttribute('r', String(cap.r)); circle.setAttribute('fill', parts.color);
          group.appendChild(circle); caps.push(circle);
        });
        return true;
      }
      return false;
    },
  };
}
