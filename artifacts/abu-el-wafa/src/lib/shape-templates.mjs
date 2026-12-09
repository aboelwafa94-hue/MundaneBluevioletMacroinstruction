// Template matching for single-stroke closed shapes (rounded rectangle, plus, semicircle, crescent,
// speech bubble, block arrow, lightning bolt). Templates are generated in the drawn box's own pixel
// space, so the clean result keeps the drawn size and aspect.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function resample(points, count, closed) {
  const pts = closed ? [...points, points[0]] : points;
  const lengths = [0];
  for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + dist(pts[i - 1], pts[i]));
  const total = lengths[lengths.length - 1];
  if (!total) return null;
  const out = [];
  let seg = 1;
  for (let i = 0; i < count; i++) {
    const target = (total * i) / (closed ? count : count - 1);
    while (seg < lengths.length - 1 && lengths[seg] < target) seg++;
    const span = lengths[seg] - lengths[seg - 1] || 1;
    const t = Math.max(0, Math.min(1, (target - lengths[seg - 1]) / span));
    out.push([pts[seg - 1][0] + (pts[seg][0] - pts[seg - 1][0]) * t, pts[seg - 1][1] + (pts[seg][1] - pts[seg - 1][1]) * t]);
  }
  return out;
}

function arc(cx, cy, rx, ry, a0, a1, steps) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / steps;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

function roundRect(w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2);
  return [
    ...arc(w - r, r, r, r, -Math.PI / 2, 0, 10), ...arc(w - r, h - r, r, r, 0, Math.PI / 2, 10),
    ...arc(r, h - r, r, r, Math.PI / 2, Math.PI, 10), ...arc(r, r, r, r, Math.PI, Math.PI * 1.5, 10),
  ];
}

// Unit-box polygons (0..1) scaled to the drawn box.
const unit = (pts) => (w, h) => pts.map(([x, y]) => [x * w, y * h]);
const plusUnit = (w, h) => {
  const a = 0.34;
  const x0 = (1 - a) / 2, x1 = (1 + a) / 2;
  return [[x0, 0], [x1, 0], [x1, x0], [1, x0], [1, x1], [x1, x1], [x1, 1], [x0, 1], [x0, x1], [0, x1], [0, x0], [x0, x0]]
    .map(([x, y]) => [x * w, y * h]);
};
const BLOCK_ARROW = [[0.5, 0], [1, 0.45], [0.7, 0.45], [0.7, 1], [0.3, 1], [0.3, 0.45], [0, 0.45]];
const BOLT = [[0.6, 0], [0.2, 0.55], [0.47, 0.55], [0.35, 1], [0.85, 0.4], [0.58, 0.4], [0.78, 0]];

function halfEllipse(w, h) { return [...arc(w / 2, h, w / 2, h, Math.PI, Math.PI * 2, 40)]; }
function crescent(w, h) {
  // Unit crescent opening to the right: outer circle R=1, inner circle r=0.82 shifted by 0.45.
  const R = 1, r = 0.82, d = 0.45;
  const ix = (R * R - r * r + d * d) / (2 * d), iy = Math.sqrt(R * R - ix * ix);
  const a0 = Math.atan2(iy, ix);
  const outer = arc(0, 0, R, R, a0, Math.PI * 2 - a0, 48);
  const b0 = Math.atan2(-iy, ix - d);
  const inner = arc(d, 0, r, r, b0, b0 - (Math.PI * 2 - 2 * Math.abs(b0)), 40);
  const pts = [...outer, ...inner];
  const minX = -1, maxX = ix, minY = -1, maxY = 1;
  return pts.map(([x, y]) => [((x - minX) / (maxX - minX)) * w, ((y - minY) / (maxY - minY)) * h]);
}
function bubble(w, h, mirror) {
  const bodyH = h * 0.78;
  const body = roundRect(w, bodyH, Math.min(w, bodyH) * 0.2);
  // insert the tail along the bottom edge: body runs clockwise from the top-right corner
  const tailL = mirror ? w * 0.62 : w * 0.16, tailR = mirror ? w * 0.84 : w * 0.38, tip = mirror ? [w * 0.9, h] : [w * 0.08, h];
  const out = [];
  let inserted = false;
  for (let i = 0; i < body.length; i++) {
    out.push(body[i]);
    const next = body[(i + 1) % body.length];
    if (!inserted && Math.abs(body[i][1] - bodyH) < 1e-6 && Math.abs(next[1] - bodyH) < 1e-6 && body[i][0] > next[0]) {
      // bottom edge goes right to left
      out.push([tailR, bodyH], tip, [tailL, bodyH]);
      inserted = true;
    }
  }
  return out;
}

