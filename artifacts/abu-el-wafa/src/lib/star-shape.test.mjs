import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';

// A sloppy hand-drawn pentagram: dense samples along straight strokes between jittered vertices.
function sloppyPentagram() {
  const cx = 200, cy = 200, R = 100;
  const jitter = [[6, -4], [-5, 7], [4, 5], [-7, -3], [3, -6]];
  const v = Array.from({ length: 5 }, (_, k) => {
    const a = -Math.PI / 2 + k * 4 * Math.PI / 5 * 1;
    return { x: cx + R * Math.cos(a) + jitter[k][0], y: cy + R * Math.sin(a) + jitter[k][1] };
  });
  const pts = [];
  for (let k = 0; k < 5; k++) {
    const a = v[k], b = v[(k + 1) % 5];
    for (let i = 0; i < 24; i++) pts.push(a.x + (b.x - a.x) * i / 24, a.y + (b.y - a.y) * i / 24);
  }
  pts.push(v[0].x, v[0].y);
  return pts;
}

test('a recognised five-point star comes out with even points and equal radii', () => {
  const shape = recognizeSmartShape(sloppyPentagram());
  assert.equal(shape?.type, 'star');
  const p = shape.points;
  const n = p.length / 2 - 1;
  assert.equal(n, 5);
  const cx = p.slice(0, n * 2).filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) / n;
  const cy = p.slice(0, n * 2).filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0) / n;
  const radii = Array.from({ length: n }, (_, i) => Math.hypot(p[i * 2] - cx, p[i * 2 + 1] - cy));
  assert.ok(Math.max(...radii) - Math.min(...radii) < 0.01);
  const chords = Array.from({ length: n }, (_, i) => Math.hypot(p[i * 2] - p[((i + 1) % n) * 2], p[i * 2 + 1] - p[((i + 1) % n) * 2 + 1]));
  assert.ok(Math.max(...chords) - Math.min(...chords) < 0.01);
  assert.equal(p[0], p[n * 2]);
  assert.equal(p[1], p[n * 2 + 1]);
});
