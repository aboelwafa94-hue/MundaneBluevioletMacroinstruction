import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const floatingToolbar = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');

test('zoom lock persists by document and remains independent for each reader layer', () => {
  assert.match(workspace, /const ZOOM_LOCK_KEY = 'aew:zoom-lock'/);
  assert.match(workspace, /zoomLocks\[layer\] === true/);
  assert.match(workspace, /const zoomLockStorageKey = workspaceViewStorageKey\(documentSettingKey\(ZOOM_LOCK_KEY, docId\), viewStateScope\)/);
  assert.match(workspace, /readJSON<unknown>\(\s*zoomLockStorageKey,\s*readJSON<unknown>\(documentSettingKey\(ZOOM_LOCK_KEY, docId\), \{\}\),?\s*\)/);
  assert.match(workspace, /writeJSON\(zoomLockStorageKey, zoomLocks\)/);
});

test('locked zoom blocks direct changes, pinch/buttons, fit changes, and linked-pane updates', () => {
  assert.match(workspace, /const setZoom = useCallback\(\(nextZoom:[\s\S]*?if \(zoomLockedRef\.current\) \{ pingZoomPill\(\); return; \}[\s\S]*?setZoomState\(nextZoom\)/);
  assert.match(workspace, /const applyFitMode = useCallback\(\(nextFit:[\s\S]*?if \(zoomLockedRef\.current\) return;/);
  assert.match(workspace, /const zoomBy = useCallback\([\s\S]*?if \(zoomLockedRef\.current\) \{ pingZoomPill\(\); return; \}/);
  assert.match(workspace, /lastAppliedZoomSyncRevision\.current = zoomSyncRequest\.revision;\s*if \(zoomLockedRef\.current\) return;/);
  assert.match(workspace, /if \(!isPdfFullscreen \|\| !zoomPickMode \|\| zoomLockedRef\.current\) return;/);
});

test('main and floating zoom controls expose the lock and disable zoom changes while locked', () => {
  assert.match(workspace, /testId="button-zoom-lock"/);
  assert.match(workspace, /data-testid="button-fullscreen-zoom-in"[\s\S]*?disabled=\{zoomLocked\}/);
  assert.match(floatingToolbar, /testId="floating-view-zoom-lock"/);
  assert.match(floatingToolbar, /testId="floating-app-zoom-lock"/);
  assert.match(floatingToolbar, /disabled=\{p\.zoomLocked\}/);
});
