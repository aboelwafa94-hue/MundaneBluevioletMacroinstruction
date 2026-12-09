import 'fake-indexeddb/auto';
import { File } from 'node:buffer';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { clearAllData, getBlob } from './db';
import {
  addSticker, applyColorKey, assignStickersToGroup, createStickerGroup, exportStickerGroupZip,
  exportStickerLibraryZip, getStickerBlob, getStickerFile, importStickerLibraryZip, moveStickerGroup,
  readStickerLibrary, recordStickerUse, removeSticker, removeStickerGroup, renameStickerGroup, setStickerFavorite, updateSticker,
} from './sticker-library';
import { createStoredZip, readStoredZip } from './sticker-archive';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

const storage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
const image = () => new File([new Uint8Array([1, 2, 3, 4])], 'sample.png', { type: 'image/png' });

before(async () => {
  storage.clear();
  await clearAllData();
});

after(async () => {
  await clearAllData();
  storage.clear();
});

test('stored ZIPs round-trip and reject unsafe paths or corrupt bytes', () => {
  const source = new Uint8Array([0, 1, 2, 3, 250]);
  const zip = createStoredZip([{ name: 'manifest.json', data: new TextEncoder().encode('{}') }, { name: 'images/sample.png', data: source }]);
  const files = readStoredZip(zip);
  assert.deepEqual(files.get('images/sample.png'), source);
  assert.throws(() => createStoredZip([{ name: '../outside.png', data: source }]), /مسار غير آمن/);

  const corrupt = zip.slice();
  const payloadIndex = corrupt.indexOf(250);
  corrupt[payloadIndex] ^= 1;
  assert.throws(() => readStoredZip(corrupt), /سلامة/);
});

test('stickers keep searchable metadata, crop settings, and local blobs through document cleanup', async () => {
  storage.clear();
  const group = createStickerGroup('علوم');
  const sticker = await addSticker(image(), {
    name: 'خلية',
    description: 'رسم توضيحي',
    tags: ['أحياء', 'خلية'],
    groupId: group.id,
    size: { width: 20, height: 10 },
  });
  updateSticker(sticker.id, { crop: { left: 0.1, top: 0, right: 0.15, bottom: 0 } });
  assert.equal(readStickerLibrary().items[0]?.groupId, group.id);
  assert.equal(readStickerLibrary().items[0]?.crop.left, 0.1);
  assert.equal((await getStickerBlob(sticker))?.size, 4);
  assert.equal((await getStickerFile(sticker)).name, 'خلية.png');

  await clearAllData();
  const restored = readStickerLibrary().items[0];
  assert.equal(restored?.id, sticker.id);
  assert.equal((await getBlob(sticker.currentBlobKey))?.size, 4);
});

test('sticker ZIP import/export round-trips groups and images without replacing unless requested', async () => {
  storage.clear();
  const group = createStickerGroup('أشكال');
  const sticker = await addSticker(image(), { name: 'مثلث', groupId: group.id, size: { width: 20, height: 10 } });
  const zip = await exportStickerLibraryZip();
  const file = new File([zip], 'stickers.zip', { type: 'application/zip' });

  const merged = await importStickerLibraryZip(file);
  assert.equal(merged.imported, 1);
  assert.equal(readStickerLibrary().items.length, 2);
  assert.equal(readStickerLibrary().groups.length, 2);

  const replaced = await importStickerLibraryZip(file, 'replace');
  assert.equal(replaced.imported, 1);
  const library = readStickerLibrary();
  assert.equal(library.items.length, 1);
  assert.equal(library.items[0]?.name, sticker.name);
  assert.equal(library.groups[0]?.name, 'أشكال');
  assert.equal((await getStickerBlob(library.items[0]!))?.size, 4);
});

