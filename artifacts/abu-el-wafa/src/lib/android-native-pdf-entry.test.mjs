import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workspaceSource = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const librarySource = readFileSync(new URL('../pages/library.tsx', import.meta.url), 'utf8');

test('library PDFs route directly into the workspace and Android auto-attaches native rendering', () => {
  assert.match(librarySource, /navigate\(`\/document\/\$\{encodeURIComponent\(docId\)\}`\)/);
  assert.match(workspaceSource, /preference !== 'native' \|\| autoLaunchedAndroidNativePdfDocs\.has\(viewportKey\)/);
  assert.match(workspaceSource, /void launchAndroidNativePdf\(\)/);
  assert.doesNotMatch(workspaceSource, /button-open-android-native-pdf-preview/);
});

test('Android workspace exposes an old-reader switch and flushes annotations before switching', () => {
  assert.match(workspaceSource, /data-testid="button-switch-android-pdf-reader"/);
  assert.match(workspaceSource, /data-testid="button-switch-android-pdf-reader-fullscreen"/);
  assert.match(workspaceSource, /onAndroidReaderToggle=\{canSwitchAndroidReader \? switchAndroidReader : undefined\}/);
  assert.match(workspaceSource, /t\('العارض القديم', 'Old reader'\)/);
  assert.match(workspaceSource, /await syncAndroidNativePdfAnnotationJournal\(\);\s*setAndroidNativePdfReaderPreference\(nextPreference\)/);
  assert.match(workspaceSource, /preference === 'legacy'[\s\S]*?closeAndroidNativePdfViewport\(nativeViewportId\)/);
});

test('Android back-to-library control flushes pane state and the native annotation journal', () => {
  assert.match(workspaceSource, /const returnToLibrary = useCallback\(async \(\) => \{[\s\S]*?await flushWorkspacePanes\(\);[\s\S]*?await syncAndroidNativePdfAnnotationJournal\(\);[\s\S]*?navigate\('\//);
  assert.match(workspaceSource, /data-testid="button-workspace-back-library" onClick=\{\(\) => \{ void returnToLibrary\(\); \}\}/);
  assert.match(workspaceSource, /const backToLibrary = \(\) => \{[\s\S]*?await readerExitFlushRef\.current\(\);[\s\S]*?await syncAndroidNativePdfAnnotationJournal\(\);[\s\S]*?leaveWorkspace\(\)/);
  assert.match(workspaceSource, /const back = async \(\) => \{[\s\S]*?await flush\(\);[\s\S]*?await syncAndroidNativePdfAnnotationJournal\(\)/);
});

test('Android geometry guides reveal the existing React page renderer for accurate guide input', () => {
  assert.match(workspaceSource, /if \(!nativeViewportId \|\| !isAndroidTauriRuntime\(\)\) return;[\s\S]*?const geometryToolNeedsWebRenderer = Boolean\(geometryTools\?\.tool && geometryTools\.visible\);/);
  assert.match(workspaceSource, /&& !geometryToolNeedsWebRenderer;/);
  assert.match(workspaceSource, /geometryTools\?\.tool, geometryTools\?\.visible/);
  assert.match(workspaceSource, /<GeometryToolOverlay[\s\S]*?onCommit=\{p\.onGeometryCommit\}/);
});
