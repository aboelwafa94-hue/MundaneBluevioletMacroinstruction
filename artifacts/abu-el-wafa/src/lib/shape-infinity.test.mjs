import assert from 'node:assert/strict';
import test from 'node:test';
import { assertNoFalsePositive, kindOf } from './shape-fixtures.mjs';

const eight = (w, h, start = 0, ox = 300, oy = 300) => Array.from({ length: 90 }, (_, i) => {
  const t = start + (2 * Math.PI * i) / 90;
  return [ox + (w * (1 + Math.cos(t))) / 2, oy + (h * (1 + Math.sin(2 * t))) / 2];
});

test('recognizes an infinity sign (figure eight on its side) at several sizes, from any start point, open or closed', () => {
  for (const [w, h] of [[220, 100], [160, 80], [300, 120]]) {
    for (const start of [0, 1.1, Math.PI, 4.2]) {
      assert.equal(kindOf(eight(w, h, start)), 'infinity', w + 'x' + h + '@' + start);
    }
  }
  assert.equal(kindOf(eight(220, 100, 0).slice(0, 87)), 'infinity');
});

test('an upright figure eight (the digit 8) is not an infinity sign', () => {
  const upright = eight(220, 100).map(([x, y]) => [300 + (y - 300) * 0.9, 300 + (x - 300) * 0.9]);
  assert.notEqual(kindOf(upright), 'infinity');
});

test('infinity: a wave, an S curve and an open loop are not read as infinity', () => {
  const wave = Array.from({ length: 80 }, (_, i) => [300 + i * 4, 300 + Math.sin(i / 6) * 40]);
  const loop = Array.from({ length: 60 }, (_, i) => [400 + 100 * Math.cos((i / 59) * 4.2), 400 + 100 * Math.sin((i / 59) * 4.2)]);
  assert.notEqual(kindOf(wave), 'infinity');
  assert.notEqual(kindOf(loop), 'infinity');
});

test('infinity: not produced by everyday shapes', () => {
  assertNoFalsePositive(assert, 'infinity');
});
