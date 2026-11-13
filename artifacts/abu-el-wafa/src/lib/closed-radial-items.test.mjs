import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CLOSED_RADIAL_ITEMS,
  moveClosedRadialItem,
  normalizeClosedRadialItems,
  toggleClosedRadialItem,
} from './closed-radial-items.mjs';

test('closed Huawei radial keeps the current colors and input mode by default', () => {
  assert.deepEqual(normalizeClosedRadialItems(undefined), DEFAULT_CLOSED_RADIAL_ITEMS);
});

test('closed radial settings remove invalid and duplicate items and limit the arc to four', () => {
  assert.deepEqual(normalizeClosedRadialItems([
    'pen', 'pen', 'invalid', 'eraser', 'select', 'text', 'highlight',
  ]), ['pen', 'eraser', 'select', 'text']);
  assert.deepEqual(normalizeClosedRadialItems([]), DEFAULT_CLOSED_RADIAL_ITEMS);
});

test('closed radial item selection enforces one-to-four visible icons', () => {
  const one = ['pen'];
  assert.deepEqual(toggleClosedRadialItem(one, 'pen', false), one);
  const full = ['pen', 'eraser', 'select', 'text'];
  assert.deepEqual(toggleClosedRadialItem(full, 'inputMode', true), full);
  assert.deepEqual(toggleClosedRadialItem(one, 'eraser', true), ['pen', 'eraser']);
  assert.deepEqual(toggleClosedRadialItem(['pen', 'eraser'], 'pen', false), ['eraser']);
});

test('closed radial order moves selected items and ignores out-of-range moves', () => {
  const items = ['quickColor1', 'eraser', 'inputMode'];
  assert.deepEqual(moveClosedRadialItem(items, 'eraser', -1), ['eraser', 'quickColor1', 'inputMode']);
  assert.deepEqual(moveClosedRadialItem(items, 'quickColor1', -1), items);
});