const transform = (pts, w, h, kind) => pts.map(([x, y]) => {
  if (kind === 'flipX') return [w - x, y];
  if (kind === 'flipY') return [x, h - y];
  if (kind === 'rot90') return [h - y, x];
  return [x, y];
});

// Each entry builds a closed outline for a box of size w x h.
const rotated = (pts, w, h) => pts.map(([x, y]) => [h - y, x]);
const unitPoly = (u, w, h) => u.map(([x, y]) => [x * w, y * h]);
const fourWay = (u) => (w, h) => [unitPoly(u, w, h), unitPoly(u, w, h).map(([x, y]) => [x, h - y]),
  unitPoly(u, h, w).map(([x, y]) => [y, x]), unitPoly(u, h, w).map(([x, y]) => [w - y, x])];
const flipFour = (f) => (w, h) => [f(w, h), transform(f(w, h), w, h, 'flipY'),
  f(h, w).map(([x, y]) => [y, x]), f(h, w).map(([x, y]) => [w - y, x])];

/** Lemniscate (figure eight lying on its side) filling a w x h box, starting and ending at the right tip. */
const lemniscate = (w, h) => Array.from({ length: 72 }, (_, i) => { const t = (2 * Math.PI * i) / 72; return [(w * (1 + Math.cos(t))) / 2, (h * (1 + Math.sin(2 * t))) / 2]; });

// Each entry builds the closed outlines (one per orientation) for a box of size w x h. The tag marks the entry.
const TEMPLATES = [
  { kind: 'roundrect', build: (w, h) => [0.13, 0.2, 0.28, 0.36].map((k) => roundRect(w, h, Math.min(w, h) * k)) }, // @roundrect
  { kind: 'plus', build: (w, h) => [plusUnit(w, h)] }, // @plus
  { kind: 'semicircle', build: flipFour((w, h) => halfEllipse(w, h)) }, // @semicircle
  { kind: 'crescent', build: (w, h) => [crescent(w, h), transform(crescent(w, h), w, h, 'flipX'), crescent(h, w).map(([x, y]) => [y, x]), crescent(h, w).map(([x, y]) => [y, x]).map(([x, y]) => [x, h - y])] }, // @crescent
  { kind: 'bubble', build: (w, h) => [bubble(w, h, false), bubble(w, h, true)] }, // @bubble
  { kind: 'blockarrow', build: fourWay(BLOCK_ARROW) }, // @blockarrow
  { kind: 'infinity', wide: true, build: (w, h) => [lemniscate(w, h)] }, // @infinity
  { kind: 'bolt', build: (w, h) => [unit(BOLT)(w, h), unit(BOLT)(w, h).map(([x, y]) => [w - x, y])] }, // @bolt
];

function chamfer(a, b) {
  let sum = 0, worst = 0;
  for (const p of a) {
    let best = Infinity;
    for (const q of b) { const d = dist(p, q); if (d < best) best = d; }
    sum += best;
    if (best > worst) worst = best;
  }
  return { mean: sum / a.length, worst };
}

/** Best matching template for a closed stroke, or null. `box` has minX/minY/width/height. */
export function matchShapeTemplate(points, box, { maxMean = 0.028, maxWorst = 0.09 } = {}) {
  const w = box.width, h = box.height;
  const diagonal = Math.hypot(w, h);
  if (w < 12 || h < 12) return null;
  const stroke = resample(points.map((p) => [p.x - box.minX, p.y - box.minY]), 72, true);
  if (!stroke) return null;
  let best = null;
  for (const template of TEMPLATES) {
    if (template.wide && w < h * 1.4) continue;
    for (const outline of template.build(w, h)) {
      const dense = resample(outline, 160, true);
      if (!dense) continue;
      const forward = chamfer(stroke, dense), backward = chamfer(dense, stroke);
      const mean = (forward.mean + backward.mean) / 2 / diagonal;
      const worst = Math.max(forward.worst, backward.worst) / diagonal;
      if (!best || mean < best.mean) best = { kind: template.kind, mean, worst, outline };
    }
  }
  if (!best || best.mean > maxMean || best.worst > maxWorst) return null;
  const sharp = best.kind === 'roundrect'
    ? corners(stroke, w, h) >= Math.min(w, h) * 0.06
    : true;
  if (!sharp) return null;
  return {
    kind: best.kind,
    score: best.mean,
    points: best.outline.map(([x, y]) => [x + box.minX, y + box.minY]),
  };
}

// Rounded rectangles must stay clear of the box corners; a sharp rectangle touches them.
function corners(stroke, w, h) {
  const cs = [[0, 0], [w, 0], [w, h], [0, h]];
  return Math.min(...cs.map((c) => Math.min(...stroke.map((p) => dist(p, c)))));
}

