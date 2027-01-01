import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_WHITEBOARD_DISPLAY,
  normalizeWhiteboardDisplayOverrides,
  normalizeWhiteboardFileSettingsOverrides,
  normalizeWhiteboardPageState,
  patchWhiteboardDisplayOverrides,
  patchWhiteboardFileSettingsOverrides,
  resolveWhiteboardDisplaySettings,
  sourcePageForBoardPage,
  whiteboardDisplaySettingsKey,
  whiteboardFitForDisplayMode,
  whiteboardPageSize,
} from './whiteboard-state';
import { computeWhiteboardPageFlow, WHITEBOARD_PAGE_GAP } from './whiteboard-page-layout';
import {
  nextFullscreenPageControlsLevel, nextReaderControlsVisibility,
  normalizeFullscreenPageControlsLevel, normalizeReaderControlsVisibility,
} from './reader-controls-visibility';
import {
  DEFAULT_SCROLL_SETTINGS,
  DEFAULT_WHITEBOARD_SCROLL_SETTINGS,
  SCROLL_SETTINGS_KEY,
  WHITEBOARD_SCROLL_SETTINGS_KEY,
  normalizeScrollSettings,
  scrollGain,
  scrollSettingsForLayer,
} from './scroll-settings';

test('new whiteboards default to fit width and file overrides inherit app defaults', () => {
  assert.equal(DEFAULT_WHITEBOARD_DISPLAY.displayMode, 'fit-width');
  assert.equal(whiteboardFitForDisplayMode(DEFAULT_WHITEBOARD_DISPLAY.displayMode), 'width');
  assert.equal(whiteboardFitForDisplayMode('fit-page'), 'page');
  assert.equal(whiteboardFitForDisplayMode('full-screen'), 'page');
  assert.equal(whiteboardFitForDisplayMode('stretch'), null);
  const appDefaults = { ...DEFAULT_WHITEBOARD_DISPLAY, orientation: 'landscape' as const };
  const fileOverrides = normalizeWhiteboardDisplayOverrides({
    version: 2,
    overrides: { displayMode: 'stretch' },
  });
  assert.deepEqual(resolveWhiteboardDisplaySettings(appDefaults, fileOverrides), {
    ...appDefaults,
    displayMode: 'stretch',
  });
  assert.deepEqual(
    patchWhiteboardDisplayOverrides(fileOverrides, { displayMode: 'fit-width' }, appDefaults),
    {},
    'choosing the app default removes that file-specific override',
  );
  assert.deepEqual(
    normalizeWhiteboardDisplayOverrides({ orientation: 'landscape', displayMode: 'fit-page', scrollAxis: 'vertical' }),
    { orientation: 'landscape' },
    'legacy automatically persisted defaults inherit the new app defaults',
  );
  assert.equal(whiteboardDisplaySettingsKey('doc-a'), 'aew:whiteboard-display:doc-a');
});

test('whiteboard pages start independent and keep legacy annotated pages without auto-linking', () => {
  assert.equal(normalizeWhiteboardPageState(null).pages.length, 1);
  const migrated = normalizeWhiteboardPageState(null, 1, [3], [
    { width: 595, height: 842 },
    null,
    { width: 420, height: 595 },
  ]);
  assert.equal(migrated.pages.length, 3);
  assert.deepEqual(migrated.pages[2], { width: 420, height: 595 });
  assert.equal(sourcePageForBoardPage({}, 1, 10), null);
  assert.equal(sourcePageForBoardPage({ '1': 4 }, 1, 10), 4);
});

test('whiteboard file overrides cover backgrounds, templates, lines, and scroll preferences', () => {
  const defaults = {
    ...DEFAULT_WHITEBOARD_DISPLAY,
    background: 'light' as const,
    customColor: '#ffffff',
    lineSpacing: 32,
    lineColor: '#c4d5df',
    scroll: { preset: 'normal' as const, sensitivity: 100 },
  };
  const saved = normalizeWhiteboardFileSettingsOverrides({
    version: 2,
    overrides: {
      background: 'dark',
      template: 'grid',
      paperSize: 'a3',
      lineSpacing: 48,
      scroll: { preset: 'fast', sensitivity: 145 },
    },
  });
  assert.deepEqual(saved, {
    background: 'dark',
    template: 'grid',
    paperSize: 'a3',
    lineSpacing: 48,
    scroll: { preset: 'fast', sensitivity: 145 },
  });
  assert.deepEqual(
    patchWhiteboardFileSettingsOverrides(saved, {
      background: 'light',
      template: 'blank',
      paperSize: 'original',
      lineSpacing: 32,
      scroll: { preset: 'normal', sensitivity: 100 },
    }, defaults),
    {},
    'returning every changed setting to its app default clears the file override',
  );
});

test('whiteboard scrolling has independent local settings and does not alter PDF scroll gain', () => {
  assert.notEqual(WHITEBOARD_SCROLL_SETTINGS_KEY, SCROLL_SETTINGS_KEY);
  assert.deepEqual(normalizeScrollSettings({}, DEFAULT_WHITEBOARD_SCROLL_SETTINGS), DEFAULT_WHITEBOARD_SCROLL_SETTINGS);

  const pdf = { ...DEFAULT_SCROLL_SETTINGS, preset: 'turbo' as const, sensitivity: 170 };
  const board = { ...DEFAULT_WHITEBOARD_SCROLL_SETTINGS, preset: 'slow' as const, sensitivity: 75 };
  assert.equal(scrollSettingsForLayer('page', pdf, board), pdf);
  assert.equal(scrollSettingsForLayer('board', pdf, board), board);
  assert.notEqual(scrollGain(scrollSettingsForLayer('page', pdf, board)), scrollGain(scrollSettingsForLayer('board', pdf, board)));
});

