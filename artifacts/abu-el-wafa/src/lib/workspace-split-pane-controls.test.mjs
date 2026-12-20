import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('split view keeps one reader bar and one drawer handle pair that follow the focused pane', () => {
  assert.match(source, /\{shortcutOwner && \(\s*<div data-testid="fullscreen-reader-controls"/);
  assert.doesNotMatch(source, /\(shortcutOwner \|\| sharedPaneLayout\)/);
  assert.doesNotMatch(source, /renderEdgeHandles\(pane\)/);
  assert.match(source, /onPointerDownCapture=\{\(\) => paneFocus\(pane\)\}/);
  assert.match(source, /shortcutOwner=\{layout\.activePane === pane\}/);
  assert.match(source, /meta && shortcutOwner && \(\s*<WorkspaceToolbarPortal/);
  assert.match(source, /hideBottomQuickInputMode=\{layout\.mode === 'split' \|\| layout\.mode === 'compare'\}/);
  assert.match(source, /\(!hideBottomQuickInputMode \|\| layer === 'board'\)/);
  assert.match(source, /\{!hideBottomQuickInputMode && <button type="button" data-testid="button-quick-input-mode"/);
});

test('the active pane restores its own tool preferences into the single toolbar', () => {
  assert.match(source, /if \(!shortcutOwner\) return;\s*const nextPrefs = normalizeToolPreferences/);
  assert.match(source, /setPrefs\(nextPrefs\)/);
  assert.match(source, /setShapeToolSettings\(nextShapeToolSettings\)/);
  assert.match(source, /writeJSON\(toolPrefsStorageKey,\s*storedPrefs\)/);
  assert.match(source, /if \(layer !== 'board'\) writeJSON\(documentSettingKey\(PREFS_KEY,\s*docId\),\s*storedPrefs\)/);
});
