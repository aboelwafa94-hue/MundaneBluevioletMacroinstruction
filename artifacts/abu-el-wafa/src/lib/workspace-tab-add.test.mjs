import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyWorkspaceLibraryPickToLayout } from './workspace-library-picker.mjs';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('a + button at the end of the tabs opens the library picker as a new tab', () => {
  assert.match(source, /data-testid="button-workspace-tab-add" onClick=\{\(\) => setAddChooserOpen\(true\)\}/);
  // The button sits inside the scrolling tablist, after the document tabs.
  assert.ok(source.indexOf('layout.openIds.map((docId) => {') < source.indexOf('button-workspace-tab-add'));
  assert.ok(source.indexOf('button-workspace-tab-add') < source.indexOf("Workspace view options"));
  // Picking flushes annotations first (existing selectWorkspaceLibraryDocument path).
  assert.match(source, /await flushWorkspacePanes\(\);\s*persistSessionSnapshotNow\(\);\s*setLayout\(nextLayout\)/);
});

test('single-mode pick keeps open tabs and adds the new one', () => {
  const layout = { openIds: ['a', 'b'], primaryId: 'a', secondaryId: null, mode: 'single', activePane: 'primary', floating: {} };
  const next = applyWorkspaceLibraryPickToLayout(layout, { mode: 'single', anchorDocId: 'a', selectedDocId: 'c' });
  assert.deepEqual(next.openIds, ['a', 'b', 'c']);
  assert.equal(next.primaryId, 'c');
});

test('the + chooser offers new note, library, PDF, PPTX and image and opens the result as a tab', () => {
  const chooser = readFileSync(new URL('../components/workspace-add-chooser.tsx', import.meta.url), 'utf8');
  for (const id of ['workspace-add-new-note', 'workspace-add-from-library', 'workspace-add-pdf', 'workspace-add-pptx', 'workspace-add-image']) {
    assert.ok(chooser.includes(`data-testid="${id}"`), id);
  }
  assert.doesNotMatch(chooser, /docx|msword/i);
  assert.match(source, /<WorkspaceAddChooser open=\{addChooserOpen\}[\s\S]*onOpenFromLibrary=\{\(\) => beginWorkspaceLibraryPick\('single'\)\} onOpenDocument=\{openNewDocumentAsTab\}/);
  assert.match(source, /const openNewDocumentAsTab[\s\S]*?await flushWorkspacePanes\(\);[\s\S]*?setLayout\(nextLayout\)/);
});

test('the open-mode menu has a "ملف جديد" row that opens the same chooser', () => {
  assert.match(source, /data-testid="workspace-open-mode-new-file" onSelect=\{\(\) => setAddChooserOpen\(true\)\}/);
  assert.ok(source.indexOf('workspace-open-mode-new-file') < source.indexOf('workspace-open-mode-single'));
});
