import assert from 'node:assert/strict';
import test from 'node:test';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';

const flat = (pts) => pts.flatMap((p) => [p.x, p.y]);
const jit = (p, i) => ({ x: p.x + Math.sin(i * 2.3) * 1.3, y: p.y + Math.cos(i * 1.7) * 1.3 });
const arcPts = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / n;
  return jit({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }, i);
});
const seg = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => jit({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }, i));
const deg = (d) => (d * Math.PI) / 180;

/** Curved shaft with a chevron head at its end. */
const curvedArrow = (startDeg, sweepDeg, r = 110) => {
  const shaft = arcPts(300, 300, r, deg(startDeg), deg(startDeg + sweepDeg), 40);
  const tipA = deg(startDeg + sweepDeg), sgn = Math.sign(sweepDeg);
  const tip = { x: 300 + r * Math.cos(tipA), y: 300 + r * Math.sin(tipA) };
  const back = Math.atan2(-Math.cos(tipA) * sgn, Math.sin(tipA) * sgn);
  const w = (off) => ({ x: tip.x + 34 * Math.cos(back + off), y: tip.y + 34 * Math.sin(back + off) });
  return [...shaft, ...seg(tip, w(0.5), 5).slice(1), ...seg(w(0.5), tip, 5).slice(1), ...seg(tip, w(-0.5), 5).slice(1)];
};

test('recognizes a curved arrow in several bends, and either stroke order', () => {
  for (const [start, sweep] of [[200, 110], [-30, -120], [90, 150], [10, 80]]) {
    const pts = curvedArrow(start, sweep);
    for (const stroke of [pts, [...pts].reverse()]) {
      const shape = recognizeSmartShape(flat(stroke));
      assert.equal(shape?.type, 'polyline', `${start}/${sweep}`);
      assert.equal(shape.arrowHead, true);
      assert.equal(shape.smooth, true);
      assert.equal(shape.chevronHead, true);
    }
  }
});

test('the curved arrow head ends where the head was drawn', () => {
  const pts = curvedArrow(200, 110);
  const shape = recognizeSmartShape(flat(pts));
  const tipA = deg(310);
  const tip = { x: 300 + 110 * Math.cos(tipA), y: 300 + 110 * Math.sin(tipA) };
  const n = shape.points.length;
  assert.ok(Math.hypot(shape.points[n - 2] - tip.x, shape.points[n - 1] - tip.y) < 12);
});

test('recognizes an open circular arc and keeps its swept angle', () => {
  for (const [start, sweep, r] of [[200, 100, 120], [-40, 160, 90], [100, -170, 100], [0, 60, 200]]) {
    const shape = recognizeSmartShape(flat(arcPts(300, 300, r, deg(start), deg(start + sweep), 40)));
    assert.equal(shape?.type, 'polyline', `${start}/${sweep}`);
    assert.equal(shape.shapeKind, 'arc');
    assert.notEqual(shape.closed, true);
    const p = shape.points;
    const a0 = Math.atan2(p[1] - 300, p[0] - 300), a1 = Math.atan2(p[p.length - 1] - 300, p[p.length - 2] - 300);
    let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    assert.ok(Math.abs(Math.abs(d) - Math.abs(deg(sweep))) < 0.12, `${start}/${sweep}`);
  }
});

test('arc rule ignores an S curve, a check mark, a V, a straight line and a full circle', () => {
  const s = Array.from({ length: 50 }, (_, i) => jit({ x: i * 5, y: Math.sin(i / 7.5) * 45 }, i));
  const check = [...seg({ x: 0, y: 0 }, { x: 40, y: 45 }, 12), ...seg({ x: 40, y: 45 }, { x: 150, y: -70 }, 30).slice(1)];
  const vee = [...seg({ x: 0, y: 0 }, { x: 60, y: 110 }, 20), ...seg({ x: 60, y: 110 }, { x: 120, y: 0 }, 20).slice(1)];
  for (const [name, pts] of [['S', s], ['check', check], ['vee', vee]]) {
    assert.notEqual(recognizeSmartShape(flat(pts))?.shapeKind, 'arc', name);
  }
  assert.equal(recognizeSmartShape(flat(seg({ x: 0, y: 0 }, { x: 200, y: 10 }, 30)))?.type, 'line');
  assert.equal(recognizeSmartShape(flat(arcPts(300, 300, 100, 0, Math.PI * 2, 60)))?.type, 'circle');
});

test('a curved arrow is not read as a plain arc, and a plain arc is not read as an arrow', () => {
  assert.notEqual(recognizeSmartShape(flat(curvedArrow(200, 110)))?.shapeKind, 'arc');
  assert.ok(!recognizeSmartShape(flat(arcPts(300, 300, 120, deg(200), deg(300), 40)))?.arrowHead);
});
