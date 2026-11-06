import assert from 'node:assert/strict';
import test from 'node:test';
import { fullscreenPageFrame } from './fullscreen-page-frame.ts';

test('fullscreen page fit fills the viewport height without distorting a portrait page', () => {
  const frame = fullscreenPageFrame({ width: 1920, height: 1080 }, [{ width: 612, height: 792 }], false);
  assert.ok(Math.abs(frame.pageWidths[0] / frame.pageHeights[0] - 612 / 792) < 0.0001);
  assert.equal(frame.pageHeights[0], 1080);
  assert.ok(frame.pageWidths[0] < 1920);
  assert.equal(frame.inset, 0);
  assert.equal(frame.gap, 0);
});

test('fullscreen page fit keeps landscape and rotated page proportions', () => {
  const frame = fullscreenPageFrame({ width: 1024, height: 768 }, [
    { width: 960, height: 540 },
    { width: 540, height: 960 },
  ], false);
  assert.ok(Math.abs(frame.pageWidths[0] / frame.pageHeights[0] - 960 / 540) < 0.0001);
  assert.ok(Math.abs(frame.pageWidths[1] / frame.pageHeights[1] - 540 / 960) < 0.0001);
  assert.ok(frame.pageWidths[1] < 1024);
  assert.equal(frame.inset, 0);
  assert.equal(frame.gap, 0);
});

test('fullscreen two-page spread fits both pages without distortion', () => {
  const frame = fullscreenPageFrame({ width: 1366, height: 768 }, [
    { width: 612, height: 792 },
    { width: 612, height: 792 },
    { width: 612, height: 792 },
  ], true);
  assert.ok(Math.abs(frame.pageWidths[0] / frame.pageHeights[0] - 612 / 792) < 0.0001);
  assert.equal(frame.pageWidths[0], frame.pageWidths[1]);
  assert.equal(frame.pageHeights[0], frame.pageHeights[1]);
  assert.ok(frame.pageWidths[0] * 2 <= 1366);
  assert.ok(frame.pageWidths[2] <= 1366);
  assert.ok(frame.pageHeights[2] <= 768);
  assert.equal(frame.inset, 0);
  assert.equal(frame.gap, 0);
});
