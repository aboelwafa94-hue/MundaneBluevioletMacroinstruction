import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { miniWhiteboardBackgroundStyle, miniWhiteboardImageBounds } from './mini-whiteboard-render.ts';
import { DEFAULT_READER_DRAWER_SETTINGS, visibleReaderDrawerItems } from './reader-drawer-settings.ts';

test('Mini Whiteboard activation stays first while settings move to the second opening', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const inputMode = await readFile(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');
  const quickItems = visibleReaderDrawerItems(DEFAULT_READER_DRAWER_SETTINGS, 'leftQuick');
  const whiteboard = quickItems.indexOf('whiteboard');
  const mini = quickItems.indexOf('mini-whiteboard');
  const firstOpening = workspace.indexOf('{readerControls.collapseLevel >= 1 && visibleReaderDrawerItems(readerDrawerSettings, \'leftQuick\')');
  const secondOpening = workspace.indexOf('{readerControls.collapseLevel === 2 && (', firstOpening);
  const settings = workspace.indexOf('<MiniWhiteboardControls', secondOpening);
  assert.ok(whiteboard >= 0 && mini > whiteboard && firstOpening >= 0 && secondOpening > firstOpening && settings > secondOpening);
  assert.doesNotMatch(workspace.slice(firstOpening, secondOpening), /<MiniWhiteboardControls/,
    'the first opening keeps activation only, not settings');
  assert.match(workspace, /case 'mini-whiteboard':[\s\S]{0,500}testId="button-mini-whiteboard-place"[\s\S]{0,500}setMiniWhiteboardPlacementActive/);
  assert.match(workspace, /miniPlacementActive=\{miniWhiteboardPlacementActive && layer === 'page' && meta!\.kind === 'pdf'\}/);
  assert.match(workspace, /onMiniWhiteboardCreate=\{createMiniWhiteboard\}/);
  assert.match(workspace, /\[data-testid\^="mini-whiteboard-placement-"\], \[data-testid\^="mini-whiteboard-resize-"\]/,
    'placement and resize gestures must be recognized as direct page manipulation');
  assert.match(workspace, /inputMode === 'write' && !shouldCapturePresenterPointer\(pointerType \?\? '', isPrimary\) && isInkSurface && pointerType !== 'touch'/,
    'touch gestures may reach reader navigation while pen or mouse ink stays local');
  assert.match(workspace, /if \(!isMiniWhiteboardDirectManipulationTarget\(event\.target, event\.pointerType, event\.isPrimary\)\s*&& \(pptxTouchSwipeStart\.current\?\.pointerId !== event\.pointerId \|\| event\.pointerType === 'touch'\)\) \{\s*handleSurfacePointerDownCapture\?\.\(event\)/,
    'placement and resize gestures must bypass the reader scroll handler');
  assert.match(inputMode, /if \(miniWhiteboardInkTarget && e\.pointerType === 'touch'\) resetScreenTouchGestures\(\)/,
    'Mini Whiteboard touch navigation must not trigger workspace tap shortcuts');
  assert.match(inputMode, /if \(!selectedAnnotationPointer && !miniWhiteboardInkTarget\) \{\s*beginScreenTouchContact/);
  assert.match(inputMode, /&& !miniWhiteboardInkTarget\s*&& canStartTactGesture/,
    'Mini Whiteboard touch gestures stay out of workspace shortcut handling');
  assert.match(workspace, /mini-whiteboard-placement-hint-\$\{p\.n\}/);
  assert.match(workspace, /onPointerMoveCapture=\{\(event\) => \{\s*if \(event\.target instanceof Element && event\.target\.closest\('\[data-pdf-text-selection\]'\)\) return;[\s\S]{0,500}if \(isPdfBookMode && isPdfBookFlipGestureEvent\(event\.nativeEvent\)\) return;\s*if \(!isMiniWhiteboardDirectManipulationTarget\(event\.target, event\.pointerType, event\.isPrimary\)[\s\S]{0,300}pointerHandlers\.onPointerMoveCapture\(event\);/,
    'the reader must not steal resize movement after the handle captures the pointer');
  assert.match(workspace, /onPointerUpCapture=\{\(event\) => \{\s*if \(event\.target instanceof Element && event\.target\.closest\('\[data-pdf-text-selection\]'\)\) return;[\s\S]{0,500}finishPptxTouchSwipe\(event\);[\s\S]{0,300}if \(isMiniWhiteboardDirectManipulationTarget\(event\.target, event\.pointerType, event\.isPrimary\)\) return;/);
  const createStart = workspace.indexOf('const createMiniWhiteboard = useCallback');
  const createEnd = workspace.indexOf('const resizeMiniWhiteboard = useCallback', createStart);
  assert.match(workspace.slice(createStart, createEnd), /updateMiniWhiteboardState[\s\S]*setMiniWhiteboardPlacementActive\(false\)/,
    'successful placement must leave the selected pen or marker active');
  assert.match(workspace, /data-testid=\{`mini-whiteboard-resize-\$\{extension\.id\}`\}[\s\S]{0,700}onPointerMove=\{moveMiniResize\}/);
  assert.match(workspace, /Drag on the page to choose the space position and height; a tap alone adds nothing/);
});

test('collapsed Mini Whiteboards keep a draggable handle and hide, but retain, their ink', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /startHeight: extension\.collapsed \? 0 : extension\.height/,
    'dragging down from a collapsed handle should size from zero');
  assert.match(workspace, /resizePreviewExpanded\(extension\) && \(\s*<div className="absolute left-0 top-0"/,
    'collapsed spaces hide stored ink except while that same space is actively reopening');
  assert.match(workspace, /data-testid=\{`mini-whiteboard-resize-\$\{extension\.id\}`\}[\s\S]{0,500}extension\.collapsed \? 'اسحب لفتح مساحة السبورة المصغرة/,
    'the collapsed grip remains available and explains how to restore the space');
  assert.match(workspace, /MINI_WHITEBOARD_COLLAPSED_HANDLE_HEIGHT_PX \/ Math\.max\(0\.1, p\.zoom\)/,
    'the collapsed hit area must remain usable at different zoom levels');
});

test('PDF pages retain the last completed raster until the extended page is composed', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const \[extendedCanvasReady, setExtendedCanvasReady\] = useState\(false\)/);
  assert.match(workspace, /opacity: extendedCanvasReady \? 0 : 1/);
  assert.match(workspace, /setExtendedCanvasReady\(true\)/);
  assert.match(workspace, /miniFlow\.segments\.map/);
  assert.match(workspace, /miniFlow\.extensions\.map/);
  assert.doesNotMatch(workspace, /extendedCanvasReady && miniFlow\.extensions\.map/,
    'the Mini Whiteboard background must not wait for the PDF composite raster');
  assert.match(workspace, /drawMiniWhiteboardPageRaster\(source, target, miniFlow, p\.pageH\)/,
    'the page slices should be drawn directly into the final canvas');
  assert.match(workspace, /onCanvasRendered=\{onPdfCanvasRendered\}/);
});

test('Mini Whiteboard keeps a narrow grip with a 44px touch target', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const miniWhiteboard = await readFile(new URL('./mini-whiteboard.ts', import.meta.url), 'utf8');
  const start = workspace.indexOf('data-testid={`mini-whiteboard-resize-${extension.id}`}');
  const end = workspace.indexOf('</button>', start);
  const handle = workspace.slice(start, end);
  assert.match(handle, /h-11 cursor-ns-resize touch-none bg-transparent/,
    'the touch target is 44px and visually transparent');
  assert.match(miniWhiteboard, /MINI_WHITEBOARD_COLLAPSED_HANDLE_HEIGHT_PX = 44/,
    'collapsed layout reserves enough space for the larger touch target');
  assert.match(handle, /inset-x-0 bottom-1 h-1\.5 rounded-full/,
    'only a narrow strip is shown at rest');
  assert.match(handle, /h-1 w-12/,
    'the centered grip remains easy to recognize');
});

test('uploaded Mini Whiteboard art fills and grows with the extension without distortion', () => {
  const shared = {
    backgroundColor: '#fff',
    lineColor: '#ddd',
    lineSpacing: 24,
    lineOpacity: 50,
    imageDataUrl: 'data:image/png;base64,AA==',
  };
  const blank = miniWhiteboardBackgroundStyle({ ...shared, template: 'blank' });
  const ruled = miniWhiteboardBackgroundStyle({ ...shared, template: 'ruled' });
  assert.equal(blank.backgroundSize, 'cover');
  assert.equal(blank.backgroundPosition, 'center top');
  assert.equal(ruled.backgroundSize, 'cover, 100% 24px');
  assert.equal(ruled.backgroundPosition, 'center top, 0 0');
  assert.equal(ruled.backgroundRepeat, 'no-repeat, repeat');
  assert.equal(miniWhiteboardBackgroundStyle({ ...shared, template: 'blank', imageFit: 'contain' }).backgroundSize, 'contain');
  assert.equal(miniWhiteboardBackgroundStyle({ ...shared, template: 'grid', imageFit: 'fill' }).backgroundSize, '100% 100%, 24px 24px, 24px 24px');
  assert.equal(miniWhiteboardBackgroundStyle({ ...shared, template: 'dot-grid', imageFit: 'original' }).backgroundSize, 'auto, 24px 24px');
});

test('Mini Whiteboard background image styling stays memoized while resizing', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const backgroundStart = workspace.indexOf('const MiniWhiteboardBackground = memo(');
  const pageSlotStart = workspace.indexOf('const PageSlot = memo(', backgroundStart);
  const backgroundComponent = workspace.slice(backgroundStart, pageSlotStart);
  assert.ok(backgroundStart >= 0 && pageSlotStart > backgroundStart);
  assert.match(backgroundComponent, /miniWhiteboardBackgroundStyle\(props\)/,
    'the large data URL should be interpolated only when the visual props change');
  const extensionStart = workspace.indexOf('data-testid=\{`mini-whiteboard-extension-\$\{extension\.id\}`\}');
  const extensionEnd = workspace.indexOf('</div>', extensionStart);
  const extensionMarkup = workspace.slice(extensionStart, extensionEnd);
  assert.match(extensionMarkup, /<MiniWhiteboardBackground[\s\S]*?imageDataUrl=\{extension\.backgroundImageDataUrl\}/);
  assert.doesNotMatch(extensionMarkup, /miniWhiteboardBackgroundStyle\(/,
    'height updates should not rebuild the data-URL background style');
});

test('Mini Whiteboard background fit modes cover, contain, stretch, and preserve original size', () => {
  const image = { sourceWidth: 200, sourceHeight: 100, width: 200, height: 200 };
  assert.deepEqual(miniWhiteboardImageBounds({ ...image, fit: 'cover' }), { x: -100, y: 0, width: 400, height: 200 });
  assert.deepEqual(miniWhiteboardImageBounds({ ...image, fit: 'contain' }), { x: 0, y: 50, width: 200, height: 100 });
  assert.deepEqual(miniWhiteboardImageBounds({ ...image, fit: 'fill' }), { x: 0, y: 0, width: 200, height: 200 });
  assert.deepEqual(miniWhiteboardImageBounds({ ...image, fit: 'original' }), { x: 0, y: 0, width: 200, height: 100 });
});

test('Mini Whiteboard resizing preserves the reader anchor and animates lightly', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const stylesheet = await readFile(new URL('../index.css', import.meta.url), 'utf8');
  const resizeMoveStart = workspace.indexOf('const moveMiniResize');
  const resizeFinishStart = workspace.indexOf('const finishMiniResize', resizeMoveStart);
  const resizeMove = workspace.slice(resizeMoveStart, resizeFinishStart);
  assert.match(resizeMove, /setResizePreview\(\{ id: resize\.id, requestedHeight \}\)/,
    'pointer movement updates a local visual preview instead of rebuilding document layout');
  assert.doesNotMatch(resizeMove, /p\.onMiniWhiteboardResize\(/,
    'the persistent page height is not committed on every movement frame');
  assert.match(workspace.slice(resizeFinishStart, workspace.indexOf('useEffect(() => () => {', resizeFinishStart)),
    /p\.onMiniWhiteboardResize\(resize\.id, requestedHeight\)/,
    'the final page height is committed when the pointer is released');
  assert.match(workspace, /overflowAnchor: miniWhiteboardResizeActive \? 'none' : undefined/,
    'the reader must not scroll-anchor the page while its Mini Whiteboard grows');
  assert.match(workspace, /scrollSnapType: miniWhiteboardResizeActive \|\|[\s\S]{0,180}\? 'none'/,
    'page snapping must not move the viewport while the page height changes');
  assert.match(workspace, /scrollBehavior: miniWhiteboardResizeActive \? 'auto' : undefined/,
    'resize compensation must not animate the reader viewport');
  assert.match(workspace, /const fixedResizeViewport = miniWhiteboardResizeViewportRef\.current;[\s\S]{0,360}if \(el && fixedResizeViewport && miniWhiteboardResizeActive\)[\s\S]{0,200}restoreMiniWhiteboardResizeViewport\(el, fixedResizeViewport\);[\s\S]{0,300}return;/,
    'the captured board top and viewport must be locked only while the resize gesture is active');
  assert.match(workspace, /if \(el && fixedResizeViewport && !miniWhiteboardResizeActive\)[\s\S]{0,500}miniWhiteboardResizeViewportRef\.current = null;/,
    'a completed resize must not keep restoring the old scroll offset');
  assert.match(workspace, /else if \(miniWhiteboardResizeActive\)[\s\S]{0,260}restoreMiniWhiteboardResizeViewport\(el, fixedViewport\)/,
    'layout changes must keep the reader and Mini Whiteboard top fixed during resize');
  assert.match(workspace, /else if \(miniWhiteboardResizeViewportRef\.current\)[\s\S]{0,420}viewAnchor\(layout, el\.scrollTop, el\.scrollLeft\)[\s\S]{0,220}miniWhiteboardResizeViewportRef\.current = null;/,
    'the final resize layout must preserve the viewport and refresh its page anchor before unlocking');
  assert.match(workspace, /miniWhiteboardResizeReleaseFrameRef\.current = requestAnimationFrame\(\(\) => \{\s*miniWhiteboardResizeReleaseFrameRef\.current = 0;\s*setMiniWhiteboardResizeActive\(false\)/,
    'the resize lock must remain active through the final height commit');
  assert.match(workspace, /onMiniWhiteboardResizeStart=\{beginMiniWhiteboardResize\}/);
  assert.match(workspace, /onMiniWhiteboardResizeEnd=\{endMiniWhiteboardResize\}/);
  assert.match(workspace, /p\.onMiniWhiteboardResizeStart\(\s*extension\.id,[\s\S]{0,180}closest<HTMLElement>/);
  assert.match(workspace, /miniWhiteboardResizeScrollTop\(saved\.top, saved\.extensionTop, currentTop\)/);
  assert.match(workspace, /resize\.frame = requestAnimationFrame/);
  assert.match(workspace, /hasExpandedMiniWhiteboard \|\| isPdfFullscreen/);
  assert.match(workspace, /snap=\{activeTurnMode !== 'continuous' && !hasExpandedMiniWhiteboard\}/,
    'an expanded Mini Whiteboard must not force page snapping back to the same position');
  assert.match(workspace, /captureMiniWhiteboardFlowAnchor\(\);[\s\S]{0,260}createMiniWhiteboardExtension/,
    'placing the Mini Whiteboard must preserve the current PDF pixel position');
  assert.match(workspace, /pendingGeometryAnchor\.current = capturePageFlowGeometryAnchor\(/,
    'layout changes must preserve the viewport offset in pixels, not page-height fractions');
  assert.match(workspace, /mini-whiteboard-extension-enter/);
  assert.match(stylesheet, /mini-whiteboard-extension-enter 140ms/);
  assert.match(stylesheet, /prefers-reduced-motion: reduce[\s\S]*?mini-whiteboard-extension-enter \{ animation: none; \}/);
});

test('Mini Whiteboard controls expose local templates, placement, undo, and a separate PDF copy', async () => {
  const controls = await readFile(new URL('../components/mini-whiteboard-controls.tsx', import.meta.url), 'utf8');
  assert.match(controls, /readMiniWhiteboardTemplateLibrary/);
  assert.match(controls, /writeMiniWhiteboardTemplateLibrary/);
  assert.match(controls, /data-testid="button-mini-whiteboard-settings"/);
  assert.match(controls, /<PanelsTopLeft className="size-4" \/>/);
  assert.match(controls, /text-\[6px\].*>MIN<\/span>/);
  assert.doesNotMatch(controls, /data-testid="button-mini-whiteboard-place"/,
    'opening settings must be separate from immediately activating placement');
  assert.match(controls, /Undo delete/);
  assert.match(controls, /data-testid="button-mini-whiteboard-export"/);
  assert.match(controls, /data-testid="button-mini-whiteboard-global-default"/);
  assert.match(controls, /existing spaces stay unchanged/i);
  assert.match(controls, /background image/i);
  assert.match(controls, /select-mini-whiteboard-image-fit/);
  assert.match(controls, /Show the full image/);
  assert.match(controls, /Stretch to fill/);
});
