import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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
  const leftFull = visibleReaderDrawerItems(DEFAULT_READER_DRAWER_SETTINGS, 'leftFull');
  assert.equal(leftFull[leftFull.indexOf('page-settings') + 1], 'page-turning');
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

test('page turning shortcut appears in the second left opening with book mode third on Android PDFs', async () => {
  const [workspace, panel] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/page-settings-panel.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /section="leftFull" item="page-turning"[\s\S]*?button-open-page-turning[\s\S]*?setPageSettingsOpen\(true\)/);
  assert.match(panel, /\['single', 'صفحة واحدة', 'Single page'\][\s\S]*?\['continuous', 'تمرير متصل', 'Continuous'\][\s\S]*?allowAndroidBookMode \? \[\['book'/);
});

test('previously saved quick-opening placement migrates to the second left opening', () => {
  const migrated = normalizeReaderDrawerSettings({
    leftQuick: { order: ['page-turning', 'calculator'], hidden: [] },
    leftFull: { order: ['page-navigation', 'page-settings'], hidden: [] },
  });
  assert.ok(!migrated.leftQuick.order.includes('page-turning'));
  assert.equal(migrated.leftFull.order[migrated.leftFull.order.indexOf('page-settings') + 1], 'page-turning');
});

