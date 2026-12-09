import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DEFAULT_PEN_SETTINGS, normalizePenSettings } from './pen-settings';
import { MAX_PREDICTED_DISTANCE_PX, MAX_PREDICTED_POINTS, selectPredictedPoints } from './pen-prediction';

const layer = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');

test('prediction is on by default and can be turned off', () => {
  assert.equal(DEFAULT_PEN_SETTINGS.predictStroke, true);
  assert.equal(normalizePenSettings({}).predictStroke, true);
  assert.equal(normalizePenSettings({ predictStroke: false }).predictStroke, false);
});

test('only a few nearby finite predicted points are used', () => {
  const last = { x: 100, y: 100 };
  const many = Array.from({ length: 8 }, (_, i) => ({ x: 102 + i * 2, y: 100 }));
  assert.equal(selectPredictedPoints(last, many).length, MAX_PREDICTED_POINTS);
  assert.deepEqual(selectPredictedPoints(last, [{ x: 100 + MAX_PREDICTED_DISTANCE_PX + 5, y: 100 }]), []);
  assert.deepEqual(selectPredictedPoints(last, [{ x: Number.NaN, y: 1 }]), []);
  assert.deepEqual(selectPredictedPoints({ x: Number.NaN, y: 0 }, [{ x: 1, y: 1 }]), []);
});

test('annotation layer draws predicted tail on the preview only; the saved draft stays real', () => {
  assert.match(layer, /draftRef\.current = nd;[\s\S]*?penSettings\.predictStroke && g\.pointerType === 'pen'/);
  assert.match(layer, /getPredictedEvents\?\.\(\)/);
  assert.match(layer, /scheduleDraftRender\(preview\)/);
  assert.doesNotMatch(layer, /draftRef\.current = preview/);
});
