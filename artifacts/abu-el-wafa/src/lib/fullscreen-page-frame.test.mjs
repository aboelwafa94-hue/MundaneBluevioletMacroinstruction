import assert from 'node:assert/strict';
import test from 'node:test';
import { fullscreenPageFrame } from './fullscreen-page-frame.ts';

test('fullscreen page frame fills every viewport edge with no gutters', () => {
  assert.deepEqual(fullscreenPageFrame({ width: 1920, height: 1080 }, false), {
    pageWidth: 1920,
    unpairedPageWidth: 1920,
    pageHeight: 1080,
    inset: 0,
    gap: 0,
  });
});

test('fullscreen two-page spread fills the viewport with two equal page frames', () => {
  const frame = fullscreenPageFrame({ width: 1366, height: 768 }, true);
  assert.equal(frame.pageWidth * 2, 1366);
  assert.equal(frame.unpairedPageWidth, 1366);
  assert.equal(frame.pageHeight, 768);
  assert.equal(frame.inset, 0);
  assert.equal(frame.gap, 0);
});
