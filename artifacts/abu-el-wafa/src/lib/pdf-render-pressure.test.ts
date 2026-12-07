import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearPdfRenderDurations, recentPdfRenderP95Ms, recentPdfRenderStats, recordPdfRenderDuration,
} from './pdf-render-pressure';

test('render duration pressure uses a bounded recent P95 sample', () => {
  clearPdfRenderDurations();
  assert.equal(recentPdfRenderP95Ms(), null);
  for (const duration of [10, 12, 15, 20, 30]) recordPdfRenderDuration(duration);
  assert.equal(recentPdfRenderP95Ms(), 30);
  for (let index = 0; index < 24; index += 1) recordPdfRenderDuration(5);
  assert.equal(recentPdfRenderP95Ms(), 5);
  for (const duration of [3, 4, 8]) recordPdfRenderDuration(duration, 'preview');
  assert.deepEqual(recentPdfRenderStats(), {
    fullCount: 24, fullP50Ms: 5, fullP95Ms: 5, previewCount: 3, previewP95Ms: 8,
  });
  recordPdfRenderDuration(Number.NaN);
  recordPdfRenderDuration(-1);
  assert.equal(recentPdfRenderP95Ms(), 5);
  clearPdfRenderDurations();
});
