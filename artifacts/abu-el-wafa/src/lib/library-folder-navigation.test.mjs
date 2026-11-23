import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const library = await readFile(new URL('../pages/library.tsx', import.meta.url), 'utf8');

test('the All filter returns from a folder to the library root', () => {
  assert.match(library, /data-testid=\{`filter-\$\{id\}`\} onClick=\{\(\) => \{ setKind\(id\); if \(id === 'all' \|\| id === 'folders' \|\| id === 'pdf'\) \{ setFolderId\(null\); setScope\('library'\); \} \}/);
});

test('library heading, search, sorting, and document filters share the top control row', () => {
  const headerStart = library.indexOf('<header className="flex flex-wrap items-center gap-4 mb-6">');
  const headerEnd = library.indexOf('</header>', headerStart);
  const searchStart = library.indexOf('data-testid="library-search-control"', headerStart);
  const sortStart = library.indexOf('data-testid="button-sort"', headerStart);
  const filtersStart = library.indexOf('data-testid="library-kind-filters"', headerStart);
  const toolbarStart = library.indexOf('{/* Toolbar */}', headerEnd);
  const searchInputStart = library.indexOf('data-testid="input-search"', searchStart);

  assert.ok(headerStart >= 0 && headerEnd > headerStart);
  assert.ok(filtersStart > headerStart && searchStart > filtersStart && searchInputStart > searchStart && sortStart > searchInputStart && sortStart < headerEnd);
  assert.ok(toolbarStart > headerEnd);
  assert.equal(library.indexOf('data-testid="input-search"', headerEnd), -1);
  assert.equal(library.indexOf('data-testid="button-sort"', headerEnd), -1);
  assert.match(library.slice(searchStart, searchInputStart), /min-w-\[9rem\] max-w-\[18rem\] grow shrink basis-48/);
  assert.match(library.slice(filtersStart, headerEnd), /flex w-full min-w-0 max-w-full flex-wrap[^"]*sm:w-auto/);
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

test('the entire library sidebar navigation scrolls while settings stay reachable', () => {
  const scrollStart = library.indexOf('<div data-testid="library-sidebar-scroll"');
  const settingsFooterStart = library.indexOf('<div className="shrink-0 p-3 border-t border-sidebar-border', scrollStart);
  const settingsButton = library.indexOf('testId="button-open-settings"', settingsFooterStart);
  assert.ok(scrollStart >= 0 && settingsFooterStart > scrollStart);
  assert.match(library.slice(scrollStart, settingsFooterStart), /min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y/);
  assert.ok(library.indexOf('testId="button-open-scientific-library"') > scrollStart);
  assert.ok(library.indexOf('data-testid="button-sidebar-new-folder"') > scrollStart);
  assert.ok(settingsButton > settingsFooterStart, 'Settings remain in the fixed footer outside the scrolling area');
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
