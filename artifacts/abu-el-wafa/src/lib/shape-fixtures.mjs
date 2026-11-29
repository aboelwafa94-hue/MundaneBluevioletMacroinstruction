// Synthetic hand-drawn strokes for the smart-shape tests: dense, slightly jittery, like a real pen stroke.
import { recognizeSmartShape } from './smart-shape-recognition.mjs';

export const flat = (pts) => pts.flatMap((p) => (Array.isArray(p) ? p : [p.x, p.y]));
export const jitter = (pts, amount = 1.4) => pts.map(([x, y], i) => [x + Math.sin(i * 2.3) * amount, y + Math.cos(i * 1.7) * amount]);
export const densify = (pts, per = 14, closed = false) => {
  const list = closed ? [...pts, pts[0]] : pts;
  const out = [];
  for (let i = 0; i < list.length - 1; i++) {
    for (let k = 0; k < per; k++) {
      const t = k / per;
      out.push([list[i][0] + (list[i + 1][0] - list[i][0]) * t, list[i][1] + (list[i + 1][1] - list[i][1]) * t]);
    }
  }
  if (!closed) out.push(list.at(-1));
  return out;
};
export const place = (unit, w, h, ox = 300, oy = 300) => unit.map(([x, y]) => [ox + x * w, oy + y * h]);
export const rotateAround = (pts, angle, cx = 400, cy = 400) => pts.map(([x, y]) => {
  const dx = x - cx, dy = y - cy;
  return [cx + dx * Math.cos(angle) - dy * Math.sin(angle), cy + dx * Math.sin(angle) + dy * Math.cos(angle)];
});
export const ellipse = (rx, ry, n = 90) => Array.from({ length: n }, (_, i) => [rx * Math.cos((2 * Math.PI * i) / n), ry * Math.sin((2 * Math.PI * i) / n)]);

export const shapeOf = (pts) => recognizeSmartShape(flat(jitter(pts)));
export const kindOf = (pts) => { const r = shapeOf(pts); return r ? (r.shapeKind ?? r.type) : null; };

const star = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * i) / 5, r = i % 2 ? 40 : 100; return [300 + r * Math.cos(a), 300 + r * Math.sin(a)]; });
const heart = Array.from({ length: 90 }, (_, i) => { const t = (2 * Math.PI * i) / 90; return [300 + 16 * Math.sin(t) ** 3 * 8, 300 - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 8]; });
const cloud = Array.from({ length: 120 }, (_, i) => { const t = (2 * Math.PI * i) / 120, r = 100 + 14 * Math.sin(t * 8); return [300 + r * Math.cos(t) * 1.4, 300 + r * Math.sin(t)]; });

/** Everyday strokes that must never turn into one of the new symbols (name -> [points, expected type]). */
export const NEGATIVES = {
  circle: [place(ellipse(0.5, 0.5), 200, 200, 400, 400), 'circle'],
  ellipse: [place(ellipse(0.5, 0.5), 280, 160, 400, 400), 'ellipse'],
  square: [densify([[0, 0], [200, 0], [200, 200], [0, 200]], 20, true), 'rect'],
  rectangle: [densify([[0, 0], [260, 0], [260, 150], [0, 150]], 20, true), 'rect'],
  triangle: [densify([[100, 0], [200, 170], [0, 170]], 20, true), 'triangle'],
  star: [densify(star, 12, true), 'star'],
  heart: [heart, 'polyline'],
  cloud: [cloud, 'polyline'],
  line: [densify([[0, 0], [220, 25]], 30), 'line'],
  arrow: [[...densify([[0, 0], [200, 0]], 26), ...densify([[162, 18], [200, 0], [162, -18]], 5)].map(([x, y]) => [x + 300, y + 300]), 'arrow'],
  vee: [densify([[0, 0], [60, 110], [120, 0]], 14), null],
  elbow: [densify([[0, 0], [0, 150], [150, 150]], 14), 'axes'],
};

/** Assert that none of the everyday strokes is read as `kind` (and, where known, that they keep their normal type). */
export function assertNoFalsePositive(assert, kind, skip = []) {
  for (const [name, [pts, expected]] of Object.entries(NEGATIVES)) {
    if (skip.includes(name)) continue;
    const result = shapeOf(pts);
    assert.notEqual(result?.shapeKind, kind, `${name} read as ${kind}`);
    if (expected && name !== 'heart' && name !== 'cloud') assert.equal(result?.type, expected, name);
  }
}
