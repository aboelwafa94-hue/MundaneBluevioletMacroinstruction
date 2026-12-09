const TAU = Math.PI * 2;
const ELLIPSE_SEGMENTS = 96;
const EDGE_STEP = 6;

const hasFill = (o) => !!o.fillColor && (o.fillOpacity ?? 1) > 0;

function densify(points, closed) {
  const out = [];
  const count = Math.floor(points.length / 2);
  const total = closed ? count : count - 1;
  for (let i = 0; i < total; i++) {
    const ax = points[i * 2], ay = points[i * 2 + 1];
    const bx = points[((i + 1) % count) * 2], by = points[((i + 1) % count) * 2 + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / EDGE_STEP));
    for (let s = 0; s < steps; s++) out.push(ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps);
  }
  const lastIndex = closed ? 0 : count - 1;
  out.push(points[lastIndex * 2], points[lastIndex * 2 + 1]);
  return out;
}

function rotateAround(points, degrees, cx, cy) {
  if (!degrees) return points;
  const rad = degrees * Math.PI / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const out = [];
  for (let i = 0; i < points.length; i += 2) {
    const dx = points[i] - cx, dy = points[i + 1] - cy;
    out.push(cx + dx * cos - dy * sin, cy + dx * sin + dy * cos);
  }
  return out;
}

function arrowHeadPoints(tipX, tipY, fromX, fromY, width) {
  const length = Math.max(10, width * 3.5);
  const angle = Math.atan2(tipY - fromY, tipX - fromX);
  const spread = 28 * Math.PI / 180;
  return [
    tipX - length * Math.cos(angle - spread), tipY - length * Math.sin(angle - spread),
    tipX, tipY,
    tipX - length * Math.cos(angle + spread), tipY - length * Math.sin(angle + spread),
  ];
}

/** True for recognised/drawn shapes that can be turned into a plain stroke so the eraser can cut them. */
export function canConvertShapeToStroke(o) {
  if (!o || o.hidden || o.solutionCover || o.diagramLayer === 'locked') return false;
  switch (o.type) {
    case 'line':
    case 'arrow':
      return true;
    case 'rect':
    case 'ellipse':
      return !hasFill(o);
    case 'triangle':
    case 'polyline':
      return Array.isArray(o.points) && o.points.length >= 4
        && !o.cloud && !o.heart && !o.crystal
        && !((o.type === 'triangle' || o.closed) && hasFill(o));
    default:
      return false;
  }
}

/**
 * Converts a shape to an equivalent pen stroke (same colour, width, opacity)
 * outlined by points. Returns null when the shape cannot be cut safely
 * (filled shapes, clouds, hearts, crystals, non-shapes).
 */
export function shapeToStroke(o) {
  if (!canConvertShapeToStroke(o)) return null;
  let points;
  let breaks;
  if (o.type === 'line') {
    points = densify([o.x1, o.y1, o.x2, o.y2], false);
  } else if (o.type === 'arrow') {
    points = densify([o.x1, o.y1, o.x2, o.y2], false);
    breaks = [];
    const heads = [arrowHeadPoints(o.x2, o.y2, o.x1, o.y1, o.width)];
    if (o.doubleHead) heads.push(arrowHeadPoints(o.x1, o.y1, o.x2, o.y2, o.width));
    for (const head of heads) { breaks.push(points.length / 2); points = points.concat(head); }
  } else if (o.type === 'rect') {
    const x1 = Math.min(o.x1, o.x2), x2 = Math.max(o.x1, o.x2), y1 = Math.min(o.y1, o.y2), y2 = Math.max(o.y1, o.y2);
    points = rotateAround(densify([x1, y1, x2, y1, x2, y2, x1, y2], true), o.rotation ?? 0, (x1 + x2) / 2, (y1 + y2) / 2);
  } else if (o.type === 'ellipse') {
    const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2;
    const rx = Math.abs(o.x2 - o.x1) / 2, ry = Math.abs(o.y2 - o.y1) / 2;
    const raw = [];
    for (let i = 0; i <= ELLIPSE_SEGMENTS; i++) raw.push(cx + rx * Math.cos(TAU * i / ELLIPSE_SEGMENTS), cy + ry * Math.sin(TAU * i / ELLIPSE_SEGMENTS));
    points = rotateAround(raw, o.rotation ?? 0, cx, cy);
  } else {
    const closed = o.type === 'triangle' || !!o.closed;
    const source = o.points;
    if (Array.isArray(o.breaks) && o.breaks.length) {
      points = [];
      breaks = [];
      const cuts = [0, ...o.breaks.filter((b) => b > 0 && b < source.length / 2), source.length / 2];
      for (let i = 0; i < cuts.length - 1; i++) {
        const part = source.slice(cuts[i] * 2, cuts[i + 1] * 2);
        if (part.length < 4) continue;
        if (points.length) breaks.push(points.length / 2);
        points = points.concat(densify(part, false));
      }
    } else {
      points = densify(source, closed);
    }
  }
  const highlight = !!o.highlightInk;
  const opacity = (o.opacity ?? 1) * (o.strokeOpacity ?? 1);
  return {
    id: o.id,
    type: highlight ? 'highlight' : 'pen',
    color: o.color,
    width: o.width,
    points,
    ...(breaks && breaks.length ? { breaks } : {}),
    ...(highlight ? { opacity: o.opacity ?? 0.4 } : opacity < 1 ? { opacity } : {}),
  };
}
