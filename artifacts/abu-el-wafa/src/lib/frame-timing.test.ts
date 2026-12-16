import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANDROID_FRAME_SAMPLE_WINDOW_MS, FRAME_JANK_MULTIPLIER, FRAME_SLOW_MULTIPLIER, FRAME_TIMING_BY_QUALITY_KEY,
  FRAME_TIMING_KEY, MIN_COMPARABLE_FRAME_COUNT, frameDeltas, frameJankThresholdMs, framePercentile, normalizeFrameTimingByQuality,
  normalizeFrameTimingSummary, readFrameTimingForQuality,
  summarizeFrameIntervals, summarizeFrameTimestamps,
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
  assert.equal(summary.fps, 60);
  assert.equal(summary.averageFrameMs, 16.7);
  assert.equal(summary.p50, 16.7);
  assert.equal(summary.p99, 16.7);
  assert.equal(summary.max, 16.7);
  assert.equal(summary.slow, 0);
  assert.equal(summary.jank, 0);
  assert.equal(summary.missed, 0);
  assert.equal(summary.at, 5000);
});

test('90Hz and 120Hz cadence is measured instead of using a fixed 60Hz threshold', () => {
  const ninety = summarizeFrameTimestamps(at(0, [11.1, 11.1, 11.1, 11.1]), 1);
  const oneTwenty = summarizeFrameTimestamps(at(0, [8.3, 8.3, 8.3, 8.3]), 1);
  assert.equal(ninety?.fps, 90);
  assert.equal(ninety?.slow, 0);
  assert.equal(oneTwenty?.fps, 120);
  assert.equal(oneTwenty?.slow, 0);
});

test('a missed 120Hz refresh is visible even when it stays below the old 20ms threshold', () => {
  const summary = summarizeFrameTimestamps(at(0, [8.3, 8.3, 16.6, 8.3, 8.3]), 1);
  assert.ok(summary);
  assert.equal(summary.fps, 100);
  assert.equal(summary.jank, 1);
  assert.equal(summary.missed, 1);
});

test('a dropped frame is counted as jank and as a missed refresh opportunity', () => {
  const summary = summarizeFrameTimestamps(at(0, [16.7, 16.7, 50.1, 16.7, 25, 16.7]), 1);
  assert.ok(summary);
  assert.equal(summary.frames, 6);
  assert.equal(summary.max, 50.1);
  assert.equal(summary.jank, 1);
  assert.equal(summary.missed, 2);
  assert.equal(summary.slow, 2);
  assert.ok(summary.p95 > summary.p50 * FRAME_SLOW_MULTIPLIER);
  assert.ok(summary.max > summary.p50 * FRAME_JANK_MULTIPLIER);
});

test('the rolling frame-stall threshold adapts to the device cadence and waits for a baseline', () => {
  assert.equal(frameJankThresholdMs(Array(29).fill(11.1)), null);
  assert.equal(frameJankThresholdMs([...Array(59).fill(11.1), 44.4]), 16.7);
});

