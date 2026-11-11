import assert from 'node:assert/strict';
import test from 'node:test';
import { isRepeatedQuickColorTap } from './radial-color-actions.mjs';

test('a quick color uses its first tap and opens the spectrum on a repeat tap', () => {
  assert.equal(isRepeatedQuickColorTap(null, '#ff0000'), false);
  assert.equal(isRepeatedQuickColorTap('#ff0000', '#FF0000'), true);
  assert.equal(isRepeatedQuickColorTap('#ff0000', '#0000ff'), false);
});
