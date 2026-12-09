import test from 'node:test';
import assert from 'node:assert/strict';
import { fitWidthReferenceWidth } from './fit-width-reference.mjs';

const base = { layer: 'page', spread: false, horizontal: false, maxPtW: 800, referencePageWidth: 600 };

test('vertical continuous PDF fits to the reference page, not the widest page', () => {
  assert.equal(fitWidthReferenceWidth(base), 600);
});
test('spread, horizontal and board keep the widest width', () => {
  assert.equal(fitWidthReferenceWidth({ ...base, spread: true }), 800);
  assert.equal(fitWidthReferenceWidth({ ...base, horizontal: true }), 800);
  assert.equal(fitWidthReferenceWidth({ ...base, layer: 'board' }), 800);
});
test('missing or invalid reference width falls back to the widest width', () => {
  assert.equal(fitWidthReferenceWidth({ ...base, referencePageWidth: 0 }), 800);
  assert.equal(fitWidthReferenceWidth({ ...base, referencePageWidth: NaN }), 800);
});
