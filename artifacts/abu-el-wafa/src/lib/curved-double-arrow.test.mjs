import assert from 'node:assert/strict';
import test from 'node:test';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';

const flat = (pts) => pts.flatMap((p) => [p.x, p.y]);
const jit = (p, i) => ({ x: p.x + Math.sin(i * 2.3) * 1.3, y: p.y + Math.cos(i * 1.7) * 1.3 });
const deg = (d) => (d * Math.PI) / 180;
const seg = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => jit({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }, i));
const onArc = (r, a) => ({ x: 300 + r * Math.cos(a), y: 300 + r * Math.sin(a) });
const wingAt = (tip, towards, off) => { const ang = Math.atan2(towards.y - tip.y, towards.x - tip.x); return { x: tip.x + 34 * Math.cos(ang + off), y: tip.y + 34 * Math.sin(ang + off) }; };

/** Head at the start (wing, tip, wing, tip), the curved shaft, then a head at the end. */
const curvedDouble = (startDeg, sweepDeg, r = 110) => {
  const a0 = deg(startDeg), a1 = deg(startDeg + sweepDeg);
  const shaft = Array.from({ length: 41 }, (_, i) => jit(onArc(r, a0 + ((a1 - a0) * i) / 40), i));
  const A = onArc(r, a0), B = onArc(r, a1), inA = onArc(r, a0 + (a1 - a0) * 0.1), inB = onArc(r, a0 + (a1 - a0) * 0.9);
  const head1 = [...seg(wingAt(A, inA, 0.5), A, 5), ...seg(A, wingAt(A, inA, -0.5), 5).slice(1), ...seg(wingAt(A, inA, -0.5), A, 5).slice(1)];
  const head2 = [...seg(B, wingAt(B, inB, 0.5), 5).slice(1), ...seg(wingAt(B, inB, 0.5), B, 5).slice(1), ...seg(B, wingAt(B, inB, -0.5), 5).slice(1)];
  return [...head1, ...shaft.slice(1), ...head2];
};

test('recognizes a curved arrow with a head at both ends, in several bends, either stroke order', () => {
  for (const [start, sweep] of [[200, 110], [-30, -120], [90, 150], [10, 90]]) {
    const pts = curvedDouble(start, sweep);
    for (const stroke of [pts, [...pts].reverse()]) {
      const shape = recognizeSmartShape(flat(stroke));
      assert.equal(shape?.type, 'polyline', start + '/' + sweep);
      assert.equal(shape.arrowHead, true);
      assert.equal(shape.doubleHead, true);
      assert.equal(shape.chevronHead, true);
      assert.equal(shape.smooth, true);
    }
  }
});

test('a curved arrow with one head stays single, a plain arc stays an arc, a straight double arrow stays straight', () => {
  const single = curvedDouble(200, 110).slice(0, -16);
  const one = recognizeSmartShape(flat(single));
  assert.ok(!one?.doubleHead, 'one head');
  const arcPts = Array.from({ length: 40 }, (_, i) => jit(onArc(110, deg(200 + (110 * i) / 39)), i));
  const arc = recognizeSmartShape(flat(arcPts));
  assert.equal(arc?.shapeKind, 'arc');
  assert.ok(!arc.doubleHead);
  const A = { x: 200, y: 300 }, B = { x: 420, y: 300 };
  const straight = [...seg(wingAt(A, B, 0.5), A, 5), ...seg(A, wingAt(A, B, -0.5), 5).slice(1), ...seg(wingAt(A, B, -0.5), A, 5).slice(1), ...seg(A, B, 28).slice(1),
    ...seg(B, wingAt(B, A, 0.5), 5).slice(1), ...seg(wingAt(B, A, 0.5), B, 5).slice(1), ...seg(B, wingAt(B, A, -0.5), 5).slice(1)];
  const s = recognizeSmartShape(flat(straight));
  assert.equal(s?.type, 'arrow');
  assert.equal(s.doubleHead, true);
});
