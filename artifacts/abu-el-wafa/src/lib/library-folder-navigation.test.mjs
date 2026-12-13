import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const library = await readFile(new URL('../pages/library.tsx', import.meta.url), 'utf8');
const libraryIndex = await readFile(new URL('./library-index.ts', import.meta.url), 'utf8');
const stylesheet = await readFile(new URL('../index.css', import.meta.url), 'utf8');

test('the All filter returns from a folder to the library root', () => {
  assert.match(library, /data-testid=\{`filter-\$\{id\}`\} onClick=\{\(\) => \{ setKind\(id\); if \(id === 'all' \|\| id === 'folders' \|\| id === 'pdf'\) \{ setFolderId\(null\); setScope\('library'\); \} \}/);
});

test('library heading, search, sorting, and document filters share the top control row', () => {
  const headerStart = library.indexOf('<header className="mb-5 flex flex-wrap items-center gap-x-2.5 gap-y-3 lg:flex-nowrap">');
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
  assert.match(library.slice(searchStart, searchInputStart), /min-w-\[8rem\] max-w-\[18rem\] grow shrink basis-40/);
  assert.match(library.slice(filtersStart, headerEnd), /flex w-full min-w-0 max-w-full flex-wrap[^"]*sm:w-auto lg:w-auto lg:shrink-0/);
});

test('folders expose a visible back button and a library breadcrumb', () => {
  assert.match(library, /data-testid="button-library-back"[\s\S]*?aria-label=\{t\('رجوع', 'Back'\)\}/);
  assert.match(library, /data-testid="button-breadcrumb-library" onClick=\{\(\) => openFolder\(null, 'folders'\)\}/);
  assert.match(library, /if \(folderId\) \{\s*const parentId = activeFolder\?\.parentId \?\? null;\s*openFolder\(parentId, parentId \? 'all' : 'folders'\);/);
});

test('the main sidebar removes its back arrow while the mobile back action remains', () => {
  assert.doesNotMatch(library, /data-testid="button-main-library"/);
  assert.match(library, /data-testid="button-main-library-mobile"/);
  assert.match(library, /setScope\('library'\);[\s\S]*setFolderId\(null\);[\s\S]*setKind\('all'\);/);
});

test('the sidebar uses a hamburger toggle in its header and keeps the list scrollable', () => {
  const sidebarStart = library.indexOf('<aside');
  const sidebarEnd = library.indexOf('</aside>', sidebarStart);
  const sidebar = library.slice(sidebarStart, sidebarEnd);
  const toggle = sidebar.indexOf('data-testid="button-toggle-library-sidebar"');
  const scroll = sidebar.indexOf('data-testid="library-sidebar-scroll"');
  assert.ok(toggle >= 0 && toggle < scroll);
  assert.match(sidebar.slice(0, scroll), /<Menu aria-hidden="true" className="size-5" \/>/);
  assert.match(sidebar.slice(scroll), /min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y/);
  assert.equal((sidebar.match(/data-testid="button-toggle-library-sidebar"/g) ?? []).length, 1);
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

test('compact folder cards preview only three documents, including nested-folder contents', () => {
  assert.match(library, /buildLibraryIndex\(docs, folders\)/);
  assert.match(libraryIndex, /let parentId = doc\.folderId;[\s\S]*?if \(preview\.length < 3\)/);
  assert.equal((library.match(/data-testid=\{`folder-preview-\$\{f\.id\}`\}/g) ?? []).length, 2);
  assert.match(library, /function FolderGrid\(\{ children \}[\s\S]*?repeat\(auto-fill, minmax\(min\(100%, 8\.5rem\), 10\.25rem\)\)/);
  assert.match(library, /folderPreviewDocs\.get\(f\.id\)[\s\S]*?<MiniThumb key=\{doc\.id\} doc=\{doc\} compact \/>/);
  assert.match(library, /function MiniThumb\(\{ doc, compact = false \}[\s\S]*?compact \? 'size-12' : 'size-14'/);
  assert.equal((library.match(/className="folder-preview-stack flex[^"]*overflow-hidden"/g) ?? []).length, 2);
  assert.equal((library.match(/<FolderPreviewPopup folderId=\{f\.id\}/g) ?? []).length, 2);
  assert.match(library, /function FolderPreviewPopup\([\s\S]*?documents\.slice\(0, 3\)[\s\S]*?onOpen\(doc\.id\)/);
  assert.match(stylesheet, /folder-hover-popup \[data-testid\^="button-folder-preview-file-"\]:is\(:hover, :focus-visible\)[\s\S]*?scale: 1\.12/);
  assert.match(library, /className="folder-file-hover-preview"[\s\S]*?aspect-\[3\/4\][\s\S]*?\{doc\.title\}/);
  assert.match(stylesheet, /folder-hover-popup \[data-testid\^="button-folder-preview-file-"\]:is\(:hover, :focus-visible\) \.folder-file-hover-preview[\s\S]*?visibility: visible/);
  const folderCards = [...library.matchAll(/<button data-testid=\{`card-folder-\$\{f\.id\}`\}[\s\S]*?<\/button>/g)];
  assert.equal(folderCards.length, 2);
  assert.ok(folderCards.every(([card]) => !card.includes('مجلدات فرعية') && !card.includes('subfolders')));
});

test('large result grids render in bounded batches while preserving full result counts', () => {
  assert.match(library, /const renderLimit = renderState\.key === renderKey \? renderState\.limit : 96/);
  assert.match(library, /visible\.slice\(0, renderLimit\)/);
  assert.match(library, /renderedDocs\.map\(\(d, i\) =>/);
  assert.match(library, /data-testid="button-library-load-more"/);
  assert.match(library, /visible\.length\} من \$\{docs\.length\}/);
  assert.match(library, /draggable=\{d\.kind === 'pdf' \|\| d\.kind === 'pptx'\}/);
});

test('folder drag targets stay responsive and moves update only the document folder assignment', () => {
  assert.match(library, /const moveTo = \(d: DocMeta, fid: string \| null\) => updateDoc\(d\.id, \{ folderId: fid \}\)/);
  assert.match(library, /onDrop=\{\(e\) => handleFolderDrop\(e, f\)\}/);
  assert.match(library, /onDrop=\{\(e\) => handleDocDrop\(e, d\)\}/);
  assert.match(library, /e\.dataTransfer\.setData\('application\/x-aew-document', d\.id\)/);
});

test('folder previews rise above the library sidebar while hovered, focused, or pinned open', () => {
  assert.match(library, /<main className="library-main relative flex flex-1 flex-col min-w-0 min-h-0 h-full overflow-hidden z-\[2\]">/);
  assert.match(library, /data-preview-open=\{openFolderPreviewId === f\.id\}/);
  assert.match(stylesheet, /\.library-main:has\(\.folder-hover-card:hover\),[\s\S]*?\.library-main:has\(\.folder-hover-card:focus-within\),[\s\S]*?\.library-main:has\(\.folder-hover-card\[data-preview-open="true"\]\)\s*\{\s*z-index:\s*20;/);
  assert.match(library, /'hidden md:flex shrink-0 flex-col bg-sidebar border-e border-sidebar-border h-full z-10/);
});

test('long library names scroll only when clipped and follow their text direction', () => {
  assert.match(library, /function LibraryNameMarquee\([\s\S]*?textWidth > viewport\.clientWidth \+ 2/);
  assert.match(library, /LibraryNameMarquee name=\{name\} maxLines=\{1\} className="min-w-0 flex-1"/);
  assert.match(library, /'--library-name-marquee-offset': `\$\{marquee\.direction === 'rtl' \? marquee\.distance : -marquee\.distance\}px`/);
  assert.match(library, /library-name-marquee-track is-overflowing/);
  assert.match(library, /lineTops\.size > maxLines/);
  assert.equal((library.match(/<FolderNameMarquee name=\{f\.name\} \/>/g) ?? []).length, 2);
  assert.equal((library.match(/<FolderMenu folder=\{f\}[\s\S]*?data-testid=\{`folder-count-\$\{f\.id\}`\}/g) ?? []).length, 2);
  assert.match(library, /LibraryNameMarquee name=\{doc\.title\} maxLines=\{2\}[^>]*library-doc-name-/);
  assert.match(stylesheet, /\.library-name-marquee-track\[data-direction="rtl"\]\s*\{[^}]*flex-direction:\s*row-reverse/s);
  assert.match(stylesheet, /prefers-reduced-motion: reduce[\s\S]*?\.library-name-marquee-track\.is-overflowing[\s\S]*?animation:\s*none !important/);
  assert.match(stylesheet, /folder-hover-card:is\(:hover, :focus-within\)[\s\S]*?scale: 1\.18/);
  assert.match(stylesheet, /folder-hover-card:is\(:hover, :focus-within\) > \.folder-hover-popup[\s\S]*?visibility: visible/);
  assert.match(stylesheet, /prefers-reduced-motion: reduce[\s\S]*?folder-hover-card:is\(:hover, :focus-within\)[\s\S]*?scale: 1/);
});

test('library card actions keep touch targets while reducing favorite badge size', () => {
  assert.match(library, /data-testid=\{`button-favorite-\$\{doc\.id\}`\}[\s\S]*?size-11[\s\S]*?before:inset-1/);
  assert.match(library, /mt-1\.5 flex items-start gap-1 rounded-lg border border-border\/30 bg-card\/65/);
  assert.match(library, /data-testid=\{`tooltip-library-file-\$\{doc\.id\}`\}/);
  assert.match(library, /doc\.pageCount[\s\S]*?pages/);
  assert.match(library, /gap-x-4 gap-y-5/);
});

test('external file-drop overlay resets when leaving, dropping, or ending a drag', () => {
  assert.match(library, /if \(nextTarget instanceof Node && e\.currentTarget\.contains\(nextTarget\)\) return;\s*setDragging\(false\)/);
  assert.match(library, /window\.addEventListener\('drop', resetDragOverlay, true\)/);
  assert.match(library, /window\.addEventListener\('dragend', resetDragOverlay, true\)/);
  assert.match(library, /window\.addEventListener\('blur', resetDragOverlay\)/);
});
