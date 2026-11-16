import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isRepeatedQuickColorTap, movePaletteColorSlot, replacePaletteColorSlot, replaceQuickColorSlot,
} from './radial-color-actions.mjs';

test('a quick color uses its first tap and opens the spectrum on a repeat tap', () => {
  assert.equal(isRepeatedQuickColorTap(null, '#ff0000'), false);
  assert.equal(isRepeatedQuickColorTap('#ff0000', '#FF0000'), true);
  assert.equal(isRepeatedQuickColorTap('#ff0000', '#0000ff'), false);
});

test('editing a quick color replaces only the explicitly selected slot', () => {
  const colors = ['#ff0000', '#000000', '#0000ff'];
  const updated = replaceQuickColorSlot(colors, 1, '#ffffff');
  assert.deepEqual(updated, ['#ff0000', '#ffffff', '#0000ff']);
  assert.deepEqual(colors, ['#ff0000', '#000000', '#0000ff']);
  assert.equal(replaceQuickColorSlot(colors, 3, '#ffffff'), null);
});

test('a floating palette edit replaces only its selected color slot', () => {
  const colors = ['#13213a', '#0f6e73', '#b5462e'];
  assert.deepEqual(replacePaletteColorSlot(colors, 1, '#abcdef'), ['#13213a', '#abcdef', '#b5462e']);
  assert.deepEqual(colors, ['#13213a', '#0f6e73', '#b5462e']);
  assert.equal(replacePaletteColorSlot(colors, -1, '#abcdef'), null);
});

test('floating palette colors can be reordered without mutating the saved array', () => {
  const colors = ['#13213a', '#0f6e73', '#b5462e'];
  assert.deepEqual(movePaletteColorSlot(colors, 0, 2), ['#0f6e73', '#b5462e', '#13213a']);
  assert.deepEqual(colors, ['#13213a', '#0f6e73', '#b5462e']);
  assert.equal(movePaletteColorSlot(colors, 0, 3), null);
});
