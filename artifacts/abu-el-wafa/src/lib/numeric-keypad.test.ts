import assert from 'node:assert/strict';
import test from 'node:test';
import { isCompleteNumericValue, numericEntryMode, updateNumericDraft } from './numeric-keypad';

test('numeric fields use decimal mode unless explicitly digits-only or a page list', () => {
  assert.equal(numericEntryMode({ type: 'number' }), 'decimal');
  assert.equal(numericEntryMode({ type: 'number', inputMode: 'numeric' }), 'digits');
  assert.equal(numericEntryMode({ type: 'text', inputMode: 'decimal' }), 'decimal');
  assert.equal(numericEntryMode({ type: 'text', inputMode: 'numeric', pageList: true }), 'page-list');
  assert.equal(numericEntryMode({ type: 'text', inputMode: 'text' }), null);
});

test('keypad supports replacement, deletion, decimals, signs, and page ranges', () => {
  assert.equal(updateNumericDraft('123', '4', 'digits', true), '4');
  assert.equal(updateNumericDraft('123', 'backspace', 'digits'), '12');
  assert.equal(updateNumericDraft('1', '.', 'decimal'), '1.');
  assert.equal(updateNumericDraft('1.', '5', 'decimal'), '1.5');
  assert.equal(updateNumericDraft('1.5', 'toggle-sign', 'decimal'), '-1.5');
  assert.equal(updateNumericDraft('2,5', '-', 'page-list'), '2,5-');
  assert.equal(updateNumericDraft('2,5-', '8', 'page-list'), '2,5-8');
});

test('incomplete decimal prefixes stay in the keypad until they form a value', () => {
  assert.equal(isCompleteNumericValue('-'), false);
  assert.equal(isCompleteNumericValue('4.'), false);
  assert.equal(isCompleteNumericValue('.5'), true);
  assert.equal(isCompleteNumericValue('-2.5'), true);
  assert.equal(isCompleteNumericValue(''), true);
});
