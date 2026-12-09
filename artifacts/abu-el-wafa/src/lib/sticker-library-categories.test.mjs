import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const dialog = readFileSync(fileURLToPath(new URL('../components/sticker-library-panel.tsx', import.meta.url)), 'utf8');
const entry = readFileSync(fileURLToPath(new URL('../components/sticker-library-dialog.tsx', import.meta.url)), 'utf8');
const library = readFileSync(fileURLToPath(new URL('./sticker-library.ts', import.meta.url)), 'utf8');
const workspace = readFileSync(fileURLToPath(new URL('../pages/workspace.tsx', import.meta.url)), 'utf8');

test('sticker categories expose all, recent, favorites, no-group, and saved groups', () => {
  for (const id of ['all', 'recent', 'favorites', 'no-group']) {
    assert.match(dialog, new RegExp(`data-testid="sticker-category-${id}"`));
  }
  assert.ok(dialog.includes('data-testid={`sticker-category-group-${group.id}`}'));
  assert.match(dialog, /localStorage\.setItem\(CATEGORY_KEY, activeCategory\)/);
  assert.match(dialog, /\[touch-action:pan-x\]/);
  assert.match(dialog, /overflow-x-auto overscroll-x-contain/);
});

test('the add action is contextual for the active group or general library', () => {
  assert.match(dialog, /data-testid="sticker-category-add"/);
  assert.match(dialog, /data-testid="sticker-add-menu"/);
  assert.match(dialog, /side="top" className="theme-chrome z-\[140\] min-w-52"/);
  assert.match(dialog, /startUpload\(activeGroup\.id\)/);
  assert.match(dialog, /startUpload\(null\)/);
  assert.match(dialog, /startImport\(group\.id\)/);
  assert.match(dialog, /beginCreateGroup/);
});

test('one non-modal library panel replaces the separate manager screen', () => {
  assert.match(dialog, /data-testid="sticker-floating-picker"/);
  assert.match(dialog, /aria-modal="false"/);
  assert.match(dialog, /data-testid="sticker-picker-upload-input"/);
  assert.match(dialog, /data-testid="sticker-picker-import-input"/);
  assert.match(entry, /export \{ default \} from '\.\/sticker-library-panel'/);
  assert.doesNotMatch(dialog, /sticker-library-manager|sticker-manager-back-to-picker|managerOpen/);
});

test('the add action targets the open group and keeps general-library choices contextual', () => {
  assert.match(dialog, /startUpload\(activeGroup\.id\)/);
  assert.match(dialog, /startImport\(group\.id\)/);
  assert.match(dialog, /addSticker\(file, \{ groupId \}\)/);
  assert.match(dialog, /startUpload\(null\)/);
  assert.match(dialog, /beginCreateGroup/);
  assert.match(dialog, /استيراد مجموعة ZIP/);
  assert.match(dialog, /اختيار صور لإضافتها بعد الإنشاء/);
});

test('group and sticker management remain available from the library context', () => {
  assert.match(dialog, /تصدير المجموعة ZIP/);
  assert.match(dialog, /إعادة تسمية وتغيير الرمز/);
  assert.match(dialog, /حذف المجموعة/);
  assert.match(dialog, /تأكيد حذف المجموعة/);
  assert.match(dialog, /تفاصيل والقص|التفاصيل والقص/);
  assert.match(dialog, /removeStickerBackground/);
  assert.match(dialog, /restoreStickerOriginal/);
  assert.match(dialog, /replaceStickerImage/);
});

test('sticker actions insert on the open page, update recent use, favorites, and groups', () => {
  assert.match(dialog, /await onInsert\(file, item\.crop\);\s*recordStickerUse\(item\.id\)/);
  assert.match(dialog, /recordStickerUse\(item\.id\);\s*refresh\(\);\s*setNotice\(t\(`تم إدراج/);
  assert.match(dialog, /setStickerFavorite\(item\.id, !item\.favorite\)/);
  assert.match(dialog, /assignStickersToGroup\(\[item\.id\], groupId\)/);
  assert.match(library, /exportStickerGroupZip/);
  assert.match(library, /lastUsedAt: Number\.isFinite/);
  assert.match(library, /exportStickerGroupZip/);
});

test('sticker insertion targets the active PDF page or whiteboard page', () => {
  const start = workspace.indexOf('const insertImageOnActivePage');
  const insertion = workspace.slice(start, workspace.indexOf('const applyWhiteboardPhoto', start));
  assert.notEqual(start, -1);
  assert.match(insertion, /const pageDimensions = layer === 'board'/);
  assert.match(insertion, /whiteboardPages\[pageRef\.current - 1\]/);
  assert.match(insertion, /sizes\?\.\[pageRef\.current - 1\]/);
  assert.match(insertion, /const key = annotationKeyFor\(layer, pageRef\.current\)/);
  assert.match(insertion, /commit\(key, \[\.\.\.current, image\]\)/);
});
