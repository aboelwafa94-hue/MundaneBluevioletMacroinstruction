import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  applyWorkspaceFileDrop,
  DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS,
  normalizeWorkspaceFileDrawerSettings,
  resolveWorkspaceFileDropTarget,
  workspaceFileDrawerActionForEdge,
} from './workspace-file-drawer';

const canvas = { left: 0, top: 0, right: 1000, bottom: 800 };
const baseLayout = {
  openIds: ['old-primary', 'old-floating'],
  primaryId: 'old-primary',
  secondaryId: 'old-floating',
  activePane: 'primary' as const,
  mode: 'floating' as const,
  orientation: 'vertical' as const,
  ratio: 0.5,
  syncScroll: false,
  maximizedPane: null,
  floating: { x: 90, y: 54, width: 470, height: 510, opacity: 96, pinned: false, hidden: false },
};

test('file drawer settings default to edge swipes and normalize each edge independently', () => {
  assert.deepEqual(normalizeWorkspaceFileDrawerSettings(null), DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS);
  assert.deepEqual(normalizeWorkspaceFileDrawerSettings({ mode: 'invalid', leftAction: 'bogus', rightAction: 'none' }), {
    mode: 'edge',
    leftAction: 'open-documents',
    rightAction: 'none',
  });
  assert.equal(workspaceFileDrawerActionForEdge(DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS, 'right'), 'library');
  assert.equal(workspaceFileDrawerActionForEdge(DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS, 'left'), 'open-documents');
});

test('file drop targets distinguish center replacement, split edges, and the floating PDF', () => {
  assert.equal(resolveWorkspaceFileDropTarget({ mode: 'single', x: 500, y: 400, canvas }), 'primary');
  assert.equal(resolveWorkspaceFileDropTarget({ mode: 'single', x: 5, y: 400, canvas }), 'split-left');
  assert.equal(resolveWorkspaceFileDropTarget({ mode: 'single', x: 500, y: 5, canvas }), 'split-top');
  assert.equal(resolveWorkspaceFileDropTarget({
    mode: 'floating', x: 200, y: 150, canvas, floatingVisible: true,
    floating: { left: 90, top: 54, right: 560, bottom: 564 },
  }), 'floating');
});

test('dropping into the floating PDF replaces its document without deleting either library file', () => {
  const next = applyWorkspaceFileDrop(baseLayout, 'floating', 'new-floating', true);
  assert.equal(next.primaryId, 'old-primary');
  assert.equal(next.secondaryId, 'new-floating');
  assert.deepEqual(next.openIds, ['old-primary', 'old-floating', 'new-floating']);
  assert.equal(next.mode, 'floating');
});

test('split drops place the new document in the requested physical region', () => {
  const rightInRtl = applyWorkspaceFileDrop(baseLayout, 'split-right', 'new-right', true);
  assert.equal(rightInRtl.mode, 'split');
  assert.equal(rightInRtl.orientation, 'vertical');
  assert.equal(rightInRtl.primaryId, 'new-right');
  assert.equal(rightInRtl.secondaryId, 'old-primary');

  const leftInRtl = applyWorkspaceFileDrop(baseLayout, 'split-left', 'new-left', true);
  assert.equal(leftInRtl.primaryId, 'old-primary');
  assert.equal(leftInRtl.secondaryId, 'new-left');

  const bottom = applyWorkspaceFileDrop(baseLayout, 'split-bottom', 'new-bottom', true);
  assert.equal(bottom.orientation, 'horizontal');
  assert.equal(bottom.secondaryId, 'new-bottom');
});

test('settings keep the library icon and expose both edge choices and drag/drop targets', async () => {
  const [workspace, settings] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /data-testid="button-fullscreen-files"/);
  assert.match(workspace, /data-testid=\{`workspace-edge-swipe-\$\{edge\}`\}/);
  assert.match(workspace, /data-testid=\{`workspace-edge-handle-\$\{edge\}`\}/);
  assert.match(workspace, /data-testid=\{`sidebar-file-drag-\$\{d\.id\}`\}/);
  assert.match(workspace, /data-testid=\{`file-drop-preview-\$\{libraryFileDrag\.target\}`\}/);
  assert.match(workspace, /aew:close-library-files/);
  assert.match(settings, /select-file-drawer-left-action/);
  assert.match(settings, /select-file-drawer-right-action/);
  assert.match(settings, /testPrefix="workspace-file-drawer-mode"/);
  assert.match(settings, /setWorkspaceFileDrawer\(\{ \.\.\.DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS \}\)/);
});
