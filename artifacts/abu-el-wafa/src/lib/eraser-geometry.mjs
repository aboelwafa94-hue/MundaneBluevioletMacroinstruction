import { canConvertShapeToStroke } from './shape-to-stroke.mjs';
const pointCount = (stroke) => Math.floor(stroke.points.length / 2);

function pointAt(stroke, index) {
  return { x: stroke.points[index * 2], y: stroke.points[index * 2 + 1] };
}

function interpolatedPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function interpolatedWidth(stroke, start, end, t) {
  if (!Array.isArray(stroke.widths)) return undefined;
  const a = Number.isFinite(stroke.widths[start]) ? stroke.widths[start] : 1;
  const b = Number.isFinite(stroke.widths[end]) ? stroke.widths[end] : a;
  return a + (b - a) * t;
}

function erasedInterval(a, b, center, radius) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fx = a.x - center.x;
  const fy = a.y - center.y;
  const aa = dx * dx + dy * dy;
  const cc = fx * fx + fy * fy - radius * radius;
  if (aa < 1e-12) return cc <= 0 ? [0, 1] : null;
  const bb = 2 * (fx * dx + fy * dy);
  const discriminant = bb * bb - 4 * aa * cc;
  if (discriminant < 0) return cc <= 0 ? [0, 1] : null;
  const root = Math.sqrt(Math.max(0, discriminant));
  const start = Math.max(0, (-bb - root) / (2 * aa));
  const end = Math.min(1, (-bb + root) / (2 * aa));
  return end > start ? [start, end] : null;
}

function mergeIntervals(intervals) {
  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of intervals) {
    const last = merged.at(-1);
    if (last && interval[0] <= last[1] + 1e-8) last[1] = Math.max(last[1], interval[1]);
    else merged.push([...interval]);
  }
  return merged;
}

function visibleIntervals(a, b, eraserSamples, strokeRadius) {
  const erased = [];
  for (const sample of eraserSamples) {
    const radius = Math.max(0, sample.radius) + strokeRadius;
    const interval = erasedInterval(a, b, sample, radius);
    if (interval) erased.push(interval);
  }
  const merged = mergeIntervals(erased);
  const visible = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor + 1e-8) visible.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < 1 - 1e-8) visible.push([cursor, 1]);
  return visible;
}

function buildRun(stroke, points, widths, nibRotations, tilts, id) {
  return {
    ...stroke,
    id,
    points,
    ...(widths ? { widths } : {}),
    ...(nibRotations ? { nibRotations } : {}),
    ...(tilts ? { tilts } : {}),
    ...(stroke.breaks ? { breaks: undefined } : {}),
  };
}

function interpolatedSample(values, start, end, t) {
  if (!Array.isArray(values)) return undefined;
  const a = Number.isFinite(values[start]) ? values[start] : 0;
  const b = Number.isFinite(values[end]) ? values[end] : a;
  return a + (b - a) * t;
}

function interpolatedRotation(values, start, end, t) {
  if (!Array.isArray(values)) return undefined;
  const a = Number.isFinite(values[start]) ? values[start] : 0;
  const b = Number.isFinite(values[end]) ? values[end] : a;
  const delta = ((b - a + 540) % 360) - 180;
  return a + delta * t;
}

/**
 * Clips only the parts of a pen/highlighter path covered by the eraser's
 * sampled circular sweep. Coordinates and radii use the same page-space units
 * as StrokeObj.points, so viewer zoom/pan never gets applied twice.
 */
