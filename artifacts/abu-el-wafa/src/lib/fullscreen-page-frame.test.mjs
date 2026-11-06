import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultFullscreenFitMode, fullscreenPageFrame } from './fullscreen-page-frame.ts';

test('Fill Screen covers a widescreen with a portrait page without distorting it', () => {
  const frame = fullscreenPageFrame({ width: 1920, height: 1080 }, [{ width: 612, height: 792 }], false, 'fill');
  assert.ok(Math.abs(frame.pageWidths[0] / frame.pageHeights[0] - 612 / 792) < 0.0001);
  assert.equal(frame.pageWidths[0], 1920);
  assert.ok(frame.pageHeights[0] > 1080);
  assert.equal(frame.inset, 0);
  assert.equal(frame.gap, 0);
});

test('Fit Width fills the screen width and keeps portrait, landscape, and rotated page proportions', () => {
  const pages = [
    { width: 960, height: 540 },
    { width: 540, height: 960 },
  ];
  const frame = fullscreenPageFrame({ width: 1024, height: 768 }, pages, false, 'width');
  assert.equal(frame.pageWidths[0], 1024);
  assert.equal(frame.pageWidths[1], 1024);
  assert.ok(Math.abs(frame.pageWidths[0] / frame.pageHeights[0] - 960 / 540) < 0.0001);
  assert.ok(Math.abs(frame.pageWidths[1] / frame.pageHeights[1] - 540 / 960) < 0.0001);
  assert.ok(frame.pageHeights[1] > 768);
  assert.equal(frame.inset, 0);
  assert.equal(frame.gap, 0);
});

test('Fit Page keeps a landscape page wholly visible with its original aspect ratio', () => {
  const frame = fullscreenPageFrame({ width: 1024, height: 768 }, [{ width: 960, height: 540 }], false, 'page');
  assert.ok(frame.pageWidths[0] <= 1024);
  assert.ok(frame.pageHeights[0] <= 768);
  assert.ok(Math.abs(frame.pageWidths[0] / frame.pageHeights[0] - 960 / 540) < 0.0001);
});

test('a fullscreen spread shares one scale and crops overflow instead of adding white margins', () => {
  const frame = fullscreenPageFrame({ width: 1366, height: 768 }, [
    { width: 612, height: 792 },
    { width: 612, height: 792 },
    { width: 612, height: 792 },
  ], true, 'fill');
  assert.ok(Math.abs(frame.pageWidths[0] / frame.pageHeights[0] - 612 / 792) < 0.0001);
  assert.equal(frame.pageWidths[0], frame.pageWidths[1]);
  assert.equal(frame.pageHeights[0], frame.pageHeights[1]);
  assert.equal(frame.pageWidths[0] * 2, 1366);
  assert.ok(frame.pageHeights[0] > 768);
  assert.equal(frame.pageWidths[2], 1366);
  assert.equal(frame.inset, 0);
  assert.equal(frame.gap, 0);
});

test('Fill Screen is the default for matching ratios, while portrait-on-wide defaults to Fit Width', () => {
  assert.equal(defaultFullscreenFitMode({ width: 1600, height: 900 }, [{ width: 1600, height: 900 }], false), 'fill');
  assert.equal(defaultFullscreenFitMode({ width: 1920, height: 1080 }, [{ width: 612, height: 792 }], false), 'width');
  assert.equal(defaultFullscreenFitMode({ width: 1366, height: 768 }, [{ width: 612, height: 792 }, { width: 612, height: 792 }], true), 'fill');
});
