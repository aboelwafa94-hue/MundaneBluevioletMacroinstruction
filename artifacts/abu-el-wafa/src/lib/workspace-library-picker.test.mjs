import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { applyWorkspaceLibraryPickToLayout } from './workspace-library-picker.mjs';

const workspace = readFileSync(fileURLToPath(new URL('../pages/workspace.tsx', import.meta.url)), 'utf8');
const library = readFileSync(fileURLToPath(new URL('../pages/library.tsx', import.meta.url)), 'utf8');
const layout = () => ({
  openIds: ['current', 'older'],
  primaryId: 'current',
  secondaryId: null,
  mode: 'single',
  activePane: 'primary',
  maximizedPane: null,
  primaryViewSource: null,
  floating: { x: 1, y: 2, width: 300, height: 400, opacity: 90, pinned: false, hidden: true },
});

test('single mode changes the visible document without closing other tabs', () => {
  const current = layout();
  const result = applyWorkspaceLibraryPickToLayout(current, { mode: 'single', anchorDocId: 'current', selectedDocId: 'next' });
  assert.deepEqual(current.openIds, ['current', 'older']);
  assert.equal(result?.primaryId, 'next');
  assert.equal(result?.secondaryId, null);
  assert.equal(result?.mode, 'single');
  assert.deepEqual(result?.openIds, ['current', 'older', 'next']);
});

test('single mode retains the active reading position when a duplicated PDF is kept in its secondary pane', () => {
  const current = {
    ...layout(),
    openIds: ['same', 'older'],
    primaryId: 'same',
    secondaryId: 'same',
    mode: 'split',
    activePane: 'secondary',
  };
  const result = applyWorkspaceLibraryPickToLayout(current, {
    mode: 'single',
    anchorDocId: 'same',
    selectedDocId: 'same',
  });
  assert.equal(result?.mode, 'single');
  assert.equal(result?.primaryId, 'same');
  assert.equal(result?.primaryViewSource, 'secondary');
});

test('split, floating, and compare keep the active file and other open tabs', () => {
  for (const mode of ['split', 'floating', 'compare']) {
    const result = applyWorkspaceLibraryPickToLayout(layout(), { mode, anchorDocId: 'current', selectedDocId: 'next' });
    assert.equal(result?.primaryId, 'current');
    assert.equal(result?.secondaryId, 'next');
    assert.equal(result?.mode, mode);
    assert.deepEqual(result?.openIds, ['current', 'older', 'next']);
    if (mode === 'floating') {
      assert.equal(result?.activePane, 'secondary');
      assert.equal(result?.floating.hidden, false);
    }
  }
});

test('the same PDF can open in both split panes only when explicitly allowed', () => {
  const current = layout();
  assert.equal(
    applyWorkspaceLibraryPickToLayout(current, { mode: 'split', anchorDocId: 'current', selectedDocId: 'current' }),
    null,
  );
  const result = applyWorkspaceLibraryPickToLayout(current, {
    mode: 'split',
    anchorDocId: 'current',
    selectedDocId: 'current',
    allowDuplicatePdf: true,
  });
  assert.equal(result?.mode, 'split');
  assert.equal(result?.primaryId, 'current');
  assert.equal(result?.secondaryId, 'current');
  assert.deepEqual(result?.openIds, ['current', 'older']);
  assert.equal(result?.activePane, 'primary');
  assert.equal(current.secondaryId, null);
  assert.deepEqual(current.openIds, ['current', 'older']);
});

test('same-file selection remains unavailable for floating and compare modes', () => {
  for (const mode of ['floating', 'compare']) {
    assert.equal(
      applyWorkspaceLibraryPickToLayout(layout(), {
        mode,
        anchorDocId: 'current',
        selectedDocId: 'current',
        allowDuplicatePdf: true,
      }),
      null,
    );
  }
});

test('a different active secondary file keeps its document-level view when moved into the primary pane', () => {
  const current = {
    ...layout(),
    openIds: ['main', 'active', 'older'],
    primaryId: 'main',
    secondaryId: 'active',
    mode: 'split',
    activePane: 'secondary',
  };
  const result = applyWorkspaceLibraryPickToLayout(current, {
    mode: 'split',
    anchorDocId: 'active',
    selectedDocId: 'next',
  });
  assert.equal(result?.primaryId, 'active');
  assert.equal(result?.primaryViewSource, null);
  assert.equal(result?.secondaryId, 'next');
});

