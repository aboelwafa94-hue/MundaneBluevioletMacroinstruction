import assert from 'node:assert/strict';
import test from 'node:test';
import { snapSystemBarToEdge, systemBarCompactSize } from './system-bar-compact';

test('collapsed forms are small and the expanded bar grows with its buttons', () => {
  assert.deepEqual(systemBarCompactSize('logo', 9, true), { width: 56, height: 56 });
  assert.ok(systemBarCompactSize('tab', 9, true).width <= 20);
  const short = systemBarCompactSize('bar', 5, false);
  const long = systemBarCompactSize('bar', 10, true);
  assert.ok(long.height > short.height);
  assert.ok(long.height < 720, 'full bar fits a 720px-tall screen');
});

test('snap pins to the nearest edge and clamps vertically', () => {
  const bounds = { width: 1920, height: 1040 };
  const size = { width: 56, height: 56 };
  assert.deepEqual(snapSystemBarToEdge('left', 300, size, bounds), { x: 0, y: 300 });
  assert.deepEqual(snapSystemBarToEdge('right', 300, size, bounds), { x: 1864, y: 300 });
  assert.equal(snapSystemBarToEdge('right', 5000, size, bounds).y, 984);
  assert.equal(snapSystemBarToEdge('left', -50, size, bounds).y, 0);
});