export function eraseStrokePartially(stroke, samples, createId) {
  const count = pointCount(stroke);
  if (count < 2 || !samples.length) {
    if (!count || !samples.length) return [stroke];
    const point = pointAt(stroke, 0);
    const erased = samples.some((sample) =>
      Math.hypot(point.x - sample.x, point.y - sample.y) <= Math.max(0, sample.radius) + stroke.width / 2);
    return erased ? [] : [stroke];
  }

  const breaks = new Set((stroke.breaks ?? []).filter((index) => Number.isInteger(index) && index > 0 && index < count));
  const runs = [];
  let points = [];
  let widths = stroke.widths ? [] : undefined;
  let nibRotations = stroke.nibRotations ? [] : undefined;
  let tilts = stroke.tilts ? [] : undefined;
  let changed = false;
  let nextRunId = stroke.id;

  const flush = () => {
    if (points.length >= 4) {
      runs.push(buildRun(stroke, points, widths, nibRotations, tilts, nextRunId));
      nextRunId = createId();
    }
    points = [];
    widths = stroke.widths ? [] : undefined;
    nibRotations = stroke.nibRotations ? [] : undefined;
    tilts = stroke.tilts ? [] : undefined;
  };
  const append = (point, pressureWidth, nibRotation, tilt) => {
    const lastIndex = points.length / 2 - 1;
    if (lastIndex < 0 || Math.hypot(points[lastIndex * 2] - point.x, points[lastIndex * 2 + 1] - point.y) > 1e-8) {
      points.push(point.x, point.y);
      if (widths) widths.push(pressureWidth ?? 1);
      if (nibRotations) nibRotations.push(nibRotation ?? 0);
      if (tilts) tilts.push(tilt ?? 0);
    }
  };
  const appendPiece = (start, end, a, b, index) => {
    const from = interpolatedPoint(a, b, start);
    const to = interpolatedPoint(a, b, end);
    if (start > 1e-8 && points.length) flush();
    append(
      from,
      interpolatedWidth(stroke, index - 1, index, start),
      interpolatedRotation(stroke.nibRotations, index - 1, index, start),
      interpolatedSample(stroke.tilts, index - 1, index, start),
    );
    append(
      to,
      interpolatedWidth(stroke, index - 1, index, end),
      interpolatedRotation(stroke.nibRotations, index - 1, index, end),
      interpolatedSample(stroke.tilts, index - 1, index, end),
    );
    if (end < 1 - 1e-8) flush();
  };

  for (let index = 1; index < count; index++) {
    if (breaks.has(index)) {
      flush();
      continue;
    }
    const a = pointAt(stroke, index - 1);
    const b = pointAt(stroke, index);
    const pressureStart = stroke.widths?.[index - 1] ?? 1;
    const pressureEnd = stroke.widths?.[index] ?? pressureStart;
    const strokeRadius = Math.max(0.25, stroke.width * (pressureStart + pressureEnd) / 4);
    const visible = visibleIntervals(a, b, samples, strokeRadius);
    if (visible.length !== 1 || visible[0][0] > 1e-8 || visible[0][1] < 1 - 1e-8) changed = true;
    if (!visible.length) {
      flush();
      changed = true;
      continue;
    }
    for (const [start, end] of visible) appendPiece(start, end, a, b, index);
  }
  flush();
  if (!changed) return [stroke];
  return runs;
}

const SHAPE_TYPES = new Set(['line', 'arrow', 'rect', 'ellipse', 'triangle', 'polyline']);

export function isEraserTarget(object, mode, onlyHighlighter = false) {
  if (onlyHighlighter) return object.type === 'highlight' || (SHAPE_TYPES.has(object.type) && !!object.highlightInk);
  if (mode === 'area') return object.type === 'pen' || object.type === 'highlight' || canConvertShapeToStroke(object);
  if (mode === 'stroke') return object.type === 'pen' || object.type === 'highlight' || SHAPE_TYPES.has(object.type);
  return true;
}

/**
 * Add interpolated circles along a pointer move. Sensitivity changes sample
 * density only; it never changes the eraser's displayed or effective radius.
 */
export function sampleEraserSweep(previous, next, sensitivity = 100) {
  if (!previous) return [next];
  const distance = Math.hypot(next.x - previous.x, next.y - previous.y);
  const radius = Math.max(0.5, Math.min(previous.radius, next.radius));
  const normalizedSensitivity = Math.max(50, Math.min(200, sensitivity));
  const spacing = Math.max(0.5, radius * (1.5 - normalizedSensitivity / 200));
  const steps = Math.min(4096, Math.max(1, Math.ceil(distance / spacing)));
  return Array.from({ length: steps }, (_, index) => {
    const ratio = (index + 1) / steps;
    return {
      x: previous.x + (next.x - previous.x) * ratio,
      y: previous.y + (next.y - previous.y) * ratio,
      radius: previous.radius + (next.radius - previous.radius) * ratio,
    };
  });
}
