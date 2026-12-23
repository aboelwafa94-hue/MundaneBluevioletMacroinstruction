import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_READER_DRAWER_SETTINGS,
  moveReaderDrawerItem,
  normalizeReaderDrawerSettings,
  setReaderDrawerItemVisible,
  visibleReaderDrawerItems,
} from './reader-drawer-settings';

test('drawer defaults keep the existing shortcut set and page counter', () => {
  assert.deepEqual(visibleReaderDrawerItems(DEFAULT_READER_DRAWER_SETTINGS, 'leftQuick'), [
    'whiteboard',
    'mini-whiteboard',
    'calculator',
    'stickers',
  ]);
  assert.ok(!visibleReaderDrawerItems(DEFAULT_READER_DRAWER_SETTINGS, 'leftFull').includes('scientific-library'));
  assert.equal(DEFAULT_READER_DRAWER_SETTINGS.showPageNumber, true);
});

test('normalization removes unknown and duplicate entries while retaining valid choices', () => {
  const normalized = normalizeReaderDrawerSettings({
    leftQuick: {
      order: ['calculator', 'calculator', 'unknown', 'stickers'],
      hidden: ['stickers', 'unknown', 'stickers'],
    },
    rightRotation: { order: ['rotate-custom'], hidden: ['rotate-left'] },
    showPageNumber: false,
  });

  assert.deepEqual(normalized.leftQuick.order, ['calculator', 'stickers', 'whiteboard', 'mini-whiteboard']);
  assert.deepEqual(normalized.leftQuick.hidden, ['stickers']);
  assert.deepEqual(normalized.rightRotation.order, ['rotate-custom', 'rotate-left', 'rotate-right']);
  assert.deepEqual(normalized.rightRotation.hidden, ['rotate-left']);
  assert.equal(normalized.showPageNumber, false);
});

test('visibility and ordering updates affect only the selected drawer stage', () => {
  const hidden = setReaderDrawerItemVisible(DEFAULT_READER_DRAWER_SETTINGS, 'rightZoom', 'zoom-lock', false);
  const moved = moveReaderDrawerItem(hidden, 'rightZoom', 'fit-width', -1);

  assert.deepEqual(visibleReaderDrawerItems(moved, 'rightZoom'), ['zoom-in', 'zoom-out', 'fit-width']);
  assert.deepEqual(visibleReaderDrawerItems(moved, 'leftQuick'), visibleReaderDrawerItems(DEFAULT_READER_DRAWER_SETTINGS, 'leftQuick'));
  assert.deepEqual(visibleReaderDrawerItems(moved, 'rightRotation'), visibleReaderDrawerItems(DEFAULT_READER_DRAWER_SETTINGS, 'rightRotation'));
  assert.equal(moved.showPageNumber, true);
});