test('P99, touch-to-rAF latency, and memory estimates are summarized without conflating display latency', () => {
  const summary = summarizeFrameTimestamps(
    at(0, [8.3, 8.3, 16.6, 8.3, 25, 8.3, 50]),
    1,
    {
      touchToRafMs: [3, 5, 8, 10],
      touchPointerEvents: 8,
      touchDomEvents: 7,
      penEvents: 9,
      penToRafMs: [2, 4, 12, 20],
      touchActiveFrames: 20,
      touchActiveStalls: 2,
      penActiveFrames: 30,
      penActiveStalls: 3,
      slowScrollFrames: 40,
      slowScrollStalls: 4,
      fastScrollFrames: 50,
      fastScrollStalls: 5,
      longTaskObserverAvailable: true,
      longTaskCount: 6,
      pdfCacheBytes: 20 * 1024 * 1024,
      pdfCacheBudgetBytes: 256 * 1024 * 1024,
      liveCanvasBytes: 40 * 1024 * 1024,
      jsHeapUsedBytes: 80 * 1024 * 1024,
      appRuntime: 'tauri-android',
      os: 'Android 12',
      engine: 'Chromium',
      engineVersion: '114.0.0',
      androidAvailableBytes: 4 * 1024 * 1024 * 1024,
      androidTotalBytes: 12 * 1024 * 1024 * 1024,
      androidMemorySampleAgeMs: 500,
    },
  );
  assert.ok(summary);
  assert.equal(summary.averageFrameMs, 17.8);
  assert.equal(summary.p99, 50);
  assert.equal(summary.observedRafHz, 120.5);
  assert.equal(summary.touchToRafP95Ms, 10);
  assert.equal(summary.touchSamples, 4);
  assert.equal(summary.touchPointerEvents, 8);
  assert.equal(summary.touchDomEvents, 7);
  assert.equal(summary.penEvents, 9);
  assert.equal(summary.penToRafP95Ms, 20);
  assert.equal(summary.penActiveFrames, 30);
  assert.equal(summary.penActiveStalls, 3);
  assert.equal(summary.slowScrollStalls, 4);
  assert.equal(summary.fastScrollStalls, 5);
  assert.equal(summary.longTaskObserverAvailable, true);
  assert.equal(summary.longTaskCount, 6);
  assert.equal(summary.pdfCacheBytes, 20 * 1024 * 1024);
  assert.equal(summary.pdfCacheBudgetBytes, 256 * 1024 * 1024);
  assert.equal(summary.liveCanvasBytes, 40 * 1024 * 1024);
  assert.equal(summary.androidTotalBytes, 12 * 1024 * 1024 * 1024);
  assert.equal(summary.androidMemorySampleAgeMs, 500);
  const stored = normalizeFrameTimingSummary(JSON.parse(JSON.stringify(summary)));
  assert.equal(stored?.appRuntime, 'tauri-android');
  assert.equal(stored?.engine, 'Chromium');
  assert.equal(stored?.engineVersion, '114.0.0');
  assert.equal(stored?.penToRafP95Ms, 20);
  assert.equal(stored?.penActiveStalls, 3);
  assert.equal(stored?.touchDomEvents, 7);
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

test('Android comparison samples require a fixed long window and hundreds of active frames', () => {
  const short = summarizeFrameIntervals(Array(8).fill(16.7), 1, { sampleDurationMs: ANDROID_FRAME_SAMPLE_WINDOW_MS });
  assert.ok(short);
  assert.equal(short.comparisonEligible, false);
  assert.equal(short.frames, 8);

  const long = summarizeFrameIntervals(
    Array(MIN_COMPARABLE_FRAME_COUNT).fill(11.1),
    2,
    { sampleDurationMs: ANDROID_FRAME_SAMPLE_WINDOW_MS },
  );
  assert.ok(long);
  assert.equal(long.comparisonEligible, true);
  assert.equal(long.frames, MIN_COMPARABLE_FRAME_COUNT);
});

test('interval sampling keeps long active stalls but can omit idle segments before summarizing', () => {
  const summary = summarizeFrameIntervals([16.7, 16.7, 150, 16.7], 1);
  assert.ok(summary);
  assert.equal(summary.max, 150);
  assert.equal(summary.jank, 1);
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
  })?.fps, 60);
  assert.equal(normalizeFrameTimingSummary({
    at: 1, frames: 10, p50: 16.7, p95: 33, max: 60, slow: 3, jank: 1,
  })?.p99, null, 'legacy summaries must not fabricate a P99');
  assert.equal(normalizeFrameTimingSummary({
    at: 1, frames: 10, p50: 16.7, p95: 33, max: 60, slow: 3, jank: 1,
  })?.averageFrameMs, null, 'legacy summaries must not relabel derived FPS as a measured average');
  assert.equal(normalizeFrameTimingSummary({
    at: 1, frames: 10, fps: 90, p50: 11.1, p95: 12, max: 20, slow: 1, jank: 1, missed: 2,
  })?.missed, 2);
});

test('frame timing summaries remain separately selectable for both rendering qualities', () => {
  const economy = summarizeFrameIntervals([16.7, 16.7, 33.3], 100, { appRuntime: 'tauri-android' });
  const balanced = summarizeFrameIntervals([11.1, 11.1, 22.2], 200, { appRuntime: 'tauri-android' });
  assert.ok(economy);
  assert.ok(balanced);
  const stored = normalizeFrameTimingByQuality({ economy, balanced, invalid: { at: 1 } });
  assert.equal(stored.economy?.fps, economy.fps);
  assert.equal(stored.balanced?.fps, balanced.fps);
  assert.equal(stored.economy?.at, 100);
  assert.equal(stored.balanced?.at, 200);
  assert.deepEqual(normalizeFrameTimingByQuality(null), {});
});

test('quality selection does not reuse another mode sample and keeps legacy metrics visible', () => {
  const balanced = summarizeFrameIntervals([11.1, 11.1, 22.2], 200, { appRuntime: 'tauri-android' });
  assert.ok(balanced);
  const originalWindow = globalThis.window;
  const values = new Map<string, string>([
    [FRAME_TIMING_BY_QUALITY_KEY, JSON.stringify({ balanced })],
    [FRAME_TIMING_KEY, JSON.stringify(balanced)],
  ]);
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: { getItem: (key: string) => values.get(key) ?? null } },
  });
  try {
    assert.equal(readFrameTimingForQuality('balanced').quality, 'balanced');
    assert.equal(readFrameTimingForQuality('economy').summary, null);
    values.delete(FRAME_TIMING_BY_QUALITY_KEY);
    assert.equal(readFrameTimingForQuality('economy').summary?.at, 200);
    assert.equal(readFrameTimingForQuality('economy').quality, null);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
  }
});
