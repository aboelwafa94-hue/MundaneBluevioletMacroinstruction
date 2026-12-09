import assert from 'node:assert/strict';
import test from 'node:test';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';

const flat = (pts) => pts.flatMap((p) => [p.x, p.y]);
const jit = (p, i) => ({ x: p.x + Math.sin(i * 2.3) * 1.2, y: p.y + Math.cos(i * 1.7) * 1.2 });
const seg = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => jit({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }, i));
const rot = (pts, a) => pts.map((p) => ({ x: 400 + p.x * Math.cos(a) - p.y * Math.sin(a), y: 400 + p.x * Math.sin(a) + p.y * Math.cos(a) }));
const dirs = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4 + 0.17);
const wingTo = (tip, from, off, len = 36) => { const a = Math.atan2(from.y - tip.y, from.x - tip.x) + off; return { x: tip.x + len * Math.cos(a), y: tip.y + len * Math.sin(a) }; };
const A = { x: -100, y: 0 }, B = { x: 100, y: 0 };

test('single arrow with ONE wing at the end becomes a clean chevron arrow, both wing sides, 8 directions', () => {
  for (const off of [0.55, -0.55]) {
    for (const a of dirs) {
      const stroke = rot([...seg(A, B, 26), ...seg(B, wingTo(B, A, off), 6).slice(1)], a);
      const shape = recognizeSmartShape(flat(stroke));
      assert.equal(shape?.type, 'arrow', off + '/' + a.toFixed(2));
      assert.equal(shape.chevronHead, true);
      assert.ok(Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) > 170);
    }
  }
});

test('double arrow with one wing at each end', () => {
  for (const [offA, offB] of [[0.5, 0.5], [0.5, -0.5], [-0.5, 0.5]]) {
    for (const a of dirs) {
      const stroke = rot([...seg(wingTo(A, B, offA), A, 6), ...seg(A, B, 26).slice(1), ...seg(B, wingTo(B, A, offB), 6).slice(1)], a);
      const shape = recognizeSmartShape(flat(stroke));
      assert.equal(shape?.type, 'arrow', offA + '/' + offB + '/' + a.toFixed(2));
      assert.equal(shape.doubleHead, true);
    }
  }
});

test('curved arrow with ONE wing at the end becomes a curved arrow with a clean head', () => {
  for (const [start, sweep, off] of [[200, 110, 0.55], [-30, -120, -0.55], [90, 150, 0.55], [10, 90, -0.55]]) {
    const a0 = (start * Math.PI) / 180, a1 = ((start + sweep) * Math.PI) / 180;
    const shaft = Array.from({ length: 41 }, (_, i) => jit({ x: 300 + 110 * Math.cos(a0 + ((a1 - a0) * i) / 40), y: 300 + 110 * Math.sin(a0 + ((a1 - a0) * i) / 40) }, i));
    const tip = { x: 300 + 110 * Math.cos(a1), y: 300 + 110 * Math.sin(a1) };
    const before = shaft[34];
    const stroke = [...shaft, ...seg(tip, wingTo(tip, before, off, 34), 6).slice(1)];
    for (const s of [stroke, [...stroke].reverse()]) {
      const shape = recognizeSmartShape(flat(s));
      assert.equal(shape?.type, 'polyline', start + '/' + sweep);
      assert.equal(shape.arrowHead, true);
      assert.equal(shape.chevronHead, true);
    }
  }
});

test('a check mark, an L, a V, a line with a stray tick in the middle, and a plain line are not arrows', () => {
  const L = [...seg({ x: 0, y: 0 }, { x: 0, y: 140 }, 24), ...seg({ x: 0, y: 140 }, { x: 40, y: 140 }, 6).slice(1)];
  const L2 = [...seg({ x: 0, y: 0 }, { x: 0, y: 140 }, 24), ...seg({ x: 0, y: 140 }, { x: 150, y: 140 }, 24).slice(1)];
  const check = [...seg({ x: 0, y: 0 }, { x: 40, y: 45 }, 12), ...seg({ x: 40, y: 45 }, { x: 150, y: -70 }, 30).slice(1)];
  const vee = [...seg({ x: 0, y: 0 }, { x: 60, y: 110 }, 20), ...seg({ x: 60, y: 110 }, { x: 120, y: 0 }, 20).slice(1)];
  const tickMid = [...seg(A, { x: 0, y: 0 }, 14), ...seg({ x: 0, y: 0 }, { x: 8, y: -30 }, 4).slice(1), ...seg({ x: 8, y: -30 }, { x: 0, y: 0 }, 4).slice(1), ...seg({ x: 0, y: 0 }, B, 14).slice(1)];
  for (const [name, pts] of [['L short foot', L], ['L', L2], ['check', check], ['vee', vee], ['tick in middle', tickMid]]) {
    assert.notEqual(recognizeSmartShape(flat(pts))?.type === 'arrow' ? 'arrow' : 'x', 'arrow', name);
    assert.ok(!recognizeSmartShape(flat(pts))?.arrowHead, name);
  }
  assert.equal(recognizeSmartShape(flat(seg(A, B, 30)))?.type, 'line');
});