// ---------------------------------------------------------------------------------------------------------
// Open single-stroke symbols (check mark, X mark, brackets). Same idea as above: a clean outline built for
// the drawn box, accepted when the stroke follows it closely.

function catmull(points, perSegment = 8) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

const scaleTo = (pts, w, h) => pts.map(([x, y]) => [x * w, y * h]);
const mirrorX = (pts) => pts.map(([x, y]) => [1 - x, y]);
const CURLY = [[1, 0], [0.74, 0.02], [0.55, 0.1], [0.5, 0.22], [0.5, 0.38], [0.38, 0.46], [0.16, 0.49], [0, 0.5], [0.16, 0.51], [0.38, 0.54], [0.5, 0.62], [0.5, 0.78], [0.55, 0.9], [0.74, 0.98], [1, 1]];
const PAREN = Array.from({ length: 25 }, (_, i) => { const y = i / 24; return [1 - 4 * y * (1 - y), y]; });
const SQUARE = [[1, 0], [0, 0], [0, 1], [1, 1]];
const ANGLE = [[1, 0], [0, 0.5], [1, 1]];

const CHECK = [0.22, 0.32, 0.42].flatMap((apex) => [0.42, 0.56].map((startY) => (
  { kind: 'check', tall: false, straight: true, unit: [[0, startY], [apex, 1], [1, 0]] })));
const XMARK = [[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([sx, sy]) => [0, 1].map((connector) => {
  const start = [sx, sy], end = [1 - sx, 1 - sy];
  const corner = connector ? [end[0], start[1]] : [start[0], end[1]];
  return { kind: 'xmark', tall: false, xmark: true, unit: [start, end, corner, [1 - corner[0], 1 - corner[1]]] };
}));

const OPEN_TEMPLATES = [
  ...CHECK, // @check
  ...XMARK, // @xmark
  { kind: 'bracket-square', tall: true, straight: true, unit: SQUARE }, // @square
  { kind: 'bracket-square', tall: true, straight: true, unit: mirrorX(SQUARE) }, // @square
  { kind: 'paren', tall: true, smooth: true, unit: PAREN }, // @paren
  { kind: 'paren', tall: true, smooth: true, unit: mirrorX(PAREN) }, // @paren
  { kind: 'bracket-curly', tall: true, smooth: true, unit: CURLY }, // @curly
  { kind: 'bracket-curly', tall: true, smooth: true, unit: mirrorX(CURLY) }, // @curly
  { kind: 'infinity', tall: false, wide: true, smooth: false, unit: null, build: lemniscate }, // @infinity
  { kind: 'bracket-angle', tall: false, straight: true, unit: ANGLE }, // @angle
  { kind: 'bracket-angle', tall: false, straight: true, unit: mirrorX(ANGLE) }, // @angle
];

/** Best matching open symbol for a single stroke, or null. `box` has minX/minY/width/height. */
export function matchOpenTemplate(points, box, { maxMean = 0.03, maxWorst = 0.085 } = {}) {
  const w = box.width, h = box.height;
  const diagonal = Math.hypot(w, h);
  if (diagonal < 30) return null;
  const stroke = resample(points.map((p) => [p.x - box.minX, p.y - box.minY]), 64, false);
  if (!stroke) return null;
  let best = null;
  for (const template of OPEN_TEMPLATES) {
    if (template.tall && h < w * 1.5) continue;
    if (template.wide && w < h * 1.4) continue;
    const outline = template.build ? template.build(w, h) : template.smooth ? catmull(scaleTo(template.unit, w, h)) : scaleTo(template.unit, w, h);
    const dense = resample(outline, 200, false);
    if (!dense) continue;
    const forward = chamfer(stroke, dense), backward = chamfer(dense, stroke);
    const mean = (forward.mean + backward.mean) / 2 / diagonal;
    const worst = Math.max(forward.worst, backward.worst) / diagonal;
    if (worst > maxWorst || mean > maxMean) continue;
    if (!best || mean < best.mean) best = { template, mean, outline };
  }
  if (!best) return null;
  const { template } = best;
  const shift = (list) => list.map(([x, y]) => [x + box.minX, y + box.minY]);
  if (template.xmark) {
    // Drawn as two clean diagonals; the connector stays out of the result.
    return { kind: 'xmark', score: best.mean, points: shift([[0, 0], [w, h], [w, 0], [0, h]]), breaks: [2], straight: false, smooth: false };
  }
  return { kind: template.kind, score: best.mean, points: shift(best.outline), breaks: null, straight: !!template.straight, smooth: !!template.smooth };
}
