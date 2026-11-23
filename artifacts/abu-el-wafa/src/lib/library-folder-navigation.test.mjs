import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const library = await readFile(new URL('../pages/library.tsx', import.meta.url), 'utf8');

test('the All filter returns from a folder to the library root', () => {
  assert.match(library, /data-testid=\{`filter-\$\{id\}`\} onClick=\{\(\) => \{ setKind\(id\); if \(id === 'all' \|\| id === 'folders' \|\| id === 'pdf'\) \{ setFolderId\(null\); setScope\('library'\); \} \}/);
});

test('folders expose a visible back button and a library breadcrumb', () => {
  assert.match(library, /data-testid="button-library-back"[\s\S]*?aria-label=\{t\('رجوع', 'Back'\)\}/);
  assert.match(library, /data-testid="button-breadcrumb-library" onClick=\{\(\) => openFolder\(null, 'folders'\)\}/);
  assert.match(library, /if \(folderId\) \{\s*const parentId = activeFolder\?\.parentId \?\? null;\s*openFolder\(parentId, parentId \? 'all' : 'folders'\);/);
});

test('the library keeps a visible action that returns to the main file list', () => {
  assert.match(library, /data-testid="button-main-library"/);
  assert.match(library, /data-testid="button-main-library-mobile"/);
  assert.match(library, /setScope\('library'\);[\s\S]*setFolderId\(null\);[\s\S]*setKind\('all'\);/);
});

test('folder cards preview up to three documents, including nested-folder contents', () => {
  assert.match(library, /const folderPreviewDocs = useMemo\(\(\) => \{[\s\S]*?let parentId = doc\.folderId;[\s\S]*?if \(preview\.length < 3\)/);
  assert.equal((library.match(/data-testid=\{`folder-preview-\$\{f\.id\}`\}/g) ?? []).length, 2);
  assert.match(library, /folderPreviewDocs\.get\(f\.id\)[\s\S]*?<MiniThumb key=\{doc\.id\} doc=\{doc\} \/>/);
});

test('external file-drop overlay resets when leaving, dropping, or ending a drag', () => {
  assert.match(library, /if \(nextTarget instanceof Node && e\.currentTarget\.contains\(nextTarget\)\) return;\s*setDragging\(false\)/);
  assert.match(library, /window\.addEventListener\('drop', resetDragOverlay, true\)/);
  assert.match(library, /window\.addEventListener\('dragend', resetDragOverlay, true\)/);
  assert.match(library, /window\.addEventListener\('blur', resetDragOverlay\)/);
});
