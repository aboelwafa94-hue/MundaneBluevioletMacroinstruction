import test from 'node:test';
import assert from 'node:assert/strict';
import { splitRatioFromPointer } from './split-divider-ratio.mjs';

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
  assert.equal(splitRatioFromPointer(-1, 'vertical', 'ltr'), 0.2);
  assert.equal(splitRatioFromPointer(2, 'vertical', 'ltr'), 0.8);
});
