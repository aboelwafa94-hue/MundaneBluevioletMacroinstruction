import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const dialog = readFileSync(fileURLToPath(new URL('../components/sticker-library-dialog.tsx', import.meta.url)), 'utf8');
const library = readFileSync(fileURLToPath(new URL('./sticker-library.ts', import.meta.url)), 'utf8');
const workspace = readFileSync(fileURLToPath(new URL('../pages/workspace.tsx', import.meta.url)), 'utf8');

test('sticker categories expose all, recent, favorites, no-group, and saved groups', () => {
  for (const id of ['all', 'recent', 'favorites', 'no-group']) {
    assert.match(dialog, new RegExp(`data-testid="sticker-category-${id}"`));
  }
  assert.ok(dialog.includes('data-testid={`sticker-category-group-${group.id}`}'));
  assert.match(dialog, /localStorage\.setItem\(STICKER_CATEGORY_STORAGE_KEY, activeCategory\)/);
  assert.match(dialog, /touch-action:pan-x/);
  assert.match(dialog, /overflow-x-auto overscroll-x-contain/);
});

test('the fixed add menu provides image import, ZIP import, and group creation', () => {
  assert.match(dialog, /data-testid="sticker-category-add"/);
  assert.match(dialog, /onSelect=\{\(\) => uploadRef\.current\?\.click\(\)\}/);
  assert.match(dialog, /onSelect=\{\(\) => importRef\.current\?\.click\(\)\}/);
  assert.match(dialog, /onSelect=\{\(\) => openCreateGroup\(\)\}/);
});

test('the workspace picker is non-modal and the full manager remains reachable', () => {
  assert.match(dialog, /data-testid="sticker-floating-picker"/);
  assert.match(dialog, /aria-modal="false"/);
  assert.match(dialog, /data-testid="sticker-picker-manage"/);
  assert.match(dialog, /data-testid="sticker-manager-back-to-picker"/);
  assert.match(dialog, /data-testid="sticker-library-manager"/);
  assert.match(dialog, /data-testid="sticker-picker-upload-input"/);
  assert.match(dialog, /data-testid="sticker-picker-import-input"/);
});

test('sticker actions insert on the open page, update recent use, favorites, and groups', () => {
  assert.match(dialog, /await onInsert\(file, item\.crop\);\s*recordStickerUse\(item\.id\)/);
  assert.match(dialog, /recordStickerUse\(item\.id\);\s*setNotice\(t\(`تم إدراج/);
  assert.match(dialog, /setStickerFavorite\(item\.id, !item\.favorite\)/);
  assert.match(dialog, /assignStickersToGroup\(ids, groupId\)/);
  assert.match(library, /exportStickerGroupZip/);
  assert.match(library, /lastUsedAt: Number\.isFinite/);
  assert.match(library, /exportStickerGroupZip/);
});

test('sticker insertion targets the active PDF page or whiteboard page', () => {
  const start = workspace.indexOf('const insertImageOnActivePage');
  const insertion = workspace.slice(start, workspace.indexOf('const applyWhiteboardPhoto', start));
  assert.notEqual(start, -1);
  assert.match(insertion, /const pageDimensions = layer === 'board'/);
  assert.match(insertion, /whiteboardPages\[page - 1\]/);
  assert.match(insertion, /sizes\?\.\[page - 1\]/);
  assert.match(insertion, /const key = annotationKeyFor\(layer, page\)/);
  assert.match(insertion, /commit\(key, \[\.\.\.current, image\]\)/);
});
