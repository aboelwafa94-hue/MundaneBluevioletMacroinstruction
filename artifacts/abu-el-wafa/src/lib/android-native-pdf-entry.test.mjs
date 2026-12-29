import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workspaceSource = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const librarySource = readFileSync(new URL('../pages/library.tsx', import.meta.url), 'utf8');
const nativeReaderSource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfReaderView.kt', import.meta.url), 'utf8');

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

test('Android routes only unported page overlays through the migration compatibility path', () => {
  assert.match(workspaceSource, /if \(!nativeViewportId \|\| !isAndroidTauriRuntime\(\)\) return;[\s\S]*?const reactPageGestureNeedsPdfJs = meta\?\.kind === 'pdf' && layer === 'page' && \(/);
  assert.match(workspaceSource, /geometryTools\?\.tool && geometryTools\.visible && geometryTools\.tool !== 'ruler'[\s\S]*?translatorSelectionActive[\s\S]*?teacherSelectionMode !== null[\s\S]*?miniWhiteboardPlacementActive[\s\S]*?miniWhiteboardResizeActive[\s\S]*?presenterOn && !androidSourceScopedPresenter[\s\S]*?remote\.presenter\.visible/);
  assert.match(workspaceSource, /&& !reactPageGestureNeedsPdfJs;/);
  assert.match(workspaceSource, /miniWhiteboardPlacementActive, miniWhiteboardResizeActive[\s\S]*?remote\.presenter\.visible, teacherSelectionMode, translatorSelectionActive/);
  assert.match(workspaceSource, /<GeometryToolOverlay[\s\S]*?onCommit=\{p\.onGeometryCommit\}/);
  assert.match(workspaceSource, /<TeacherSelectionOverlay[\s\S]*?onComplete=\{\(points\) => p\.onTeacherSelectionComplete/);
  assert.match(workspaceSource, /translatorSelectionActive && p\.pdf/);
});

test('Android ruler guide and constrained pen strokes run in the native viewport', () => {
  assert.match(workspaceSource, /geometryTools\.tool !== 'ruler'/);
  assert.match(workspaceSource, /nativeRulerGuideActive[\s\S]*?geometryTools\?\.tool === 'ruler'[\s\S]*?geometryTools\.visible/);
  assert.match(workspaceSource, /setAndroidNativePdfGeometryGuide\(\{[\s\S]*?guide: geometryTools\?\.tool === 'ruler' \? geometryTools : null/);
  assert.match(workspaceSource, /aew:native-pdf-geometry-guide-change/);
  assert.match(nativeReaderSource, /fun setGeometryGuide\(/);
  assert.match(nativeReaderSource, /private fun drawGeometryGuide\(/);
  assert.match(nativeReaderSource, /private fun nativeRulerDrawingEnabled\(\)/);
  assert.match(nativeReaderSource, /val distance = deltaX \* cos\(angle\)\.toFloat\(\) \+ deltaY \* sin\(angle\)\.toFloat\(\)/);
  assert.match(nativeReaderSource, /geometryGuideListener\?\.invoke\(guide\.toString\(\)\)/);
});