test('whiteboard pages use a 4px gap on both axes without changing PDF or other layouts', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.equal(WHITEBOARD_PAGE_GAP, 4);
  assert.match(workspace, /const GAP = 30;\s*const PDF_CONTINUOUS_PAGE_GAP = 2;/);
  assert.match(workspace, /computeWhiteboardPageFlow\(ws\.map\(\(w, i\) => \(\{ w, h: hs\[i\] \}\)\), 'horizontal'\)/);
  assert.match(workspace, /computeWhiteboardPageFlow\(ws\.map\(\(w, i\) => \(\{ w, h: hs\[i\] \}\)\), 'vertical'\)/);
  assert.match(workspace, /gap: PDF_CONTINUOUS_PAGE_GAP/);
  assert.match(workspace, /: hs\[i\] \+ PDF_CONTINUOUS_PAGE_GAP/);
  assert.match(workspace, /size\.h \+ \(meta\?\.kind === 'pdf' \? miniWhiteboardHeightByPage\.get\(index \+ 1\) \?\? 0 : 0\)/);
  assert.match(workspace, /y \+= row\.height \+ GAP/);
});

test('whiteboard spacing stays at 4px across A4, A3, current dimensions, axes, zoom and refit', () => {
  const current = { width: 595, height: 842 };
  const pageProfiles = [
    whiteboardPageSize('portrait', current, 'a4'),
    whiteboardPageSize('landscape', current, 'a4'),
    whiteboardPageSize('portrait', current, 'a3'),
    whiteboardPageSize('landscape', current, 'a3'),
    whiteboardPageSize('portrait', current, 'original'),
    whiteboardPageSize('landscape', current, 'original'),
  ];
  const viewport = { width: 1360, height: 760 };
  const widest = Math.max(...pageProfiles.map(({ width }) => width));
  const tallest = Math.max(...pageProfiles.map(({ height }) => height));
  const zooms = [
    0.55,
    1,
    1.7,
    viewport.width / widest,
    Math.min(viewport.width / widest, viewport.height / tallest),
  ];

  for (const zoom of zooms) {
    const scaledPages = pageProfiles.map(({ width, height }) => ({
      w: Math.round(width * zoom),
      h: Math.round(height * zoom),
    }));
    for (const axis of ['vertical', 'horizontal'] as const) {
      const flow = computeWhiteboardPageFlow(scaledPages, axis);
      for (let index = 0; index < scaledPages.length - 1; index += 1) {
        const visibleGap = axis === 'vertical'
          ? flow.tops[index + 1] - flow.tops[index] - scaledPages[index].h
          : flow.lefts[index + 1] - flow.lefts[index] - scaledPages[index].w;
        assert.equal(visibleGap, 4, `${axis} flow at zoom ${zoom}, page ${index + 1}`);
      }
    }
  }
});

