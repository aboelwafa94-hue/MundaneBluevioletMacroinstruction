import test from 'node:test';
import assert from 'node:assert/strict';
import { SPLIT_PANE_MIN_RATIO, splitRatioFromPointer } from './split-divider-ratio.mjs';

test('RTL side-by-side split follows the physical divider direction', () => {
  assert.equal(splitRatioFromPointer(0.2, 'vertical', 'rtl'), 0.8);
  assert.equal(splitRatioFromPointer(0.8, 'vertical', 'rtl'), 0.2);
});

test('LTR side-by-side split keeps its existing direction', () => {
  assert.equal(splitRatioFromPointer(0.2, 'vertical', 'ltr'), 0.2);
  assert.equal(splitRatioFromPointer(0.8, 'vertical', 'ltr'), 0.8);
});

test('top-and-bottom split is unaffected by RTL text direction', () => {
  assert.equal(splitRatioFromPointer(0.2, 'horizontal', 'rtl'), 0.2);
  assert.equal(splitRatioFromPointer(0.8, 'horizontal', 'rtl'), 0.8);
});

test('pointer positions stay within the supported pane size limits', () => {
  assert.equal(SPLIT_PANE_MIN_RATIO, 0.02);
  assert.equal(splitRatioFromPointer(-1, 'vertical', 'ltr'), 0.02);
  assert.equal(splitRatioFromPointer(2, 'vertical', 'ltr'), 0.98);
  assert.equal(splitRatioFromPointer(Number.NaN, 'vertical', 'ltr'), 0.5);
});

test('edge ratios remain reversible in LTR, RTL, and top-and-bottom layouts', () => {
  assert.equal(splitRatioFromPointer(0, 'vertical', 'ltr'), 0.02);
  assert.equal(splitRatioFromPointer(1, 'vertical', 'ltr'), 0.98);
  assert.equal(splitRatioFromPointer(0, 'vertical', 'rtl'), 0.98);
  assert.equal(splitRatioFromPointer(1, 'vertical', 'rtl'), 0.02);
  assert.equal(splitRatioFromPointer(0, 'horizontal', 'rtl'), 0.02);
  assert.equal(splitRatioFromPointer(1, 'horizontal', 'rtl'), 0.98);
  assert.equal(splitRatioFromPointer(0.31, 'vertical', 'ltr'), 0.31);
  assert.equal(splitRatioFromPointer(0.31, 'horizontal', 'rtl'), 0.31);
});
