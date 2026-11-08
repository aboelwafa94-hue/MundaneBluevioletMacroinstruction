import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { clearAllData, createDoc, deleteThemeWallpaper, getBlob, getDoc, getThemeWallpaper, saveThemeWallpaper } from './db';

test('theme wallpapers persist separately and survive clearing the document library', async () => {
  const light = new Blob(['light-wallpaper'], { type: 'image/png' });
  const dark = new Blob(['dark-wallpaper'], { type: 'image/webp' });
  await saveThemeWallpaper('light', light);
  await saveThemeWallpaper('dark', dark);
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

  await clearAllData();

  assert.equal(await getDoc('temporary-pdf'), undefined);
  assert.equal(await getBlob('temporary-pdf'), undefined);
  assert.equal(await (await getThemeWallpaper('light'))?.text(), 'light-wallpaper');
  assert.equal(await (await getThemeWallpaper('dark'))?.text(), 'dark-wallpaper');

  await deleteThemeWallpaper('light');
  assert.equal(await getThemeWallpaper('light'), undefined);
  assert.equal(await (await getThemeWallpaper('dark'))?.text(), 'dark-wallpaper');
});