test('whiteboard settings are reachable in the workspace bar and apply to the board surface only', async () => {
  const [workspace, menu, visuals, editor, settings, settingsCenter, scrollSettings, exporter, css] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/whiteboard-settings-menu.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/whiteboard-settings-visuals/index.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/whiteboard-settings-editor.tsx', import.meta.url), 'utf8'),
    readFile(new URL('./settings.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8'),
    readFile(new URL('./scroll-settings.ts', import.meta.url), 'utf8'),
    readFile(new URL('./whiteboard-export.ts', import.meta.url), 'utf8'),
    readFile(new URL('../index.css', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /scrollbarGutter: layer === 'board' \? 'stable' : 'auto'/);
  assert.match(workspace, /const currentAnchor = capturePageFlowAnchor\(currentLayout, element\.scrollTop, element\.scrollLeft\)/);
  assert.match(workspace, /pendingWhiteboardAxisPersist\.current = true/);
  assert.match(workspace, /pageFlowScrollPosition\(layout, \{ anchorPage: i \+ 1, anchorOffset: offset \}\)/);
  assert.match(workspace, /pendingWhiteboardAxisPersist\.current = false;\s*persistViewNow\(true\)/);
  assert.match(workspace, /onScrollAxisChange=\{updateWhiteboardAxis\}/);
  assert.match(workspace, /whiteboardDisplaySettingsKey\(whiteboardScopeId\)/);
  assert.match(workspace, /writeJSON\(key, \{ version: 2, overrides: whiteboardSettingsState\.value \}\)/);
  assert.match(workspace, /writeJSON\(viewStorageKey, saved\)/);
  assert.match(workspace, /Number\.isFinite\(initialLayerView\.anchorPage\)/);
  const axisChangeHandler = workspace.match(
    /const updateWhiteboardAxis = useCallback\(\(scrollAxis: 'vertical' \| 'horizontal'\) => \{[\s\S]*?\}, \[[^\]]+\]\);/,
  )?.[0];
  assert.ok(axisChangeHandler);
  assert.match(axisChangeHandler, /updateWhiteboardDisplay\(\{ scrollAxis \}\)/);
  assert.doesNotMatch(axisChangeHandler, /setZoom|setFit|setPage|setAnnotation|commit\(/);
  assert.match(workspace, /layer === 'board' && \(/);
  assert.match(workspace, /onOrientationChange=\{changeWhiteboardOrientation\}/);
  assert.match(workspace, /onDisplayModeChange=\{changeWhiteboardDisplayMode\}/);
  assert.match(workspace, /const \[domFullscreen, setIsFullscreen\] = useState\(\(\) => !!document\.fullscreenElement\)/);
  assert.match(workspace, /isFullscreen=\{isFullscreen\}/);
  assert.match(workspace, /const isFs = isFullscreen;/);
  assert.doesNotMatch(workspace, /const \[isFs, setIsFs\]/);
  assert.match(workspace, /nextLayer === 'board'\s*\? whiteboardPages\.length/);
  assert.match(workspace, /if \(nextLayer === 'board' && whiteboardDisplay\.displayMode === 'full-screen' && !isFs\) toggleFullscreen\(\)/);
  assert.doesNotMatch(workspace, /if \(nextLayer === 'board' && !isFs\) toggleFullscreen\(\)/);
  assert.match(workspace, /if \(displayMode === 'full-screen'\) \{\s*if \(!isFs\) toggleFullscreen\(\);\s*else applyFitMode\('page'\)/);
   assert.match(workspace, /resolveWhiteboardDisplaySettings\(whiteboardFileDefaults as WhiteboardDisplaySettings, whiteboardDisplayOverrides\)/);
  assert.match(workspace, /onResetFileSettings=\{resetWhiteboardSettingsForDocument\}/);
  assert.match(workspace, /if \(layer === 'board' && isFs\) toggleFullscreen\(\)/);
   assert.match(workspace, /whiteboardFitForDisplayMode\(whiteboardDisplay\.displayMode\)/);
   assert.match(workspace, /initialLayer === 'board'\s*\?\s*whiteboardFitForDisplayMode\(whiteboardDisplay\.displayMode\)/);
  assert.match(workspace, /if \(displayMode === 'fit-width'\) applyFitMode\('width'\);\s*else if \(displayMode === 'fit-page'\) applyFitMode\('page'\)/);
  assert.match(workspace, /whiteboardPageStateKey\(whiteboardScopeId\)/);
  assert.match(workspace, /pageCount = layer === 'board' \? whiteboardPages\.length/);
  assert.match(workspace, /<WhiteboardPageManager/);
  assert.match(workspace, /onSourcePageChange=\{\(sourcePage\) => updateBoardSourceReference\(page, sourcePage\)\}/);
  const manager = await readFile(new URL('../components/whiteboard-page-manager.tsx', import.meta.url), 'utf8');
  assert.match(manager, /button-add-whiteboard-pages/);
  assert.match(manager, /whiteboardTemplateLibraryKey/);
  assert.match(manager, /whiteboardPhotoLibraryKey/);
  assert.match(manager, /button-import-current-pdf-page/);
  assert.match(manager, /button-import-entire-pdf/);
  assert.match(manager, /whiteboard-photo-opacity/);
  assert.match(manager, /whiteboard-selected-photo-opacity/);
  assert.match(manager, /whiteboard-selected-photo-placement/);
  assert.match(workspace, /rasterizePdfPage\(pdf, sourcePage\)/);
  assert.match(workspace, /pageInfo\.width/);
  assert.match(workspace, /await getAnnotations\(annotationKeyFor\('board', boardPage\)\)/);
  assert.match(exporter, /resolveLocalImageAssets\(objects, 'إحدى صور السبورة غير موجودة في التخزين المحلي'\)/);
  assert.match(exporter, /objects: AnnObj\[\]/);
  assert.match(workspace, /<WhiteboardExportDialog/);
  assert.match(workspace, /layerViews: nextViews/);
  assert.match(workspace, /if \(!meta \|\| layer !== 'page' \|\| \(viewStateScope && !shortcutOwner\)\) return/);
   assert.match(menu, /<OrientationOptionCard/);
  assert.match(menu, /data-testid=\{`whiteboard-display-\$\{choice\.value\}`\}/);
  assert.match(menu, /data-testid="button-whiteboard-app-settings"/);
  assert.match(menu, /data-testid="whiteboard-source-page"/);
  assert.match(menu, /data-testid="button-whiteboard-export"/);
  assert.match(workspace, /useInputMode\(\s*\(factor, point\) => pinchZoomRef\.current\(factor, point\),\s*activeScrollSettings/);
  assert.match(menu, /data-testid="whiteboard-custom-color"/);
   assert.match(menu, /<TemplateOptionCard/);
  assert.match(menu, /data-testid="whiteboard-line-spacing"/);
  assert.match(menu, /data-testid="whiteboard-line-color"/);
   assert.match(menu, /data-testid={`whiteboard-scroll-\$\{preset\.value\}`}/);
  for (const section of ['background', 'paper-size', 'orientation', 'display-mode', 'scroll-axis', 'template', 'scroll-speed']) {
     assert.match(menu, new RegExp(`id="${section}"`));
   }
   assert.match(menu, /<details data-testid=/);
   assert.match(menu, /min-h-11 cursor-pointer list-none/);
  assert.match(settings, /boardRuled: false/);
  assert.match(settings, /boardLineSpacing: 32/);
  assert.match(settings, /whiteboardDisplay: \{ \.\.\.DEFAULT_WHITEBOARD_DISPLAY \}/);
  assert.match(settings, /persistedWhiteboard\.template == null && persisted\.boardRuled === true/);
  assert.match(scrollSettings, /WHITEBOARD_SCROLL_SETTINGS_KEY/);
  assert.match(css, /\.whiteboard-surface\.is-ruled/);
  assert.match(css, /\.whiteboard-surface\[data-board-template="grid"\]/);
  assert.match(workspace, /data-board-template=\{p\.boardTemplate\}/);
   assert.match(workspace, /whiteboardDisplay\.paperSize, whiteboardDisplay\.customDimensions/);
  assert.match(workspace, /template: whiteboardDisplay\.template/);
   assert.match(menu, /<PaperOptionCard/);
   assert.match(visuals, /whiteboard-paper-size-\$\{value\}/);
   assert.match(visuals, /whiteboard-orientation-\$\{value\}/);
   assert.match(visuals, /whiteboard-template-\$\{value\}/);
   assert.match(menu, /button-apply-whiteboard-file-settings/);
   assert.match(workspace, /onPaperSizeChange=\{\(paperSize\) => updateWhiteboardDisplay\(\{ paperSize \}\)\}/);
  assert.match(workspace, /onTemplateChange=\{\(template\) => updateWhiteboardDisplay\(\{ template \}\)\}/);
   assert.match(settingsCenter, /<WhiteboardSettingsEditor/);
   assert.match(editor, /whiteboard-paper-size-default/);
   assert.match(editor, /whiteboard-template-default/);
   assert.match(exporter, /whiteboardTemplateDividers/);
  assert.match(exporter, /pageAppearance\.template === 'ruled' \|\| pageAppearance\.template === 'grid'/);
  assert.match(exporter, /pageAppearance\.paperSize/);
  const backgroundIndex = workspace.indexOf('data-board-template={p.boardTemplate}');
  const annotationIndex = workspace.indexOf('{renderAnnotationLayer(p.annK, p.objects');
  assert.ok(backgroundIndex >= 0 && annotationIndex > backgroundIndex, 'template surface is rendered before annotations');
});

test('Android native whiteboards can fill selected pages with a local photo behind ink', async () => {
  const [workspace, manager] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/whiteboard-page-manager.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /showPageBackgroundPhotoAction=\{isAndroidTauriRuntime\(\)\}/);
  assert.match(manager, /showPageBackgroundPhotoAction && \([\s\S]*?button-apply-whiteboard-photo-background/);
  assert.match(manager, /pageBackground: true/);
  assert.match(workspace, /options\.pageBackground[\s\S]*?x: 0, y: 0, width: sourceSize\.width, height: sourceSize\.height[\s\S]*?placement: 'behind'[\s\S]*?crop: coverImageCrop/);
});

test('fullscreen page controls stay edge-attached and expand as compact drawers', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const appCss = await readFile(new URL('../index.css', import.meta.url), 'utf8');
  assert.match(workspace, /const BOTTOM_STATUS_KEY = 'aew:bottom-status-collapsed'/);
  assert.match(workspace, /data-testid="fullscreen-reader-controls"/);
  assert.match(workspace, /data-testid="fullscreen-page-controls" data-collapsed=\{readerControls\.collapsed \? 'true' : 'false'\}/);
  assert.match(workspace, /data-testid="fullscreen-mode-status"/);
  assert.match(workspace, /testId="button-reader-controls-toggle"/);
  assert.match(workspace, /absolute left-0 top-0 z-20 grid h-11 w-11 min-h-11 min-w-11 touch-none/);
  assert.match(workspace, /safe-area-inset-bottom/);
  assert.match(workspace, /safe-area-inset-left/);
  assert.match(workspace, /absolute bottom-3 left-0/);
  assert.match(workspace, /data-testid="fullscreen-page-counter" dir="ltr"\s+data-collapse-level=\{fullscreenPageControlsLevel\}\s+data-counter-attached=\{persistentPdfPageCounter \? 'true' : undefined\}\s+data-counter-side-drawer=\{persistentPdfPageCounter \? 'true' : undefined\}/);
  assert.match(workspace, /fullscreen-page-counter-surface pointer-events-auto absolute bottom-3 right-0 z-\[45\] flex items-center/);
  assert.match(workspace, /fullscreenPageControlsLevel === 0\s*\? showFullscreenPageCounter \? fullscreenCounterEditing \? '196px' : compactPageCounterWidth : '44px'\s*: fullscreenPageControlsLevel === 1 \? 'min\(82vw, 350px\)' : 'min\(82vw, 420px\)'/);
  assert.match(workspace, /fullscreenPageControlsLevel === 0 \? 'max-w-\[calc\(100vw-1\.5rem\)\]' : 'max-w-\[min\(82vw,420px\)\]'/);
  assert.match(workspace, /data-testid="button-fullscreen-zoom-in"/);
  assert.match(workspace, /data-testid="button-fullscreen-zoom-out"/);
  assert.match(workspace, /data-testid="button-page-rotate-left"/);
  assert.match(workspace, /data-testid="button-page-rotate-right"/);
  assert.match(workspace, /data-testid="button-page-custom-rotation"/);
  assert.match(workspace, /data-testid="button-page-rotation-reset"/);
  assert.match(workspace, /data-testid="button-fullscreen-fit-page"/);
  assert.match(workspace, /grid h-14 w-14 shrink-0 touch-manipulation/);
  assert.match(workspace, /<ZoomIn className="size-\[22px\] fullscreen-page-counter-icon" \/>/);
  assert.match(workspace, /<ZoomOut className="size-\[22px\] fullscreen-page-counter-icon" \/>/);
  assert.match(workspace, /<ArrowLeftRight className="size-\[22px\] fullscreen-page-counter-icon" \/>/);
  assert.match(workspace, /data-testid="button-fullscreen-page-controls-toggle"/);
  assert.match(workspace, /data-testid="fullscreen-page-control-tools"/);
  assert.match(workspace, /data-testid="fullscreen-page-control-tools"[\s\S]*?data-testid="button-fullscreen-page-controls-toggle"/);
  assert.match(workspace, /fullscreenPageControlsShowNumber && \(/);
  assert.match(workspace, /const showFullscreenPageCounter = readerDrawerSettings\.showPageNumber &&/);
  assert.match(workspace, /showFullscreenPageZoomControls && mainToolbarItems\.includes\('zoom-controls'\)/);
   assert.match(workspace, /\{shortcutOwner && \(layer === 'board' \|\| meta\?\.kind === 'pdf' \|\| meta\?\.kind === 'pptx'\) && \(\s*<div data-testid="fullscreen-page-counter"/);
  assert.match(workspace, /const compactPageControls = pageScrubberEnabled \|\| !isFs/);
  assert.match(workspace, /: zoomBy\(1\.15\)/);
  assert.match(workspace, /: zoomBy\(1 \/ 1\.15\)/);
  assert.match(workspace, /: applyFitMode\('width'\)/);
  assert.match(workspace, /fullscreen-bottom-edge-tab fullscreen-bottom-edge-tab-left/);
  assert.match(workspace, /fullscreen-bottom-edge-tab fullscreen-bottom-edge-tab-right/);
  assert.match(workspace, /fullscreen-counter-attached-chevron/);
  assert.match(workspace, /const compactPageCounterWidth = `\$\{72 \+ \(String\(page\)\.length \+ String\(pageCount\)\.length\) \* 8\}px`/);
  assert.match(workspace, /persistentPdfPageCounter \? <ChevronLeft className="size-3\.5" \/>/);
  assert.match(workspace, /fullscreen-counter-attached-leading fullscreen-counter-compact/);
  assert.match(workspace, /bottom: 'max\(0\.5rem, calc\(env\(safe-area-inset-bottom\) \+ 0\.5rem\)\)'/);
  assert.match(workspace, /absolute left-0 top-0 z-20 grid h-11 w-11 min-h-11 min-w-11 touch-none/);
  assert.match(workspace, /onPointerDown=\{\(event\) => startBottomDrawerPull\(event, 'left', readerControls\.collapseLevel\)\}/);
  assert.match(workspace, /onPointerDown=\{\(event\) => startBottomDrawerPull\(event, 'right', fullscreenPageControlsLevel, !hasPageRotationControls\)\}/);
  assert.match(workspace, /readerDrawerLevelFromPull\(horizontalDelta, gesture\.singleStage\)/);
  assert.match(workspace, /max-w-\[min\(82vw,420px\)\]/);
  assert.match(workspace, /fullscreenPageControlsLevel >= 1/);
  assert.match(workspace, /data-testid="fullscreen-reader-controls-scroll"[\s\S]*?'absolute inset-y-0 left-14 flex min-w-0 flex-nowrap items-center gap-0\.5 \[scrollbar-width:none\]'[\s\S]*?readerControls\.collapseLevel === 0[\s\S]*?'hidden'[\s\S]*?'right-0 overflow-x-auto'/);
  assert.match(workspace, /testId="button-reader-controls-toggle"[\s\S]*?className="group absolute left-0 top-0 z-20 grid h-11 w-11/);
  assert.match(workspace, /onPointerDown=\{beginReaderControlsScroll\}[\s\S]*?onPointerMove=\{moveReaderControlsScroll\}[\s\S]*?onClickCapture=\{suppressReaderControlsDragClick\}/);
  assert.match(workspace, /gesture\.dragging = true;[\s\S]*?setPointerCapture\(event\.pointerId\)[\s\S]*?scrollLeft = gesture\.startScrollLeft - deltaX/);
  assert.match(workspace, /event\.target\.closest\('\[data-testid="fullscreen-reader-controls"\], \[data-testid="fullscreen-page-counter"\]'\)\) return;/);
  assert.doesNotMatch(workspace, /fullscreen-reader-controls-scroll-hint/);
  assert.match(workspace, /width: readerControls\.collapseLevel === 0\s*\? '44px'\s*: readerControls\.collapseLevel === 1 \? '184px' : 'min\(82vw, 420px\)'/);
  assert.match(workspace, /h-14 w-14 shrink-0 touch-manipulation/);
  assert.match(workspace, /fullscreenPageControlsLevel >= 1/);
  assert.match(workspace, /fullscreen-page-counter-number flex h-14 items-center gap-1\.5 rounded-xl px-2 text-sm font-mono-num/);
  assert.match(workspace, /className="h-10 w-12 rounded-md border border-input bg-background text-center/);
  assert.match(workspace, /className=\{cn\(\s*'aew-motion-page-counter fullscreen-page-counter-number flex h-14 items-center gap-1\.5 rounded-xl px-2 text-sm font-mono-num transition-colors hover:bg-secondary'/);
  assert.match(workspace, /persistentPdfPageCounter && 'w-max shrink-0 whitespace-nowrap'/);
  assert.match(workspace, /style=\{persistentPdfPageCounter \? \{ width: 'max-content' \} : undefined\}/);
  assert.match(workspace, /data-counter-attached-layout=\{persistentPdfPageCounter \? 'counter-then-arrow' : undefined\}/);
  assert.match(workspace, /persistentPdfPageCounter \? <ChevronLeft className="size-3\.5" \/> : <ChevronRight className="size-4" \/>/);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\]\s*\{\s*flex-direction:\s*row-reverse;/);
  assert.match(workspace, /persistentPdfPageCounter\s*\?\s*'fullscreen-counter-attached-chevron size-8'\s*:\s*fullscreenPageControlsLevel === 0/);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\]\s*\{[^}]*border-radius:\s*9999px 0 0 9999px;/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\] \.fullscreen-counter-attached-chevron\s*\{[^}]*border:\s*0 !important;[^}]*border-radius:\s*0 !important;[^}]*background:\s*transparent !important/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\]\[data-collapse-level="0"\] > \[data-testid="fullscreen-page-control-tools"\]\s*\{[^}]*gap:\s*0;/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\]\[data-collapse-level="0"\] \.fullscreen-counter-attached-leading\s*\{[^}]*padding-inline:\s*\.25rem;/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\]\[data-collapse-level="0"\] \.fullscreen-counter-compact\s*\{[^}]*gap:\s*4px;[^}]*padding-inline:\s*2px !important;/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\]::before\s*\{[^}]*inset:\s*0;[^}]*border-right:\s*0;[^}]*border-radius:\s*9999px 0 0 9999px;/s);
  assert.match(workspace, /const persistentPdfPageCounter = meta\?\.kind === 'pdf' && layer === 'page';/);
  assert.match(workspace, /fullscreen-page-counter-separator whitespace-nowrap text-xs font-mono-num/);
  assert.match(workspace, /<span>\{page\}<\/span>[\s\S]*?fullscreen-page-counter-separator[\s\S]*?fullscreen-page-counter-total/);
  assert.doesNotMatch(workspace, /\(\{page\} \/ \{pageCount\}\)/);
  assert.match(workspace, /bg-background text-center text-xs font-mono-num text-foreground outline-none/);
  assert.doesNotMatch(workspace, /fullscreen-page-counter" dir="ltr"\s+className="[^"]*(?:bg-\[hsl\(221_46%_7%\/0\.78\)\]|backdrop-blur-md|shadow-lg)/);
  assert.match(appCss, /\.fullscreen-page-counter-surface::before\s*\{[^}]*inset:\s*5px 2px;[^}]*background(?:-color)?:\s*hsl\(221 46% 7% \/ var\(--aew-reader-bar-open-opacity\)\)/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-collapse-level="0"\]::before\s*\{\s*display:\s*none;/);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-collapse-level="1"\],[\s\S]*?border-radius:\s*9999px 0 0 9999px;/);
  assert.match(appCss, /\.fullscreen-page-counter-surface \[data-testid="button-fullscreen-page-controls-toggle"\]\s*\{[^}]*background:\s*transparent !important/);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\] \.fullscreen-counter-attached-leading\s*\{[^}]*border:\s*0 !important;[^}]*background:\s*transparent !important/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\] \[data-testid="button-fullscreen-page-controls-toggle"\]\s*\{[^}]*border:\s*0 !important;[^}]*background:\s*transparent !important/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface\[data-counter-attached-layout="counter-then-arrow"\] \[data-testid="button-fullscreen-page-controls-toggle"\]:is\(:hover, :active\)\s*\{[^}]*background:\s*transparent !important;[^}]*color:\s*inherit !important;/s);
  assert.match(appCss, /\.fullscreen-reader-controls-surface \.fullscreen-bottom-edge-tab-left\s*\{[^}]*left:\s*0;[^}]*border-left:\s*0;[^}]*border-radius:\s*0 9999px 9999px 0;/s);
  assert.match(appCss, /\.fullscreen-page-counter-surface \.fullscreen-bottom-edge-tab-right\s*\{[^}]*right:\s*0;[^}]*border-right:\s*0;[^}]*border-radius:\s*9999px 0 0 9999px;/s);
  assert.match(appCss, /:root\[data-aew-theme="light"\] \.fullscreen-page-counter-surface::before\s*\{[^}]*background:\s*hsl\(var\(--sidebar\) \/ var\(--aew-reader-bar-open-opacity-light\)\)/s);
  assert.doesNotMatch(appCss, /\.fullscreen-page-counter-surface\s*\{[^}]*position:\s*relative/s);
  const scrubber = await readFile(new URL('../components/pdf-page-scrubber.tsx', import.meta.url), 'utf8');
  assert.match(scrubber, /expanded \? 'h-10 w-\[4\.75rem\] [^']+' : 'h-11 w-8/);
  assert.match(scrubber, /expanded \? 'h-10 w-\[4\.75rem\] [^']+' : 'h-8 w-11/);
  assert.match(scrubber, /inset-y-0 right-0 w-3/);
  assert.match(scrubber, /inset-x-0 bottom-0 h-3/);
  assert.match(scrubber, /computePdfPageScrubberInsets/);
  assert.match(scrubber, /button-fullscreen-toggle-pinned/);
  assert.match(appCss, /\.fullscreen-page-counter-icon\s*\{[^}]*color:\s*currentColor;[^}]*filter:\s*none/s);
  assert.match(appCss, /\.fullscreen-page-counter-number\s*\{[^}]*color:\s*inherit;[^}]*font-size:\s*14px;[^}]*font-weight:\s*800;[^}]*font-variant-numeric:\s*tabular-nums;[^}]*text-shadow:\s*none/s);
   // Compact edge drawers: 44px targets and 17px glyphs.
  assert.match(appCss, /\.fullscreen-page-counter-surface button\.h-14\s*\{\s*width:\s*44px;\s*height:\s*44px;\s*\}/);
   assert.match(appCss, /\.fullscreen-page-counter-surface button\[data-testid="button-fullscreen-page-controls-toggle"\]\s*\{\s*width:\s*44px;\s*height:\s*44px;\s*\}/);
   assert.match(appCss, /\.fullscreen-page-counter-surface button\.fullscreen-page-counter-number,[\s\S]*?height:\s*44px;/);
  assert.match(appCss, /\.fullscreen-page-counter-surface \.fullscreen-page-counter-icon\s*\{\s*width:\s*17px;\s*height:\s*17px;\s*\}/);
  assert.match(await readFile(new URL('../index.css', import.meta.url), 'utf8'), /\.fullscreen-page-counter-total\s*\{[^}]*font-size:\s*13px;[^}]*font-variant-numeric:\s*tabular-nums/s);
  assert.match(workspace, /input-fullscreen-page-counter/);
  assert.match(workspace, /page-number-indicator-surface[^]*bg-card\/95[^]*text-card-foreground/);
  assert.match(workspace, /button-fullscreen-page-counter-submit/);
  assert.match(workspace, /const requestedPage = Number\.parseInt\(fullscreenCounterValue, 10\)/);
  assert.match(workspace, /PdfPageScrubber[\s\S]*?readerRef=\{containerRef\}[\s\S]*?isFullscreen=\{isFs\}/);
  assert.match(workspace, /testId="button-toggle-whiteboard"/);
  assert.match(workspace, /testId="button-open-calculator"/);
   assert.match(workspace, /pageSettingsTestId="button-open-page-settings-fullscreen"/);
  assert.doesNotMatch(workspace, /fullscreen-collapsed-page/);
  assert.match(workspace, /readerControls\.collapseLevel === 2 && \(\s*<>/);
    assert.match(workspace, /!isFs && !persistentPdfPageCounter && !pdfPageScrubberEnabled && pageSettings\.pageNumberPosition !== 'hidden' && layout/);
  assert.doesNotMatch(workspace, /bottomStatusCollapsed/);
});

