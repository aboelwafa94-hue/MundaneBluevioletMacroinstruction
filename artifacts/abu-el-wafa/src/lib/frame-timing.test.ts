import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FRAME_JANK_MS, FRAME_SLOW_MS, frameDeltas, framePercentile, normalizeFrameTimingSummary,
  summarizeFrameTimestamps,
} from './frame-timing';

const at = (start: number, deltas: number[]) => {
  const stamps = [start];
  for (const delta of deltas) stamps.push(stamps[stamps.length - 1] + delta);
  return stamps;
};

test('a steady 60Hz scroll reports one frame per tick and no jank', () => {
  const summary = summarizeFrameTimestamps(at(1000, [16.7, 16.7, 16.7, 16.7, 16.7]), 5000);
  assert.ok(summary);
  assert.equal(summary.frames, 5);
  assert.equal(summary.p50, 16.7);
  assert.equal(summary.max, 16.7);
  assert.equal(summary.slow, 0);
  assert.equal(summary.jank, 0);
  assert.equal(summary.at, 5000);
});

test('a dropped frame is counted as jank and shows up in the worst case', () => {
  const summary = summarizeFrameTimestamps(at(0, [16.7, 16.7, 60, 16.7, 25, 16.7]), 1);
  assert.ok(summary);
  assert.equal(summary.frames, 6);
  assert.equal(summary.max, 60);
  assert.equal(summary.jank, 1);
  assert.equal(summary.slow, 2);
  assert.ok(summary.p95 >= FRAME_SLOW_MS);
  assert.ok(summary.max > FRAME_JANK_MS);
});

test('a single stray timestamp is not a sample', () => {
  assert.equal(summarizeFrameTimestamps([]), null);
  assert.equal(summarizeFrameTimestamps([1000]), null);
  assert.equal(summarizeFrameTimestamps(at(0, [16.7, 16.7])), null);
});

test('pauses longer than a frame are ignored, so an idle gap cannot fake a hitch', () => {
  assert.deepEqual(frameDeltas([0, 16, 2016, 2032]), [16, 16]);
  assert.deepEqual(frameDeltas([0, Number.NaN, 16, 0, 32]), [32]);
});

test('percentiles pick the nearest slower sample', () => {
  const deltas = [10, 20, 30, 40, 50];
  assert.equal(framePercentile(deltas, 0.5), 30);
  assert.equal(framePercentile(deltas, 0.95), 50);
  assert.equal(framePercentile(deltas, 0), 10);
  assert.equal(framePercentile([], 0.5), 0);
});

test('a stored summary that does not look like a sample is rejected', () => {
  assert.equal(normalizeFrameTimingSummary(null), null);
  assert.equal(normalizeFrameTimingSummary({ frames: 2 }), null);
  assert.equal(normalizeFrameTimingSummary({
    at: 1, frames: 10, p50: 16.7, p95: 33, max: 60, slow: 3, jank: 1,
  })?.jank, 1);
});
