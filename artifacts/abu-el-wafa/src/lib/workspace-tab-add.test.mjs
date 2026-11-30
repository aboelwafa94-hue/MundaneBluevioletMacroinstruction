import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyWorkspaceLibraryPickToLayout } from './workspace-library-picker.mjs';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('a + button at the end of the tabs opens the library picker as a new tab', () => {
  assert.match(source, /data-testid="button-workspace-tab-add" onClick=\{\(\) => beginWorkspaceLibraryPick\('single'\)\}/);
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
