import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workspaceSource = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const librarySource = readFileSync(new URL('../pages/library.tsx', import.meta.url), 'utf8');
const nativeReaderSource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfReaderView.kt', import.meta.url), 'utf8');
const nativeOverlaySource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfWorkspaceOverlay.kt', import.meta.url), 'utf8');
const nativeBridgeSource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfTransferBridge.kt', import.meta.url), 'utf8');
const nativeActivitySource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/MainActivity.kt', import.meta.url), 'utf8');
const nativeExportSource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfExport.kt', import.meta.url), 'utf8');
const nativeManifestSource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
const nativeShareActivitySource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfShareActivity.kt', import.meta.url), 'utf8');
const nativeExternalSessionStoreSource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfExternalSessionStore.kt', import.meta.url), 'utf8');
const nativeReaderActivitySource = readFileSync(new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfReaderActivity.kt', import.meta.url), 'utf8');

test('library PDFs route directly into the workspace and Android auto-attaches native rendering', () => {
  assert.match(librarySource, /navigate\(`\/document\/\$\{encodeURIComponent\(docId\)\}`\)/);
  assert.match(workspaceSource, /const viewportKey = `\$\{nativeViewportId\}:\$\{docId\}:\$\{layer\}`/);
  assert.match(workspaceSource, /autoLaunchedAndroidNativePdfDocs\.has\(viewportKey\)/);
  assert.match(workspaceSource, /void launchAndroidNativePdf\(\)/);
  assert.doesNotMatch(workspaceSource, /button-open-android-native-pdf-preview/);
});

test('Android whiteboard pages use the native viewport and preserve the shared board annotation store', () => {
  assert.match(workspaceSource, /createAndroidNativeWhiteboardPdf\(whiteboardPages\.map/);
  assert.match(workspaceSource, /annotationLayer,\s*annotationDocId: annotationLayer === 'board' \? sharedWhiteboardIdRef\.current \?\? docId : docId/);
  assert.match(workspaceSource, /if \(!androidNativePdfAttached \|\| androidNativePdfLayer !== layer\)[\s\S]*?pendingNativeViewportAnnotationsRef\.current\.set\(`\$\{layer\}:\$\{pageNumber\}`/);
  assert.match(workspaceSource, /nativeBoardSourceSignatureRef\.current === nativeBoardSourceSignature[\s\S]*?void launchAndroidNativePdf\(\)/);
  assert.match(nativeOverlaySource, /annotationDocId,\s*page,\s*java\.util\.UUID\.randomUUID\(\)\.toString\(\)/);
  assert.match(nativeOverlaySource, /dispatchAnnotationSelection\(viewportId, docId, annotationLayer/);
});

test('Android native view suppresses every hidden React PDF page canvas', () => {
  const ownershipStart = workspaceSource.indexOf('const nativePdfOwnsRendering =');
  const ownershipEnd = workspaceSource.indexOf('const renderPageSlot =', ownershipStart);
  const ownership = workspaceSource.slice(ownershipStart, ownershipEnd);
  assert.match(ownership, /isAndroidTauriRuntime\(\)[\s\S]*?!!nativeViewportId[\s\S]*?meta\?\.kind === 'pdf'/);
  assert.doesNotMatch(ownership, /androidNativePdfAttached|androidNativePdfLayer/);
  assert.equal(
    (workspaceSource.match(/nativePdfOwnsRendering=\{nativePdfOwnsRendering\}/g) ?? []).length,
    2,
  );
  assert.match(workspaceSource, /p\.live && p\.pdf && !p\.nativePdfOwnsRendering/);
  assert.match(workspaceSource, /autoUseNativeTextSelection=\{isAndroidTauriRuntime\(\) && androidNativePdfPreference === 'native' && androidNativePdfAttached\}/);
});

test('Android book mode pages and turns stay inside the native PDF viewport', () => {
  assert.match(workspaceSource, /bookMode: isPdfBookMode/);
  assert.match(workspaceSource, /setAndroidNativePdfBookMode\(nativeViewportId, isPdfBookMode\)/);
  assert.match(nativeReaderSource, /private var bookMode = penStyle\.optBoolean\("bookMode", false\)/);
  assert.match(nativeReaderSource, /if \(bookMode\) \{[\s\S]*?drawPage\(canvas, activePage - 1/);
  assert.match(nativeReaderSource, /private fun beginBookPageTurnGesture\(/);
  assert.match(nativeReaderSource, /resolveNativePdfBookPageDelta\(/);
  assert.match(nativeReaderSource, /fun setBookMode\(enabled: Boolean\)/);
  assert.match(nativeBridgeSource, /fun setWorkspaceBookMode\(viewportId: String, enabled: Boolean\)/);
  assert.match(nativeOverlaySource, /fun setBookMode\(viewportId: String, enabled: Boolean\)/);
});

test('native Android page geometry drives the React workspace page sizes', () => {
  assert.match(nativeReaderSource, /setPageGeometryListener/);
  assert.match(nativeReaderSource, /pageGeometryListener\?\.invoke\(pageSizes\.map \{ it\.width to it\.height \}\)/);
  assert.match(nativeOverlaySource, /aew:native-pdf-page-geometry-change/);
  assert.match(nativeOverlaySource, /PAGE_GEOMETRY_CHUNK_SIZE = 500/);
  assert.match(workspaceSource, /window\.addEventListener\('aew:native-pdf-page-geometry-change'/);
  assert.match(workspaceSource, /geometryCollector\.accept\(detail, nativeViewportId, docId\)/);
  assert.match(workspaceSource, /setSizes\(resolvedSizes\)/);
  assert.match(workspaceSource, /measuredSizes\.current = new Map\(resolvedSizes\.map/);
});

test('Android workspace exposes only the native reader and keeps the legacy implementation out of its controls', () => {
  assert.doesNotMatch(workspaceSource, /button-switch-android-pdf-reader|onAndroidReaderToggle|androidReaderPreference/);
  assert.match(workspaceSource, /const androidNativePdfPreference = 'native' as const/);
  assert.match(workspaceSource, /const viewportKey = `\$\{nativeViewportId\}:\$\{docId\}:\$\{layer\}`;[\s\S]*?void launchAndroidNativePdf\(\)/);
  assert.match(workspaceSource, /closeAndroidNativePdfViewport\(nativeViewportId\)/);
});

test('Android annotated PDF export uses native rendering and never silently falls back to PDF.js', () => {
  const actionStart = workspaceSource.indexOf('onExportAnnotatedPdf: () => {');
  const actionEnd = workspaceSource.indexOf('onShape:', actionStart);
  const exportAction = workspaceSource.slice(actionStart, actionEnd);
  assert.match(exportAction, /if \(isAndroidTauriRuntime\(\)\) \{[\s\S]*?showAndroidNativePdfExportDialog/);
  assert.match(exportAction, /تصدير PDF الأصلي غير جاهز/);
  assert.match(nativeOverlaySource, /NativePdfExportService\(activity\)\.export/);
  assert.match(nativeExportSource, /PdfRenderer/);
  assert.match(nativeExportSource, /PdfDocument/);
  assert.match(nativeExportSource, /NativePdfAnnotationRenderer/);
  assert.match(nativeExportSource, /NativePdfExportJournal\.mergePageAnnotations/);
  assert.match(nativeExportSource, /pageRotationForPage/);
  assert.match(nativeOverlaySource, /journalWorker\.submit \{\}\.get\(30, TimeUnit\.SECONDS\)/);
  assert.match(nativeReaderSource, /fun pageRotationForExport\(pageNumber: Int\): Float/);
  assert.match(nativeExportSource, /pendingAnnotationJournalJson/);
  assert.match(nativeActivitySource, /Intent\.ACTION_CREATE_DOCUMENT/);
});

test('Android PDF share intents open a persistent native session without routing through React', () => {
  assert.match(nativeManifestSource, /NativePdfShareActivity[\s\S]*?android:exported="true"[\s\S]*?android\.intent\.action\.SEND[\s\S]*?application\/pdf/);
  assert.match(nativeManifestSource, /NativePdfShareActivity[\s\S]*?android\.intent\.action\.VIEW[\s\S]*?application\/pdf/);
  assert.match(nativeShareActivitySource, /Intent\.ACTION_SEND \|\| action == Intent\.ACTION_VIEW/);
  assert.match(nativeShareActivitySource, /supportsOpenAction\(intent\.action\)/);
  assert.match(nativeShareActivitySource, /EXTRA_STREAM/);
  assert.match(nativeShareActivitySource, /NativePdfReaderActivity::class\.java/);
  assert.match(nativeShareActivitySource, /NativePdfExternalSessionStore\.compact/);
  assert.match(nativeExternalSessionStoreSource, /fun appendOperation\(/);
  assert.match(nativeExternalSessionStoreSource, /fun compact\(/);
  assert.match(nativeReaderActivitySource, /if \(isSharedSession\(\)\) visibility = View\.GONE/);
});

test('native page rendering retains cached detail during zoom and retries failed visible rasters', () => {
  assert.match(nativeReaderSource, /val page = cache\[index\][\s\S]*?canvas\.drawBitmap\(\s*page\.bitmap/);
  assert.match(nativeReaderSource, /MAX_VISIBLE_RENDER_RETRIES = 2/);
  assert.match(nativeReaderSource, /VISIBLE_RENDER_RETRY_DELAY_MS = 350L/);
  assert.match(nativeReaderSource, /failedRenderScales\.keys\.removeAll \{ it !in desired \}/);
  assert.match(nativeReaderSource, /if \(request\.pageIndex in visiblePages && attempts < MAX_VISIBLE_RENDER_RETRIES\)/);
});

test('Android back-to-library control flushes pane state and the native annotation journal', () => {
  assert.match(workspaceSource, /const returnToLibrary = useCallback\(async \(\) => \{[\s\S]*?await flushWorkspacePanes\(\);[\s\S]*?await syncAndroidNativePdfAnnotationJournal\(\);[\s\S]*?navigate\('\//);
  assert.match(workspaceSource, /data-testid="button-workspace-back-library" onClick=\{\(\) => \{ void returnToLibrary\(\); \}\}/);
  assert.match(workspaceSource, /const backToLibrary = \(\) => \{[\s\S]*?await readerExitFlushRef\.current\(\);[\s\S]*?await syncAndroidNativePdfAnnotationJournal\(\);[\s\S]*?leaveWorkspace\(\)/);
  assert.match(workspaceSource, /const back = async \(\) => \{[\s\S]*?await flush\(\);[\s\S]*?await syncAndroidNativePdfAnnotationJournal\(\)/);
});

test('Android presenter controls do not route the PDF surface back to PDF.js', () => {
  assert.doesNotMatch(workspaceSource, /reactPageGestureNeedsPdfJs/);
  const viewportOwnerStart = workspaceSource.indexOf('const active = androidNativePdfPreference');
  const viewportOwnerEnd = workspaceSource.indexOf('const updateViewport =', viewportOwnerStart);
  const viewportOwner = workspaceSource.slice(viewportOwnerStart, viewportOwnerEnd);
  assert.match(viewportOwner, /meta\?\.kind === 'pdf'[\s\S]*?androidNativePdfAttached[\s\S]*?androidNativePdfLayer === layer/);
  assert.doesNotMatch(viewportOwner, /presenterOn|remote\.presenter\.visible/);
  assert.match(workspaceSource, /<GeometryToolOverlay[\s\S]*?onCommit=\{p\.onGeometryCommit\}/);
  assert.match(workspaceSource, /<TeacherSelectionOverlay[\s\S]*?onComplete=\{\(points\) => p\.onTeacherSelectionComplete/);
  assert.match(workspaceSource, /translatorSelectionActive && p\.pdf/);
});

test('Android ruler, protractor, and compass run in the native viewport', () => {
  assert.match(workspaceSource, /nativeGeometryGuideActive[\s\S]*?Boolean\(geometryTools\?\.tool\)/);
  assert.match(workspaceSource, /setAndroidNativePdfGeometryGuide\(\{[\s\S]*?guide: geometryTools\?\.tool \? geometryTools : null/);
  assert.match(workspaceSource, /aew:native-pdf-geometry-guide-change/);
  assert.match(nativeReaderSource, /fun setGeometryGuide\(/);
  assert.match(nativeReaderSource, /private fun drawGeometryGuide\(/);
  assert.match(nativeReaderSource, /private fun drawProtractorGuide\(/);
  assert.match(nativeReaderSource, /private fun drawCompassGuide\(/);
  assert.match(nativeReaderSource, /private fun nativeGeometryDrawingEnabled\(\)/);
  assert.match(nativeReaderSource, /val distance = deltaX \* cos\(angle\)\.toFloat\(\) \+ deltaY \* sin\(angle\)\.toFloat\(\)/);
  assert.match(nativeReaderSource, /"draw-protractor" ->/);
  assert.match(nativeReaderSource, /"draw-compass" ->/);
  assert.match(nativeReaderSource, /geometryGuideListener\?\.invoke\(guide\.toString\(\)\)/);
});

test('Android teacher crop and solution-cover selection use native page gestures', () => {
  assert.match(workspaceSource, /setAndroidNativePdfPageSelection\(\{[\s\S]*?teacherSelectionMode === 'crop' \? 'teacher-crop' : 'teacher-cover'/);
  assert.match(workspaceSource, /nativeTeacherSelectionActive[\s\S]*?teacherSelectionMode !== null/);
  assert.match(workspaceSource, /aew:native-pdf-page-region-selected/);
  assert.match(workspaceSource, /button-native-selection-rectangle/);
  assert.match(workspaceSource, /button-native-selection-freehand/);
  assert.match(workspaceSource, /finishTeacherSelection\([\s\S]*?detail\.pageWidth![\s\S]*?detail\.pageHeight![\s\S]*?0,/);
  assert.match(nativeReaderSource, /fun setPageSelectionMode\(/);
  assert.match(nativeReaderSource, /MotionEvent\.TOOL_TYPE_STYLUS, MotionEvent\.TOOL_TYPE_ERASER, MotionEvent\.TOOL_TYPE_MOUSE -> true/);
  assert.match(nativeReaderSource, /MotionEvent\.TOOL_TYPE_FINGER -> pageSelectionAllowTouch/);
  assert.match(nativeReaderSource, /private fun beginPageSelection\(/);
  assert.match(nativeReaderSource, /private fun finishPageSelection\(/);
  assert.match(nativeOverlaySource, /fun setPageSelection\(/);
  assert.match(nativeOverlaySource, /dispatchPageRegionSelection\(/);
  assert.match(nativeBridgeSource, /fun setWorkspacePageSelection\(/);
  assert.match(nativeActivitySource, /setNativePdfWorkspacePageSelection\(/);
});

test('Android teacher crops rasterize on the native PDF worker and bypass PDF.js', () => {
  assert.match(workspaceSource, /teacherSelectionMode === 'crop'[\s\S]*?renderAndroidNativePdfTeacherCrop\(/);
  assert.match(workspaceSource, /aew:native-pdf-teacher-crop-result/);
  assert.match(workspaceSource, /nativeCropDataUrl \?\? null/);
  assert.match(workspaceSource, /data:image\/png;base64,\$\{imageBase64\}/);
  assert.match(nativeReaderSource, /fun renderTeacherCrop\(/);
  assert.match(nativeReaderSource, /renderWorker\.execute \{[\s\S]*?renderTeacherCropRegion/);
  assert.match(nativeReaderSource, /nativePdfTeacherCropPathPoints\(/);
  assert.match(nativeReaderSource, /clipPath\(selectionPath, android\.graphics\.Region\.Op\.DIFFERENCE\)/);
  assert.match(nativeOverlaySource, /fun renderTeacherCrop\(/);
  assert.match(nativeOverlaySource, /dispatchTeacherCropResult\(/);
  assert.match(nativeBridgeSource, /fun renderWorkspaceTeacherCrop\(/);
  assert.match(nativeActivitySource, /renderNativePdfWorkspaceTeacherCrop\(/);
});

test('Android text and OCR regions start from native gestures and hand results to the existing translator', () => {
  const textSelectionSource = readFileSync(new URL('../components/pdf-text-selection-layer.tsx', import.meta.url), 'utf8');
  assert.match(workspaceSource, /translatorSelectionActive\s*\?\s*translatorForceOcr \? 'translator-ocr' : 'translator-text'/);
  assert.match(workspaceSource, /button-native-selection-toggle-ocr/);
  assert.match(workspaceSource, /nativePdfTextSelectionRequest[\s\S]*?setNativePdfTextSelectionRequest/);
  assert.match(workspaceSource, /onNativeTextSelectionRequestHandled=\{handleNativePdfTextSelectionRequestHandled\}/);
  assert.match(textSelectionSource, /request\.pageNumber !== pageNumber/);
  assert.match(textSelectionSource, /!forceOcr && !request\.forceOcr && !textLayerReady/);
  assert.match(textSelectionSource, /onUseDictionary\(text, 'pdf-text'\)/);
  assert.match(textSelectionSource, /onUseDictionary\(text, 'ocr'\)/);
  assert.match(nativeReaderSource, /"translator-text", "translator-ocr"/);
  assert.match(nativeOverlaySource, /fun renderTextRegionForOcr\([\s\S]*?normalizeOcrRegion\(/);
  assert.match(nativeReaderSource, /val quad = region\.quadPoints\?\.takeIf \{ it\.size == 8 \}/);
  assert.match(workspaceSource, /navigationPageRef\.current = detail\.page!;\s*setPage\(detail\.page!\)/);
});
