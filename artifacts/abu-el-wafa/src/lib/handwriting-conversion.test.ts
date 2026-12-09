import assert from 'node:assert/strict';
import test from 'node:test';
import { restoreHandwritingSourcesForDeletedText, type AnnObj } from '@/lib/annotations';
import { HANDWRITING_OCR_MAX_EDGE, handwritingRasterDimensions } from '@/lib/handwriting-recognition';
import { DEFAULT_PEN_SETTINGS, normalizePenSettings } from '@/lib/pen-settings';

const sourceStroke: AnnObj = {
  id: 'ink-1',
  type: 'pen',
  color: '#153f3c',
  width: 2,
  points: [4, 8, 24, 18],
  hidden: true,
};

const convertedText: AnnObj = {
  id: 'text-1',
  type: 'text',
  color: '#153f3c',
  size: 18,
  x: 4,
  y: 0,
  text: 'السلام عليكم',
  width: 120,
  handwritingSourceIds: ['ink-1'],
};

test('handwriting conversion is off by default and unsupported modes normalize safely', () => {
  assert.equal(DEFAULT_PEN_SETTINGS.handwritingConversionMode, 'off');
  assert.equal(normalizePenSettings({ handwritingConversionMode: 'manual' }).handwritingConversionMode, 'manual');
  assert.equal(normalizePenSettings({ handwritingConversionMode: 'automatic' }).handwritingConversionMode, 'off');
});

test('deleting converted text reveals its retained original ink in the same annotation change', () => {
  const next = restoreHandwritingSourcesForDeletedText([sourceStroke, convertedText], [sourceStroke]);
  assert.equal(next.length, 1);
  assert.equal(next[0]?.hidden, false);
});

test('editing or keeping converted text does not restore its hidden ink', () => {
  const edited = { ...convertedText, text: 'السلام عليكم ورحمة الله' };
  const next = restoreHandwritingSourcesForDeletedText([sourceStroke, convertedText], [sourceStroke, edited]);
  assert.equal(next[0]?.hidden, true);
  assert.equal((next[1] as Extract<AnnObj, { type: 'text' }>).handwritingSourceIds?.[0], 'ink-1');
});

test('source strokes and their recovery link survive annotation serialization', () => {
  const saved = JSON.parse(JSON.stringify([sourceStroke, convertedText])) as AnnObj[];
  const text = saved.find((object) => object.type === 'text');
  assert.equal(saved.find((object) => object.id === 'ink-1')?.hidden, true);
  assert.deepEqual(text?.type === 'text' ? text.handwritingSourceIds : undefined, ['ink-1']);
});

test('OCR raster dimensions remain within the memory guard', () => {
  const dimensions = handwritingRasterDimensions({ x: 0, y: 0, w: 40_000, h: 12_000 });
  assert.ok(dimensions.width <= HANDWRITING_OCR_MAX_EDGE);
  assert.ok(dimensions.height <= HANDWRITING_OCR_MAX_EDGE);
  assert.ok(dimensions.width > 0 && dimensions.height > 0);
});