test('ZIP images imported from an open group join that group without importing duplicate groups', async () => {
  storage.clear();
  const destination = createStickerGroup('المجموعة الحالية', '📚');
  const source = createStickerGroup('مجموعة النسخة', '🧪');
  await addSticker(image(), { name: 'ملصق المصدر', groupId: source.id, size: { width: 20, height: 10 } });
  const zip = await exportStickerLibraryZip();
  const file = new File([zip], 'source.zip', { type: 'application/zip' });

  const result = await importStickerLibraryZip(file, 'merge', { targetGroupId: destination.id });
  const library = readStickerLibrary();

  assert.deepEqual(result, { imported: 1, groups: 0 });
  assert.equal(library.groups.length, 2);
  assert.equal(library.items.filter((item) => item.groupId === destination.id).length, 1);
  assert.equal(library.items.filter((item) => item.groupId === source.id).length, 1);
  await assert.rejects(importStickerLibraryZip(file, 'replace', { targetGroupId: destination.id }), /لا يمكن استبدال المكتبة/);
  assert.equal(readStickerLibrary().groups.length, 2);
});

test('renaming and deleting a group preserves its stickers and their local image bytes', async () => {
  storage.clear();
  const group = createStickerGroup('قديم', '📁');
  const sticker = await addSticker(image(), { name: 'ملصق محفوظ', groupId: group.id, size: { width: 20, height: 10 } });
  renameStickerGroup(group.id, 'المجموعة الجديدة', '📚');
  assert.equal(readStickerLibrary().groups[0]?.name, 'المجموعة الجديدة');
  assert.equal(readStickerLibrary().groups[0]?.icon, '📚');

  removeStickerGroup(group.id);
  const library = readStickerLibrary();
  assert.equal(library.groups.length, 0);
  assert.equal(library.items[0]?.groupId, null);
  assert.equal((await getStickerBlob(sticker))?.size, 4);
});

test('favorites, recently used order, group assignment, and group ZIP export persist locally', async () => {
  storage.clear();
  const firstGroup = createStickerGroup('أحياء', '🧠');
  const secondGroup = createStickerGroup('رياضيات', '🔢');
  const first = await addSticker(image(), { name: 'خلية', groupId: firstGroup.id, size: { width: 20, height: 10 } });
  const second = await addSticker(image(), { name: 'مربع', groupId: secondGroup.id, size: { width: 20, height: 10 } });

  setStickerFavorite(first.id, true);
  recordStickerUse(first.id, 100);
  recordStickerUse(second.id, 200);
  assignStickersToGroup([first.id], secondGroup.id);
  moveStickerGroup(secondGroup.id, -1);

  const saved = readStickerLibrary();
  assert.equal(saved.items.find((item) => item.id === first.id)?.favorite, true);
  assert.equal(saved.items.find((item) => item.id === first.id)?.lastUsedAt, 100);
  assert.equal(saved.items.find((item) => item.id === second.id)?.lastUsedAt, 200);
  assert.equal(saved.items.find((item) => item.id === first.id)?.groupId, secondGroup.id);
  assert.deepEqual(saved.groups.map((group) => group.name), ['رياضيات', 'أحياء']);

  const groupZip = await exportStickerGroupZip(secondGroup.id);
  const imported = await importStickerLibraryZip(new File([groupZip], 'math.zip', { type: 'application/zip' }), 'replace');
  const restored = readStickerLibrary();
  assert.equal(imported.imported, 2);
  assert.equal(restored.groups[0]?.icon, '🔢');
  assert.equal(restored.items.find((item) => item.name === 'خلية')?.favorite, true);
  assert.equal(restored.items.find((item) => item.name === 'خلية')?.lastUsedAt, 100);
});

test('removing a sticker deletes its local image bytes but not unrelated library data', async () => {
  storage.clear();
  const first = await addSticker(image(), { size: { width: 10, height: 10 } });
  const second = await addSticker(image(), { size: { width: 10, height: 10 } });
  await removeSticker(first.id);
  assert.equal(await getBlob(first.currentBlobKey), undefined);
  assert.equal(readStickerLibrary().items[0]?.id, second.id);
});

test('local color-key processing clears matching pixels and feathers edge pixels', () => {
  const pixels = new Uint8ClampedArray([
    255, 255, 255, 255,
    250, 250, 250, 255,
    0, 0, 0, 255,
  ]);
  applyColorKey(pixels, { r: 255, g: 255, b: 255 }, 2, 20);
  assert.equal(pixels[3], 0);
  assert.ok(pixels[7]! > 0 && pixels[7]! < 255);
  assert.equal(pixels[11], 255);
});
