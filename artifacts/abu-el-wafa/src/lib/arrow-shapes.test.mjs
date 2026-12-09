import assert from 'node:assert/strict';
import test from 'node:test';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';

const flat = (pts) => pts.flatMap((p) => [p.x, p.y]);
const seg = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => ({
  x: a.x + ((b.x - a.x) * i) / n + Math.sin(i * 2.3) * 1.2, y: a.y + ((b.y - a.y) * i) / n + Math.cos(i * 1.7) * 1.2,
}));
const rot = (p, a) => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });
const at = (pts, a) => pts.map((p) => { const r = rot(p, a); return { x: 400 + r.x, y: 400 + r.y }; });
const wing = (tip, dirBack, off) => ({ x: tip.x + 38 * Math.cos(dirBack + off), y: tip.y + 38 * Math.sin(dirBack + off) });
const directions = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4 + 0.13);

/** tail -> tip, then wing, tip, wing (shaft first). */
const shaftFirst = (len) => [...seg({ x: -len / 2, y: 0 }, { x: len / 2, y: 0 }, 26),
  ...seg(wing({ x: len / 2, y: 0 }, Math.PI, 0.5), { x: len / 2, y: 0 }, 5),
  ...seg({ x: len / 2, y: 0 }, wing({ x: len / 2, y: 0 }, Math.PI, -0.5), 5)];
/** wing, tip, wing, tip, then the shaft back to the tail (chevron first). */
const chevronFirst = (len) => [...seg(wing({ x: len / 2, y: 0 }, Math.PI, 0.5), { x: len / 2, y: 0 }, 5),
  ...seg({ x: len / 2, y: 0 }, wing({ x: len / 2, y: 0 }, Math.PI, -0.5), 5),
  ...seg(wing({ x: len / 2, y: 0 }, Math.PI, -0.5), { x: len / 2, y: 0 }, 5),
  ...seg({ x: len / 2, y: 0 }, { x: -len / 2, y: 0 }, 26)];

test('recognizes a hand-drawn arrow in 8 directions, shaft first or chevron first, with a chevron head', () => {
  for (const build of [shaftFirst, chevronFirst]) {
    for (const angle of directions) {
      const shape = recognizeSmartShape(flat(at(build(200), angle)));
      assert.equal(shape?.type, 'arrow', `${build.name} ${angle.toFixed(2)}`);
      assert.equal(shape.chevronHead, true);
      assert.ok(Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) > 170);
    }
  }
});

test('the arrow tip is the head end for both stroke orders', () => {
  for (const build of [shaftFirst, chevronFirst]) {
    const shape = recognizeSmartShape(flat(at(build(200), 0)));
    assert.ok(shape.x2 > shape.x1 + 150, build.name);
  }
});

test('arrow rule does not misread a check mark, a V, an L, or a plain line', () => {
  const check = [...seg({ x: 0, y: 0 }, { x: 40, y: 45 }, 12), ...seg({ x: 40, y: 45 }, { x: 150, y: -70 }, 30).slice(1)];
  const vee = [...seg({ x: 0, y: 0 }, { x: 60, y: 110 }, 20), ...seg({ x: 60, y: 110 }, { x: 120, y: 0 }, 20).slice(1)];
  const ell = [...seg({ x: 0, y: 0 }, { x: 0, y: 150 }, 20), ...seg({ x: 0, y: 150 }, { x: 150, y: 150 }, 20).slice(1)];
  for (const [name, pts] of [['check', check], ['vee', vee], ['L', ell]]) {
    assert.notEqual(recognizeSmartShape(flat(pts))?.type, 'arrow', name);
  }
  assert.equal(recognizeSmartShape(flat(seg({ x: 0, y: 0 }, { x: 200, y: 20 }, 30)))?.type, 'line');
});

/** wing, tip, wing, tip at one end, the shaft, then the same at the other end. */
const doubleArrow = (len) => {
  const A = { x: -len / 2, y: 0 }, B = { x: len / 2, y: 0 };
  return [...seg(wing(A, 0, 0.5), A, 5), ...seg(A, wing(A, 0, -0.5), 5), ...seg(wing(A, 0, -0.5), A, 5),
    ...seg(A, B, 28),
    ...seg(B, wing(B, Math.PI, 0.5), 5), ...seg(wing(B, Math.PI, 0.5), B, 5), ...seg(B, wing(B, Math.PI, -0.5), 5)];
};

test('recognizes a double-headed arrow in 8 directions with clean symmetric chevron heads', () => {
  for (const angle of directions) {
    const shape = recognizeSmartShape(flat(at(doubleArrow(220), angle)));
    assert.equal(shape?.type, 'arrow', angle.toFixed(2));
    assert.equal(shape.doubleHead, true);
    assert.equal(shape.chevronHead, true);
    assert.ok(Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1) > 190);
  }
});

test('a single arrow is not turned into a double-headed one, nor a tick-ended line', () => {
  assert.ok(!recognizeSmartShape(flat(at(shaftFirst(200), 0.3)))?.doubleHead);
  const A = { x: -100, y: 0 }, B = { x: 100, y: 0 };
  const ticks = [...seg({ x: -100, y: -30 }, { x: -100, y: 30 }, 8), ...seg(A, B, 30), ...seg({ x: 100, y: -30 }, { x: 100, y: 30 }, 8)];
  assert.ok(!recognizeSmartShape(flat(at(ticks, 0)))?.doubleHead);
});
