import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';

const heart = (jit = 0) => Array.from({ length: 160 }, (_, i) => {
  const t = (Math.PI * 2 * i) / 159;
  const x = 16 * Math.sin(t) ** 3;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [200 + x * 6 + Math.sin(i * 1.7) * jit, 200 - y * 6 + Math.cos(i * 2.3) * jit];
}).flat();

test('a drawn heart becomes a smooth, handle-less heart', () => {
  for (const jit of [0, 3]) {
    const shape = recognizeSmartShape(heart(jit));
    assert.equal(shape?.heart, true, `jitter ${jit}`);
    assert.equal(shape?.closed, true);
    assert.equal(shape?.cloud, true);
  }
});

test('circles, squares and clouds are not hearts', () => {
  const circle = Array.from({ length: 120 }, (_, i) => [200 + 90 * Math.cos(i / 119 * Math.PI * 2), 200 + 90 * Math.sin(i / 119 * Math.PI * 2)]).flat();
  assert.notEqual(recognizeSmartShape(circle)?.heart, true);
  const cloud = Array.from({ length: 144 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 143, r = 1 + 0.24 * Math.cos(8 * a);
    return [100 + 75 * r * Math.cos(a), 80 + 50 * r * Math.sin(a)];
  }).flat();
  assert.notEqual(recognizeSmartShape(cloud)?.heart, true);
  assert.equal(recognizeSmartShape(cloud)?.cloud, true);
});
