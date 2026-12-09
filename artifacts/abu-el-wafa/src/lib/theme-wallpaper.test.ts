import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearAllData, createDoc, deleteStartupBackground, deleteStartupPortrait, deleteThemeWallpaper, getBlob, getDoc,
  getStartupBackground, getStartupPortrait, getThemeWallpaper, saveStartupBackground, saveStartupPortrait, saveThemeWallpaper,
} from './db';

test('app appearance images persist separately from library data', async () => {
  const light = new Blob(['light-wallpaper'], { type: 'image/png' });
  const dark = new Blob(['dark-wallpaper'], { type: 'image/webp' });
  const portrait = new Blob(['startup-portrait'], { type: 'image/jpeg' });
  const startupBackground = new Blob(['startup-background'], { type: 'image/png' });
  await saveThemeWallpaper('light', light);
  await saveThemeWallpaper('dark', dark);
  await saveStartupPortrait(portrait);
  await saveStartupBackground(startupBackground);
  await createDoc({
    id: 'temporary-pdf',
    kind: 'pdf',
    title: 'Temporary PDF',
    createdAt: 1,
    updatedAt: 1,
    openedAt: null,
    favorite: false,
    folderId: null,
    pageCount: 1,
    size: 3,
    thumbnail: null,
    lastPage: 1,
  }, new Blob(['pdf-bytes'], { type: 'application/pdf' }));

  assert.equal(await (await getThemeWallpaper('light'))?.text(), 'light-wallpaper');
  assert.equal(await (await getThemeWallpaper('dark'))?.text(), 'dark-wallpaper');
  assert.equal(await (await getStartupPortrait())?.text(), 'startup-portrait');
  assert.equal(await (await getStartupBackground())?.text(), 'startup-background');

  await clearAllData();

  assert.equal(await getDoc('temporary-pdf'), undefined);
  assert.equal(await getBlob('temporary-pdf'), undefined);
  assert.equal(await (await getThemeWallpaper('light'))?.text(), 'light-wallpaper');
  assert.equal(await (await getThemeWallpaper('dark'))?.text(), 'dark-wallpaper');
  assert.equal(await (await getStartupPortrait())?.text(), 'startup-portrait');
  assert.equal(await (await getStartupBackground())?.text(), 'startup-background');

  await deleteThemeWallpaper('light');
  assert.equal(await getThemeWallpaper('light'), undefined);
  assert.equal(await (await getThemeWallpaper('dark'))?.text(), 'dark-wallpaper');
  await deleteStartupPortrait();
  assert.equal(await getStartupPortrait(), undefined);
  await deleteStartupBackground();
  assert.equal(await getStartupBackground(), undefined);
});
