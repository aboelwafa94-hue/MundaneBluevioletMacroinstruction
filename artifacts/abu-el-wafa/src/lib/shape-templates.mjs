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
const TEMPLATES = [
  { kind: 'roundrect', build: (w, h) => [roundRect(w, h, Math.min(w, h) * 0.22)] },
  { kind: 'plus', build: (w, h) => [plusUnit(w, h)] },
  {
    kind: 'semicircle',
    build: (w, h) => [halfEllipse(w, h), transform(halfEllipse(w, h), w, h, 'flipY'),
      halfEllipse(h, w).map(([x, y]) => [y, x]), halfEllipse(h, w).map(([x, y]) => [h - y, x]).map(([x, y]) => [w - x, y])]
  },
  {
    kind: 'crescent',
    build: (w, h) => [crescent(w, h), transform(crescent(w, h), w, h, 'flipX'),
      crescent(h, w).map(([x, y]) => [y, x]), crescent(h, w).map(([x, y]) => [y, x]).map(([x, y]) => [x, h - y])]
  },
  { kind: 'bubble', build: (w, h) => [bubble(w, h, false), bubble(w, h, true)] },
  {
    kind: 'blockarrow',
    build: (w, h) => [unit(BLOCK_ARROW)(w, h), unit(BLOCK_ARROW)(w, h).map(([x, y]) => [x, h - y]),
      unit(BLOCK_ARROW)(h, w).map(([x, y]) => [y, x]), unit(BLOCK_ARROW)(h, w).map(([x, y]) => [h - y, x]).map(([x, y]) => [w - x, y])]
  },
  { kind: 'bolt', build: (w, h) => [unit(BOLT)(w, h), unit(BOLT)(w, h).map(([x, y]) => [w - x, y])] },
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
