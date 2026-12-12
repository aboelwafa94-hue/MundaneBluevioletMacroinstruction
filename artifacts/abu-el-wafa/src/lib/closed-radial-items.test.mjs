import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CLOSED_RADIAL_ITEMS,
  CLOSED_RADIAL_ITEM_IDS,
  closedRadialDragDelta,
  closedRadialOrbitRadius,
  moveClosedRadialItem,
  normalizeClosedRadialItems,
  toggleClosedRadialItem,
} from './closed-radial-items.mjs';

test('closed Huawei radial keeps the current colors and input mode by default', () => {
  assert.deepEqual(normalizeClosedRadialItems(undefined), DEFAULT_CLOSED_RADIAL_ITEMS);
  assert.ok(DEFAULT_CLOSED_RADIAL_ITEMS.includes('laser'));
});

test('closed radial settings remove invalid and duplicate items without an arbitrary four-item limit', () => {
  assert.deepEqual(normalizeClosedRadialItems([
    'pen', 'pen', 'invalid', 'eraser', 'select', 'text', 'highlight', 'quickWidth1', 'quickWidth2', 'quickWidth3',
  ]), ['pen', 'eraser', 'select', 'text', 'highlight', 'quickWidth1', 'quickWidth2', 'quickWidth3']);
  assert.deepEqual(normalizeClosedRadialItems([]), []);
  assert.ok(CLOSED_RADIAL_ITEM_IDS.length > 4);
});

test('closed radial selection can include every available action or none', () => {
  const all = toggleClosedRadialItem([], 'quickColor1', true);
  const everyItem = CLOSED_RADIAL_ITEM_IDS.reduce((items, item) => toggleClosedRadialItem(items, item, true), all);
  assert.deepEqual(everyItem, [...CLOSED_RADIAL_ITEM_IDS]);
  assert.deepEqual(toggleClosedRadialItem(everyItem, 'quickColor1', false), everyItem.filter((item) => item !== 'quickColor1'));
  assert.deepEqual(toggleClosedRadialItem(['pen'], 'pen', false), []);
  assert.deepEqual(toggleClosedRadialItem([], 'not-valid', true), []);
});

test('closed radial can add the laser, calculator, whiteboard, and teacher tools shortcuts', () => {
  const requested = ['laser', 'calculator', 'whiteboard', 'teacherTools'];
  const selected = requested.reduce((items, item) => toggleClosedRadialItem(items, item, true), []);
  assert.deepEqual(selected, requested);
  assert.deepEqual(toggleClosedRadialItem(selected, 'calculator', false), ['laser', 'whiteboard', 'teacherTools']);
});

test('collapsed shortcut swipes move the icons with the finger', () => {
  assert.ok(closedRadialDragDelta(-30) > 0, 'upward finger movement advances icons toward the top');
  assert.ok(closedRadialDragDelta(30) < 0, 'downward finger movement advances icons toward the bottom');
  assert.equal(closedRadialDragDelta(Number.NaN), 0);
});

test('closed radial order moves selected items and ignores out-of-range moves', () => {
  const items = ['quickColor1', 'eraser', 'inputMode'];
  assert.deepEqual(moveClosedRadialItem(items, 'eraser', -1), ['eraser', 'quickColor1', 'inputMode']);
  assert.deepEqual(moveClosedRadialItem(items, 'quickColor1', -1), items);
});

test('closed radial expands the arc automatically to keep larger selections spaced', () => {
  const smallRadius = closedRadialOrbitRadius(4, 1);
  const largeRadius = closedRadialOrbitRadius(CLOSED_RADIAL_ITEM_IDS.length, 1);
  const angularStep = (136 / (CLOSED_RADIAL_ITEM_IDS.length - 1)) * Math.PI / 180;
  const centerSpacing = 2 * largeRadius * Math.sin(angularStep / 2);
  assert.ok(largeRadius > smallRadius);
  assert.ok(centerSpacing >= 29);
  assert.ok(closedRadialOrbitRadius(4, 1.2) > smallRadius);
});
