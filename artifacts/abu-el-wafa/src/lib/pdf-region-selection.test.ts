import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const sourceRoot = new URL('../../', import.meta.url);
const readSource = (path: string) => readFileSync(new URL(path, sourceRoot), 'utf8');

test('PDF selection uses a drawn region and falls back to OCR on that region only', () => {
  const selection = readSource('src/components/pdf-text-selection-layer.tsx');
  const ocr = readSource('src/lib/pdf-page-ocr.ts');
  const panel = readSource('src/components/smart-ocr-translator-panel.tsx');

  assert.match(selection, /textInsideRegion\(textLayerRef\.current, clientRect\)/);
  assert.match(selection, /const shouldForceOcr = forceOcr \|\| Boolean\(nativeRequest\?\.forceOcr\)/);
  assert.match(selection, /!shouldForceOcr && textLayerRef\.current/);
  assert.match(selection, /recognizePdfRegionLocally\(pdf, pageNumber, region, rotation/);
  assert.match(selection, /data-testid="button-selection-dictionary"/);
  assert.match(selection, /data-testid="button-selection-google"/);
  assert.match(ocr, /transform: \[1, 0, 0, 1, -left, -top\]/);
  assert.doesNotMatch(selection, /recognizePdfPageLocally/);
  assert.doesNotMatch(panel, /button-run-ocr|مسح الصفحة بـ OCR/);
});

test('selection hides the translator sheet and restores it only for dictionary lookup', () => {
  const workspace = readSource('src/pages/workspace.tsx');
  assert.match(workspace, /onStartSelection=\{\(\) => \{\s*setTranslatorOpen\(false\);\s*setTranslatorSelectionActive\(true\)/);
  assert.match(workspace, /const useDictionaryFromPage = useCallback\(\(text: string, source: 'pdf-text' \| 'ocr'\) => \{\s*handleTranslatorTextSelected\(text, source\);\s*setTranslatorSelectionActive\(false\);\s*setTranslatorForceOcr\(false\);\s*setNativePdfTextSelectionRequest\(null\);\s*setNativePdfTextSelectionProcessing\(false\);\s*setTranslatorOpen\(true\)/);
  assert.match(workspace, /onTranslatorUseDictionary=\{useDictionaryFromPage\}/);
  assert.match(workspace, /case 'ocr-selection': startOcrSelection\(\); break/);
  assert.match(workspace, /const startOcrSelection = useCallback\(\(\) => \{\s*if \(meta\?\.kind !== 'pdf' \|\| layer !== 'page'\) return;\s*pendingNativePdfTextSelectionsRef\.current\.clear\(\);\s*nativePdfTextSelectionRequestIdRef\.current \+= 1;\s*setTranslatorOpen\(false\);\s*setTranslatorSelectionActive\(true\);\s*setTranslatorForceOcr\(true\)/);
  assert.match(workspace, /translatorForceOcr=\{translatorForceOcr\}/);
});

test('Android digital-text selection uses the native parser before local OCR fallback', () => {
  const workspace = readSource('src/pages/workspace.tsx');
  const bridge = readSource('src/lib/android-native-pdf.ts');
  assert.match(workspace, /translatorForceOcr \|\| isNativePdfSelectionTilted\(request\.points\)/);
  const nativeExtractor = readSource('src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfTextExtractor.kt');
  const nativeReader = readSource('src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfReaderView.kt');
  const ocr = readSource('src/lib/pdf-page-ocr.ts');
  const selection = readSource('src/components/pdf-text-selection-layer.tsx');
  assert.match(workspace, /extractAndroidNativePdfTextRegion\(\{/);
  assert.match(workspace, /aew:native-pdf-text-extraction-result/);
  assert.match(workspace, /nativeTextSelectionRequest\?\.forceOcr/);
  assert.match(bridge, /extractWorkspaceTextRegion\?/);
  assert.match(nativeExtractor, /PDFTextStripperByArea/);
  assert.match(workspace, /renderAndroidNativePdfTextRegionForOcr\(\{/);
  assert.match(nativeReader, /renderTextRegionAsOcrImage/);
  assert.match(ocr, /recognizeNativeRenderedRegionLocally/);
  assert.match(selection, /nativeRequest && autoUseNativeSelection/);
});

test('the selected translation site opens through the URL-hidden app browser on native platforms', () => {
  const workspace = readSource('src/pages/workspace.tsx');
  const launcher = readSource('src/lib/scientific-browser-launch.ts');
  const toolbar = readSource('src/components/scientific-browser-toolbar.tsx');
  const android = readSource('src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/SciBrowserActivity.kt');

  assert.match(workspace, /openScientificBrowser\(destinationUrl, \{ focusedPanel: true \}\)/);
  assert.match(workspace, /window\.open\(destinationUrl, '_blank'\)/);
  assert.match(launcher, /invoke\('browser_open', \{\s*url: url \?\? null,\s*focusedPanel: options\.focusedPanel === true,\s*persistentSiteData: options\.persistentSiteData === true,/);
  assert.match(toolbar, /\{!focusedPanel && <form/);
  assert.match(toolbar, /\{!focusedPanel && <div className="flex items-center gap-1 overflow-x-auto">/);
  assert.match(android, /if \(!focusedPanel\) \{\s*bar\.addView\(home\)/);
});
