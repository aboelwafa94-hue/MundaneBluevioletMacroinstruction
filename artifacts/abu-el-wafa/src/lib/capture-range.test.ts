import assert from 'node:assert/strict';
import test from 'node:test';
import { rangeKeyValue, rangeValueAt, snapRangeValue } from './capture-range';

test('snapRangeValue snaps to the min + n * step grid and clamps', () => {
  assert.equal(snapRangeValue(0.3, 24, 0.1, 12.26), 12.3);
  assert.equal(snapRangeValue(0.3, 24, 0.1, 12.24), 12.2);
  assert.equal(snapRangeValue(0.3, 24, 0.1, -5), 0.3);
  assert.equal(snapRangeValue(0.3, 24, 0.1, 99), 24);
  assert.equal(snapRangeValue(0, 100, 1, 49.6), 50);
  assert.equal(snapRangeValue(5, 360, 1, Number.NaN), 5);
});

test('snapRangeValue keeps decimal steps clean (0.3 grid has no binary drift)', () => {
  for (let n = 0; n <= 237; n += 1) {
    const v = snapRangeValue(0.3, 24, 0.1, 0.3 + n * 0.1);
    assert.equal(v, Number((0.3 + n * 0.1).toFixed(1)));
  }
});

test('rangeValueAt maps track edges and midpoint, mirroring in rtl', () => {
  // track at left=100, width=200, min 0.3 max 24 step 0.1
  assert.equal(rangeValueAt(100, 100, 200, 0.3, 24, 0.1, 'ltr'), 0.3);
  assert.equal(rangeValueAt(300, 100, 200, 0.3, 24, 0.1, 'ltr'), 24);
  assert.equal(rangeValueAt(200, 100, 200, 0.3, 24, 0.1, 'ltr'), 12.1);
  assert.equal(rangeValueAt(100, 100, 200, 0.3, 24, 0.1, 'rtl'), 24);
  assert.equal(rangeValueAt(300, 100, 200, 0.3, 24, 0.1, 'rtl'), 0.3);
  assert.equal(rangeValueAt(250, 100, 200, 0, 100, 1, 'ltr'), 75);
  // outside the track clamps
  assert.equal(rangeValueAt(50, 100, 200, 0, 100, 1, 'ltr'), 0);
  assert.equal(rangeValueAt(400, 100, 200, 0, 100, 1, 'ltr'), 100);
});

test('rangeKeyValue steps like a native range, flipping horizontal arrows in rtl', () => {
  assert.equal(rangeKeyValue(10, 0.3, 24, 0.1, 'ArrowRight', 'ltr'), 10.1);
  assert.equal(rangeKeyValue(10, 0.3, 24, 0.1, 'ArrowLeft', 'ltr'), 9.9);
  assert.equal(rangeKeyValue(10, 0.3, 24, 0.1, 'ArrowRight', 'rtl'), 9.9);
  assert.equal(rangeKeyValue(10, 0.3, 24, 0.1, 'ArrowLeft', 'rtl'), 10.1);
  assert.equal(rangeKeyValue(10, 0.3, 24, 0.1, 'ArrowUp', 'rtl'), 10.1);
  assert.equal(rangeKeyValue(10, 0, 100, 1, 'PageUp', 'ltr'), 20);
  assert.equal(rangeKeyValue(10, 0, 100, 1, 'PageDown', 'ltr'), 0);
  assert.equal(rangeKeyValue(10, 0, 100, 1, 'Home', 'ltr'), 0);
  assert.equal(rangeKeyValue(10, 0, 100, 1, 'End', 'ltr'), 100);
  assert.equal(rangeKeyValue(100, 0, 100, 1, 'ArrowRight', 'ltr'), 100);
  assert.equal(rangeKeyValue(10, 0, 100, 1, 'a', 'ltr'), null);
});
