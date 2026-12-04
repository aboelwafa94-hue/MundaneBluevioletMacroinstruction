import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';
import { smoothClosedPath } from './annotations.ts';
import { geometryHandlePositions } from './annotation-geometry.ts';

const cloudPoints = () => Array.from({ length: 144 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 143;
  const radius = 1 + 0.24 * Math.cos(8 * angle);
  return [100 + 75 * radius * Math.cos(angle), 80 + 50 * radius * Math.sin(angle)];
}).flat();

test('a recognised cloud is marked as a cloud', () => {
  const shape = recognizeSmartShape(cloudPoints());
  assert.equal(shape?.type, 'polyline');
  assert.equal(shape?.closed, true);
  assert.equal(shape?.cloud, true);
});

test('a plain closed polygon is not marked as a cloud', () => {
  const shape = recognizeSmartShape([0, 0, 120, 0, 150, 90, 60, 140, -20, 80, 0, 0]);
  assert.notEqual(shape?.cloud, true);
});

test('smoothClosedPath builds a closed quadratic outline through edge midpoints', () => {
  const path = smoothClosedPath([0, 0, 10, 0, 10, 10, 0, 10]);
  assert.match(path, /^M5 0Q10 0 10 5Q10 10 5 10Q0 10 0 5Q0 0 5 0Z$/);
});

test('cloud polylines have no per-vertex edit handles; other polylines keep them', () => {
  const base = { id: 'a', type: 'polyline', color: '#000', width: 2, points: [0, 0, 10, 0, 10, 10, 0, 10], closed: true };
  assert.equal(geometryHandlePositions({ ...base, cloud: true }).length, 0);
  assert.equal(geometryHandlePositions(base).length, 4);
});

// Loosely drawn clouds, like the ones drawn around a word.
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const looseCloud = ({ rx, ry, bumps, amp, noise, n = 160, over = 0, tilt = 0 }) => {
  const out = [];
  for (let i = 0; i <= n + over; i++) {
    const a = (Math.PI * 2 * i) / n;
    const r = 1 + amp * Math.cos(bumps * a) + noise * rnd();
    const x = rx * r * Math.cos(a), y = ry * r * Math.sin(a);
    out.push(400 + x * Math.cos(tilt) - y * Math.sin(tilt), 300 + x * Math.sin(tilt) + y * Math.cos(tilt));
  }
  return out;
};

for (const [name, spec] of Object.entries({
  'wide cloud around a word (3:1)': { rx: 210, ry: 70, bumps: 9, amp: 0.18, noise: 0.04 },
  'very wide cloud (4:1)': { rx: 260, ry: 60, bumps: 10, amp: 0.18, noise: 0.04 },
  'tall cloud': { rx: 70, ry: 150, bumps: 6, amp: 0.2, noise: 0.04 },
  'shallow bumps': { rx: 130, ry: 80, bumps: 7, amp: 0.1, noise: 0.03 },
  'only four big bumps': { rx: 130, ry: 80, bumps: 4, amp: 0.2, noise: 0.03 },
  'tail that overshoots the start': { rx: 130, ry: 80, bumps: 7, amp: 0.2, noise: 0.03, over: 14 },
  'tilted wide cloud': { rx: 190, ry: 70, bumps: 8, amp: 0.2, noise: 0.04, tilt: 0.3 },
})) {
  test(`loose cloud is recognised: ${name}`, () => {
    const shape = recognizeSmartShape(looseCloud(spec));
    assert.equal(shape?.cloud, true, JSON.stringify(shape && { type: shape.type }));
    assert.equal(shape?.closed, true);
  });
}

test('smooth ovals, circles and an open arc are not turned into clouds', () => {
  const oval = (rx, ry) => Array.from({ length: 120 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 119;
    return [400 + rx * Math.cos(a), 300 + ry * Math.sin(a)];
  }).flat();
  assert.notEqual(recognizeSmartShape(oval(120, 120))?.cloud, true);
  assert.notEqual(recognizeSmartShape(oval(240, 60))?.cloud, true);
  const arc = Array.from({ length: 60 }, (_, i) => {
    const a = (Math.PI * 1.1 * i) / 59;
    return [400 + 120 * Math.cos(a), 300 + 90 * Math.sin(a)];
  }).flat();
  assert.notEqual(recognizeSmartShape(arc)?.cloud, true);
});