test('a duplicate-PDF secondary view keeps its pane-specific reading position', () => {
  const current = {
    ...layout(),
    openIds: ['same', 'older'],
    primaryId: 'same',
    secondaryId: 'same',
    mode: 'split',
    activePane: 'secondary',
  };
  const result = applyWorkspaceLibraryPickToLayout(current, {
    mode: 'compare',
    anchorDocId: 'same',
    selectedDocId: 'next',
  });
  assert.equal(result?.primaryId, 'same');
  assert.equal(result?.primaryViewSource, 'secondary');
  assert.equal(result?.secondaryId, 'next');
});

test('one icon menu offers all modes and stays above the workspace toolbar arrow', () => {
  assert.match(workspace, /data-testid="button-workspace-open-mode-menu"/);
  assert.doesNotMatch(workspace, /data-testid="select-add-workspace-document"/);
  assert.doesNotMatch(workspace, /data-testid="select-workspace-mode"/);
  for (const mode of ['single', 'split', 'floating', 'compare']) {
    assert.match(workspace, new RegExp(`data-testid="workspace-open-mode-${mode}"`));
    assert.match(workspace, new RegExp(`beginWorkspaceLibraryPick\\('${mode}'\\)`));
  }
  assert.match(workspace, /DropdownMenuContent align="end" side="bottom" sideOffset=\{6\} className="theme-chrome z-\[100\]/);
});

test('the picker is a floating dialog in the workspace and reuses the library book cards', () => {
  assert.match(workspace, /<WorkspaceLibraryPicker/);
  assert.match(workspace, /onSelect=\{selectWorkspaceLibraryDocument\}/);
  assert.doesNotMatch(workspace, /navigate\('\/\?workspacePicker=1'\)/);
  assert.match(workspace, /const reloadFromSecondary = pane === 'primary' && layout\.primaryViewSource === 'secondary';/);
  assert.match(workspace, /await flushWorkspacePanes\(\);\s+persistSessionSnapshotNow\(\);\s+setLayout\(nextLayout\);/);
  assert.match(library, /export function WorkspaceLibraryPicker/);
  assert.match(library, /max-h-\[84dvh\] w-\[min\(94vw,72rem\)\]/);
  assert.match(library, /<LibraryGrid density=\{density\} pickerScale>/);
  assert.match(library, /pickerMode/);
  assert.match(library, /data-testid="input-workspace-library-picker-search"/);
  assert.match(library, /overflow-x-hidden overflow-y-auto overscroll-contain touch-pan-y/);
  assert.match(library, /workspace-library-picker-filter-\$\{value\}/);
  assert.match(library, /data-testid="workspace-library-picker-breadcrumb"/);
  const pickerControls = library.match(/data-testid="workspace-library-picker-controls-row"[\s\S]*?data-testid="workspace-library-picker-filters"/)?.[0] ?? '';
  assert.match(pickerControls, /workspace-library-picker-breadcrumb/);
  assert.match(pickerControls, /input-workspace-library-picker-search/);
  assert.match(workspace, /hidePinnedFullscreenExit=\{\(layout\.mode === 'floating' && hiddenFloatingWindows && pane === 'primary'\) \|\| !!workspacePickerMode\}/);
  assert.match(library, /workspace-library-picker-back-folder/);
  assert.match(library, /workspace-library-picker-folder-\$\{folder\.id\}/);
  assert.match(library, /setCurrentFolderId\(folder\.id\)/);
  assert.match(library, /LIBRARY_DENSITY_LAYOUTS\[density\]\.minCardWidth \+ 12/);
  assert.match(library, /\(mode === 'split' \|\| mode === 'floating'\) && doc\.kind === 'pdf'/);
  assert.match(library, /workspace-library-picker-same-pdf-\$\{doc\.id\}/);
  assert.match(workspace, /allowDuplicatePdf: mode === 'split' && selectedDoc\.kind === 'pdf'/);
  assert.match(workspace, /layout\.floatingWindows\.filter\(\(item\) => !item\.hidden\)\.map\(\(floatingWindow\)/);
  assert.match(workspace, /viewStateScope: WorkspacePaneViewScope \| null = floatingWindow/);
  assert.match(library, /اختر الملف الذي سيظهر بجانب الملف الحالي/);
  assert.match(library, /اختر الملف الذي تريد فتحه في نافذة عائمة/);
  assert.match(library, /اختر الملف الذي تريد مقارنته بالملف الحالي/);
  assert.match(library, /pickerMode \? 'object-contain' : 'object-cover'/);
});