test('shared bottom dock keeps its collapse layout and removes only its duplicated quick actions', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const quickControls = await readFile(new URL('../components/quick-control-center.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /\{shortcutOwner && \(\s*<div data-testid="fullscreen-reader-controls"/);
  assert.match(workspace, /\{layout && !isFs && !shortcutOwner && \(/);
  assert.match(workspace, /testId="button-reader-controls-toggle"/);
  assert.match(workspace, /testId="button-toggle-whiteboard"/);
  assert.match(workspace, /testId="button-open-calculator"/);
  assert.match(workspace, /data-testid="button-fullscreen-zoom-lock"/);
  assert.doesNotMatch(workspace, /testId="button-reader-controls-zoom-lock"/);
  assert.match(workspace, /showInputMode=\{false\}\s+showCalculator=\{false\}/);
  assert.match(workspace, /if \(item === 'fullscreen'\) return ordered\(<IconBtn testId="button-header-fullscreen"/);
  const dockStart = workspace.lastIndexOf('<div data-testid="fullscreen-reader-controls"');
  const dockEnd = workspace.indexOf('</WorkspaceToolbarPortal>', dockStart);
  const dock = workspace.slice(dockStart, dockEnd);
  assert.doesNotMatch(dock, /testId="button-zoom-lock"/);
  assert.match(workspace, /case 'whiteboard':[\s\S]*?testId="button-toggle-whiteboard"[\s\S]*?case 'calculator':[\s\S]*?testId="button-open-calculator"/);
  assert.match(dock, /data-testid="fullscreen-reader-controls-scroll"[\s\S]*?visibleReaderDrawerItems\(readerDrawerSettings, 'leftQuick'\)/);
  assert.doesNotMatch(dock, /testId="button-header-fullscreen"/);
  assert.match(workspace, /data-testid="button-quick-presentation-mode"/);
  assert.match(workspace, /if \(item === 'fullscreen'\) return ordered\(<IconBtn testId="button-header-fullscreen"/);
  assert.match(dock, /section="leftFull" item="workspace-tools"[\s\S]*?<WorkspaceSettingsMenu/);
  assert.match(quickControls, /showInputMode && \(/);
  assert.match(quickControls, /showCalculator && \(/);
  assert.match(quickControls, /showInputMode = true/);
  assert.match(quickControls, /showCalculator = true/);
});

test('fullscreen bottom dock cycles arrow, quick actions, and full controls with a translucent background', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const dockStart = workspace.lastIndexOf('<div data-testid="fullscreen-reader-controls"');
  const dockEnd = workspace.indexOf('</WorkspaceToolbarPortal>', dockStart);
  const dock = workspace.slice(dockStart, dockEnd);

  assert.match(workspace, /type ReaderControlsState = \{ collapsed: boolean; position: 'top-right' \| 'bottom-right'; direction: 'left' \| 'down' \} & ReaderControlsVisibility/);
  assert.match(dock, /data-collapse-level=\{readerControls\.collapseLevel\}/);
  assert.match(dock, /const next = nextReaderControlsVisibility\(state\)/);
  assert.match(workspace, /normalizeReaderControlsVisibility\(saved, legacyCollapsed\)/);
  assert.match(dock, /readerControls\.collapseLevel >= 1 && visibleReaderDrawerItems\(readerDrawerSettings, 'leftQuick'\)/);
  assert.match(workspace, /section="leftFull" item="board-add-page"/);
  assert.match(workspace, /section="leftFull" item="document-tools"/);
  assert.match(dock, /\{readerControls\.collapseLevel === 2 && \(/);
  assert.match(workspace, /data-testid="button-add-whiteboard-page-gesture"[\s\S]*?onPointerDown=\{startBoardAddGesture\}[\s\S]*?onWheel=\{addPageFromBoardWheel\}/);
  assert.match(workspace, /gesture\.startY - event\.clientY >= 48/);
  assert.match(workspace, /event\.deltaY >= 0 \|\| !canAddNextWhiteboardPage/);
  assert.match(workspace, /pages\.splice\(Math\.min\(activePage, pages\.length\), 0, insertedPage\)/);
  assert.match(workspace, /insertSharedBoardPageReferencesAfter\(/);
  assert.match(workspace, /const sharedWhiteboardDocuments = layout\.secondaryId[\s\S]*?new Set\(\[layout\.primaryId, layout\.secondaryId\]\)/);
  assert.match(workspace, /sharedWhiteboardDocuments=\{!isFloatingWindow && \(layout\.mode === 'split' \|\| layout\.mode === 'compare'\) \? sharedWhiteboardDocuments : \[\]\}/);
  const addPageStart = workspace.indexOf('const addNextWhiteboardPage');
  const addPageEnd = workspace.indexOf('const boardAddPointer', addPageStart);
  const addPageHandler = workspace.slice(addPageStart, addPageEnd);
  assert.match(addPageHandler, /insertSharedBoardPageReferencesAfter\(/);
  assert.match(addPageHandler, /for \(const \[sharedDocId, references\] of Object\.entries\(shiftedReferences\)\)/);
  assert.match(addPageHandler, /writeJSON\(boardPageReferencesKey\(scopeId\), references\)/);
  assert.match(addPageHandler, /annotationKeyFor\('board', boardPage\)/);
  assert.doesNotMatch(addPageHandler, /annotationKeyFor\('page'/, 'Inserting a whiteboard page must not shift PDF annotations');
  assert.doesNotMatch(addPageHandler, /updateDoc\(docId,\s*\{\s*pageCount:/, 'Adding a whiteboard page must not change PDF page counts');
  assert.match(workspace, /updates\.set\(annotationKeyFor\('board', boardPage\), \[\]\)/);
  assert.match(dock, /fullscreen-reader-controls-surface/);
  assert.doesNotMatch(dock, /className="theme-chrome fullscreen-reader-controls-surface/);
  assert.match(dock, /readerControls\.collapseLevel === 0[\s\S]*fullscreen-bottom-edge-tab-left[\s\S]*fullscreen-counter-attached-chevron size-8/);
  const dockCss = await readFile(new URL('../index.css', import.meta.url), 'utf8');
    assert.match(dockCss, /\.fullscreen-reader-controls-surface \[data-testid="button-reader-controls-toggle"\]\s*\{[^}]*position:\s*absolute;[^}]*left:\s*0;/s);
    assert.match(dockCss, /\.fullscreen-reader-controls-surface::before\s*\{[^}]*inset:\s*0;[^}]*border-radius:\s*0 9999px 9999px 0;[^}]*background-color:\s*hsl\(221 46% 7% \/ var\(--aew-reader-bar-open-opacity\)\)/s);
    assert.match(dockCss, /\.fullscreen-reader-controls-surface > div > :not\(\[data-testid="button-reader-controls-toggle"\]\)\s*\{[^}]*flex:\s*0 0 auto;/s);
    assert.match(dock, /transition-\[width\] duration-240 ease-out/);
    assert.doesNotMatch(dockCss, /fullscreen-edge-drawer-(?:first|second)-(?:left|right)/,
      'drawer stages should extend from their current width instead of restarting fixed reveal animations');
    assert.match(dock, /readerControls\.collapseLevel === 0\s*\? '44px'\s*: readerControls\.collapseLevel === 1 \? '184px'/);
   const fullscreenBarRule = dockCss.match(/\.fullscreen-reader-controls-surface::before\s*\{([^}]*)\}/)?.[1] ?? '';
   assert.doesNotMatch(fullscreenBarRule, /\bborder\s*:/, 'The expanded left bar keeps its theme background without an outline frame');
   assert.match(dockCss, /\.fullscreen-reader-controls-surface\[data-collapse-level="0"\]::before\s*\{\s*display:\s*none !important;/);
   assert.match(dockCss, /\.fullscreen-reader-controls-surface \[data-testid="button-reader-controls-toggle"\]\s*\{[^}]*background:\s*transparent !important/);
    assert.match(dockCss, /\.fullscreen-reader-controls-surface \.fullscreen-counter-attached-chevron\s*\{[^}]*border:\s*0 !important;[^}]*border-radius:\s*0 !important;[^}]*background:\s*transparent !important;[^}]*box-shadow:\s*none !important/s);
    assert.match(dockCss, /\.fullscreen-reader-controls-surface \[data-testid="button-reader-controls-toggle"\]:hover \.fullscreen-counter-attached-chevron\s*\{[^}]*background:\s*transparent !important/);
    assert.match(dockCss, /\.fullscreen-collapse-handle\s*\{[^}]*background:\s*hsl\(var\(--sidebar\) \/ \.34\)/s);
    assert.match(dockCss, /\.fullscreen-reader-controls-surface \[data-testid="button-reader-controls-toggle"\]:hover \.fullscreen-collapse-handle/);
   assert.match(dockCss, /\.fullscreen-reader-controls-surface > div > button:not\(\[data-testid="button-reader-controls-toggle"\]\)\s*\{[^}]*background:\s*transparent !important/);
  assert.doesNotMatch(dockCss, /\.fullscreen-reader-controls-surface\s*\{[^}]*backdrop-filter:/s);
   const lightDockRule = dockCss.match(/:root\[data-aew-theme="light"\]\s+\.fullscreen-reader-controls-surface::before\s*\{([^}]*)\}/)?.[1] ?? '';
    assert.match(lightDockRule, /background-color:\s*hsl\(var\(--sidebar\) \/ var\(--aew-reader-bar-open-opacity-light\)\)/);
  assert.doesNotMatch(lightDockRule, /\bopacity\s*:/);
   assert.match(dock, /data-testid="fullscreen-reader-controls-scroll"[\s\S]*?data-testid="fullscreen-mode-status"/);
   const dockToolButtons = dock.slice(0, dock.indexOf('data-testid="fullscreen-mode-status"'));
   assert.doesNotMatch(dockToolButtons, /opacity-\d/);

  let visibility = normalizeReaderControlsVisibility({}, true);
  assert.deepEqual(visibility, { collapseLevel: 1, collapseDirection: 'expand' });
  visibility = nextReaderControlsVisibility(visibility);
  assert.deepEqual(visibility, { collapseLevel: 2, collapseDirection: 'collapse' });
  visibility = nextReaderControlsVisibility(visibility);
  assert.deepEqual(visibility, { collapseLevel: 0, collapseDirection: 'expand' });
  visibility = nextReaderControlsVisibility(visibility);
  assert.deepEqual(visibility, { collapseLevel: 1, collapseDirection: 'expand' });
  assert.deepEqual(normalizeReaderControlsVisibility({ collapseLevel: 1, collapseDirection: 'collapse' }, false), {
    collapseLevel: 1, collapseDirection: 'expand',
  });
});

test('PDF right controls cycle zoom, rotation, and collapse while other surfaces keep zoom/collapse', () => {
  assert.equal(normalizeFullscreenPageControlsLevel(0), 0);
  assert.equal(normalizeFullscreenPageControlsLevel(1), 1);
  assert.equal(normalizeFullscreenPageControlsLevel(2), 2);
  assert.equal(normalizeFullscreenPageControlsLevel('invalid'), 0);

  let level = 0;
  level = nextFullscreenPageControlsLevel(level);
  assert.equal(level, 1, 'first tap reveals the zoom tools');
  level = nextFullscreenPageControlsLevel(level);
  assert.equal(level, 2, 'second tap grows the drawer and adds rotation tools');
  level = nextFullscreenPageControlsLevel(level);
  assert.equal(level, 0, 'third tap collapses the right-side controls completely');

  let nonPdfLevel: 0 | 1 | 2 = 0;
  nonPdfLevel = nextFullscreenPageControlsLevel(nonPdfLevel, true);
  assert.equal(nonPdfLevel, 2, 'surfaces without page rotation show zoom tools on the first tap');
  nonPdfLevel = nextFullscreenPageControlsLevel(nonPdfLevel, true);
  assert.equal(nonPdfLevel, 0, 'the next tap hides those zoom tools');
  assert.equal(nextFullscreenPageControlsLevel(1, true), 0, 'legacy page-only state also returns to collapsed');
});

test('whiteboard defaults use compact previews and a readable save action', async () => {
  const [editor, visuals] = await Promise.all([
    readFile(new URL('../components/whiteboard-settings-editor.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/whiteboard-settings-visuals/index.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(editor, /grid w-full grid-cols-2 gap-1\.5/);
  assert.match(editor, /sm:grid-cols-4 lg:grid-cols-6/);
  assert.match(editor, /Accordion type="single" collapsible/);
  assert.match(editor, /data-testid="whiteboard-background-lines-summary"/);
  assert.match(editor, /backgroundLabel=\{backgroundLabel\}/);
  assert.match(editor, /className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1\.5/);
  assert.match(editor, /الإعدادات الافتراضية للسبورات الجديدة فقط/);
  assert.match(editor, /aria-label=\{t\('حفظ إعدادات السبورة كافتراضي للسبورات الجديدة'/);
  assert.match(editor, /<Save className="size-4 shrink-0" strokeWidth=\{2\.75\} \/>/);
  assert.match(editor, /disabled:border-border disabled:bg-secondary disabled:text-secondary-foreground disabled:opacity-100/);
  assert.match(editor, /savedSignature === initialSignature/);
  assert.doesNotMatch(editor, /setSaved\(false\)/);
  assert.match(visuals, /min-h-\[64px\]/);
  assert.match(visuals, /h-\[38px\]/);
  assert.match(visuals, /h-\[36px\] w-\[28px\]/);
  assert.match(visuals, /h-\[32px\] w-\[24px\]/);
});
