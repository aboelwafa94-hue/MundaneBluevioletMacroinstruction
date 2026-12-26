import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  applyWorkspaceFileDrop,
  classifyWorkspaceFileCardTouchMove,
  closeDuplicatePdfPane,
  DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS,
  isInwardEdgeSwipe,
  isWorkspaceFileDrawerDrop,
  normalizeWorkspaceFileDrawerSettings,
  resolveWorkspaceFileDropTarget,
  shouldCloseWorkspaceFileDrawerOnDragOut,
  swapWorkspacePanes,
  toggleWorkspaceSplitOrientation,
  WORKSPACE_FILE_CARD_TOUCH_HOLD_MS,
  WORKSPACE_EDGE_SHORTCUT_ACTIONS,
  workspaceViewStorageKey,
  workspaceEdgeSwipeTuning,
  isWithinWorkspaceEdgeSwipeZone,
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
  syncZoom: false,
  maximizedPane: null,
  floating: { x: 90, y: 54, width: 470, height: 510, opacity: 96, pinned: false, hidden: false },
};

test('file drawer settings default to edge swipes and normalize each edge independently', () => {
  assert.deepEqual(normalizeWorkspaceFileDrawerSettings(null), DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS);
  assert.deepEqual(normalizeWorkspaceFileDrawerSettings({ mode: 'invalid', leftAction: 'bogus', rightAction: 'none' }), {
    mode: 'edge',
    leftAction: 'open-documents',
    rightAction: 'none',
    handleLengthPercent: 5,
    androidTouchDistance: 'balanced',
  });
  assert.equal(workspaceFileDrawerActionForEdge(DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS, 'right'), 'library');
  assert.equal(workspaceFileDrawerActionForEdge(DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS, 'left'), 'open-documents');
});

test('legacy Android width presets are ignored while distance choices remain saved', () => {
  assert.deepEqual(normalizeWorkspaceFileDrawerSettings({
    mode: 'edge', leftAction: 'library', rightAction: 'none',
    androidTouchZone: 'narrow', androidTouchDistance: 'long',
  }), {
    mode: 'edge', leftAction: 'library', rightAction: 'none',
    handleLengthPercent: 5,
    androidTouchDistance: 'long',
  });
  assert.deepEqual(normalizeWorkspaceFileDrawerSettings({
    androidTouchZone: 'unknown', androidTouchDistance: 'instant',
  }), DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS);
});

test('visible side handle length stays between two and one hundred percent', () => {
  assert.equal(normalizeWorkspaceFileDrawerSettings({ handleLengthPercent: 1 }).handleLengthPercent, 2);
  assert.equal(normalizeWorkspaceFileDrawerSettings({ handleLengthPercent: 28 }).handleLengthPercent, 28);
  assert.equal(normalizeWorkspaceFileDrawerSettings({ handleLengthPercent: 130 }).handleLengthPercent, 100);
});

test('the configured gold zone stays active while swipe distance remains platform-specific', () => {
  const tuned = normalizeWorkspaceFileDrawerSettings({
    androidTouchZone: 'narrow', androidTouchDistance: 'short',
  });
  assert.deepEqual(workspaceEdgeSwipeTuning(tuned, true), {
    triggerDistance: 20, horizontalDominance: 1.15,
  });
  assert.deepEqual(workspaceEdgeSwipeTuning(DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS, true), {
    triggerDistance: 28, horizontalDominance: 1.15,
  });
  const crossPlatform = { triggerDistance: 30, horizontalDominance: 1.15 };
  assert.deepEqual(workspaceEdgeSwipeTuning(tuned, false), crossPlatform, 'Windows and web use a reachable, less strict swipe threshold');
});

test('the full configured hit strip works symmetrically from either edge', () => {
  assert.equal(isWithinWorkspaceEdgeSwipeZone('left', 40, 28, 92, 64), true);
  assert.equal(isWithinWorkspaceEdgeSwipeZone('left', 90, 28, 92, 64), true);
  assert.equal(isWithinWorkspaceEdgeSwipeZone('left', 93, 28, 92, 64), false);
  assert.equal(isWithinWorkspaceEdgeSwipeZone('right', 960, 936, 1000, 64), true);
  assert.equal(isWithinWorkspaceEdgeSwipeZone('right', 940, 936, 1000, 64), true);
  assert.equal(isWithinWorkspaceEdgeSwipeZone('right', 935, 936, 1000, 64), false);
});

test('edge actions accept safe shortcuts and keep legacy drawer choices', () => {
  assert.equal(normalizeWorkspaceFileDrawerSettings({
    mode: 'edge', leftAction: 'togglePreviousTool', rightAction: 'clearPage',
  }).leftAction, 'togglePreviousTool');
  assert.equal(normalizeWorkspaceFileDrawerSettings({
    mode: 'handle', leftAction: 'open-documents', rightAction: 'library',
  }).rightAction, 'library');
  assert.ok(WORKSPACE_EDGE_SHORTCUT_ACTIONS.length > 20);
  assert.ok(WORKSPACE_EDGE_SHORTCUT_ACTIONS.some((action) => action.id === 'togglePreviousTool'));
  assert.ok(!WORKSPACE_EDGE_SHORTCUT_ACTIONS.some((action) => action.id === 'clearPage' || action.id === 'deleteSelection'));
});

test('edge swipe direction and touch sensitivity reject vertical gestures', () => {
  assert.equal(isInwardEdgeSwipe('left', 30, 4, 28, 1.15), true);
  assert.equal(isInwardEdgeSwipe('right', -30, 4, 28, 1.15), true);
  assert.equal(isInwardEdgeSwipe('left', -40, 0, 28, 1.15), false);
  assert.equal(isInwardEdgeSwipe('left', 40, 36, 28, 1.15), false);
});

test('book-card touch waits for a hold, then preserves vertical list scrolling', () => {
  assert.equal(WORKSPACE_FILE_CARD_TOUCH_HOLD_MS, 350);
  assert.equal(classifyWorkspaceFileCardTouchMove(3, 4), 'pending');
  assert.equal(classifyWorkspaceFileCardTouchMove(2, 18), 'scroll');
  assert.equal(classifyWorkspaceFileCardTouchMove(18, 2), 'cancel');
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

test('dropping a dragged file back over either file drawer is a no-op, not an open action', () => {
  const librarySidebar = { left: 760, top: 0, right: 1000, bottom: 800 };
  const openDocumentsDrawer = { left: 0, top: 0, right: 240, bottom: 800 };
  assert.equal(isWorkspaceFileDrawerDrop(820, 320, [librarySidebar, openDocumentsDrawer]), true);
  assert.equal(isWorkspaceFileDrawerDrop(120, 320, [librarySidebar, openDocumentsDrawer]), true);
  assert.equal(isWorkspaceFileDrawerDrop(500, 320, [librarySidebar, openDocumentsDrawer]), false);
});

test('a dragged file closes only its source drawer after leaving its bounds', () => {
  const leftDrawer = { left: 0, top: 0, right: 240, bottom: 800 };
  const rightDrawer = { left: 760, top: 0, right: 1000, bottom: 800 };
  assert.equal(shouldCloseWorkspaceFileDrawerOnDragOut(120, 320, leftDrawer, false), false);
  assert.equal(shouldCloseWorkspaceFileDrawerOnDragOut(260, 320, leftDrawer, false), true);
  assert.equal(shouldCloseWorkspaceFileDrawerOnDragOut(740, 320, rightDrawer, false), true);
  assert.equal(shouldCloseWorkspaceFileDrawerOnDragOut(880, 320, rightDrawer, false), false);
  assert.equal(shouldCloseWorkspaceFileDrawerOnDragOut(260, 320, leftDrawer, true), false);
  assert.equal(shouldCloseWorkspaceFileDrawerOnDragOut(260, 320, null, false), false);
});

test('both pointer-drag flows close their own drawer without ending the captured drag', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const openDrag = workspace.slice(workspace.indexOf('const moveOpenDocumentDrag'), workspace.indexOf('const finishOpenDocumentDrag'));
  const libraryDrag = workspace.slice(workspace.indexOf('const moveLibraryFilePointerDrag'), workspace.indexOf('const finishLibraryFilePointerDrag'));
  const openStart = workspace.slice(workspace.indexOf('const beginOpenDocumentDrag'), workspace.indexOf('const moveOpenDocumentDrag'));
  const libraryStart = workspace.slice(workspace.indexOf('const beginLibraryFilePointerDrag'), workspace.indexOf('const moveLibraryFilePointerDrag'));

  assert.match(openStart, /setPointerCapture\(event\.pointerId\)/);
  assert.match(openDrag, /classifyWorkspaceFileCardTouchMove\(dx, dy\)/);
  assert.match(openDrag, /Math\.hypot\(dx, dy\) >= WORKSPACE_FILE_CARD_DRAG_THRESHOLD_PX/);
  assert.match(openDrag, /closest<HTMLElement>\('\[data-testid="workspace-open-documents-drawer"\]'\)/);
  assert.match(openDrag, /shouldCloseWorkspaceFileDrawerOnDragOut\([\s\S]*?setOpenDocumentsDrawer\(false\)/);
  assert.match(openDrag, /handleLibraryFileDrag\(drag\.docId, event\.clientX, event\.clientY, 'move'\)/);
  assert.match(libraryStart, /setPointerCapture\(event\.pointerId\)/);
  assert.match(libraryDrag, /classifyWorkspaceFileCardTouchMove\(dx, dy\)/);
  assert.match(libraryDrag, /Math\.hypot\(dx, dy\) >= WORKSPACE_FILE_CARD_DRAG_THRESHOLD_PX/);
  assert.match(libraryDrag, /closest<HTMLElement>\('\[data-testid="files-sidebar"\]'\)/);
  assert.match(libraryDrag, /shouldCloseWorkspaceFileDrawerOnDragOut\([\s\S]*?setFilesOpen\(false\)/);
  assert.match(libraryDrag, /onLibraryFileDrag\?\.\(drag\.docId, event\.clientX, event\.clientY, 'move'\)/);
});

test('canceling a drawer drag clears its preview without applying a file drop', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const dragHandler = workspace.slice(workspace.indexOf('const handleLibraryFileDrag'), workspace.indexOf('const beginOpenDocumentDrag'));
  const cancelBranch = dragHandler.slice(dragHandler.indexOf("if (phase === 'cancel')"), dragHandler.indexOf('const target = targetForFileDrop'));

  assert.match(cancelBranch, /setLibraryFileDrag\(null\)/);
  assert.doesNotMatch(cancelBranch, /setLayout|navigate\(/);
  assert.match(workspace, /handleLibraryFileDrag\(drag\.docId, event\.clientX, event\.clientY, cancelled \? 'cancel' : 'drop'\)/);
});

test('dropping into the floating PDF replaces its document without deleting either library file', () => {
  const next = applyWorkspaceFileDrop(baseLayout, 'floating', 'new-floating', true);
  assert.equal(next.primaryId, 'old-primary');
  assert.equal(next.secondaryId, 'new-floating');
  assert.deepEqual(next.openIds, ['old-primary', 'old-floating', 'new-floating']);
  assert.equal(next.mode, 'floating');
});

test('file drops preserve the independent zoom-lock preference', () => {
  const lockedLayout = { ...baseLayout, syncZoom: true };
  const next = applyWorkspaceFileDrop(lockedLayout, 'split-left', 'new-left', false);
  assert.equal(next.syncZoom, true);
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

test('dropping a second file in a single workspace opens a side-by-side split', () => {
  const singleLayout = { ...baseLayout, mode: 'single' as const, secondaryId: null };
  const next = applyWorkspaceFileDrop(singleLayout, 'primary', 'new-doc', true);
  assert.equal(next.mode, 'split');
  assert.equal(next.orientation, 'vertical');
  assert.equal(next.primaryId, 'old-primary');
  assert.equal(next.secondaryId, 'new-doc');
  assert.equal(next.activePane, 'secondary');
  assert.deepEqual(next.openIds, ['old-primary', 'old-floating', 'new-doc']);
});

test('a PDF can be dragged into a second pane without adding another library entry', () => {
  const singleLayout = {
    ...baseLayout,
    openIds: ['old-primary'],
    primaryId: 'old-primary',
    secondaryId: null,
    mode: 'single' as const,
  };
  const next = applyWorkspaceFileDrop(singleLayout, 'split-right', 'old-primary', true, true);
  assert.equal(next.mode, 'split');
  assert.equal(next.primaryId, 'old-primary');
  assert.equal(next.secondaryId, 'old-primary');
  assert.deepEqual(next.openIds, ['old-primary']);
  assert.equal(next.activePane, 'primary');
});

test('dropping the already-open PDF onto the other pane duplicates its view there', () => {
  const splitLayout = { ...baseLayout, mode: 'split' as const };
  const next = applyWorkspaceFileDrop(splitLayout, 'pane-secondary', 'old-primary', true, true);
  assert.equal(next.primaryId, 'old-primary');
  assert.equal(next.secondaryId, 'old-primary');
  assert.equal(next.activePane, 'secondary');
  assert.deepEqual(next.openIds, splitLayout.openIds);
});

test('the same document keeps independent saved reading positions per pane', () => {
  const baseKey = 'aew:view:document-1';
  assert.equal(workspaceViewStorageKey(baseKey), baseKey);
  assert.equal(workspaceViewStorageKey(baseKey, 'primary'), `${baseKey}:pane:primary`);
  assert.equal(workspaceViewStorageKey(baseKey, 'secondary'), `${baseKey}:pane:secondary`);
  assert.equal(workspaceViewStorageKey(baseKey, 'floating:window-1'), `${baseKey}:pane:floating:window-1`);
  assert.notEqual(
    workspaceViewStorageKey(baseKey, 'floating:window-1'),
    workspaceViewStorageKey(baseKey, 'floating:window-2'),
  );
});

test('closing either duplicate pane keeps the other view and its saved position', () => {
  const duplicateLayout = {
    ...baseLayout,
    openIds: ['old-primary'],
    primaryId: 'old-primary',
    secondaryId: 'old-primary',
    mode: 'split' as const,
  };
  const keepSecondary = closeDuplicatePdfPane(duplicateLayout, 'primary');
  assert.equal(keepSecondary.mode, 'single');
  assert.equal(keepSecondary.primaryId, 'old-primary');
  assert.equal(keepSecondary.secondaryId, null);
  assert.equal(keepSecondary.primaryViewSource, 'secondary');
  assert.deepEqual(keepSecondary.openIds, ['old-primary']);

  const keepPrimary = closeDuplicatePdfPane(duplicateLayout, 'secondary');
  assert.equal(keepPrimary.primaryViewSource, 'primary');
});

test('both workspace file drawers render narrow vertical book-cover rows and keep drag controls', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const openDrawerStart = workspace.indexOf('<aside data-testid="workspace-open-documents-drawer"');
  const openDrawerEnd = workspace.indexOf('</aside>', openDrawerStart);
  const libraryDrawerStart = workspace.indexOf('<aside data-testid="files-sidebar"');
  const libraryDrawerEnd = workspace.indexOf('</aside>', libraryDrawerStart);
  const openDrawer = workspace.slice(openDrawerStart, openDrawerEnd);
  const libraryDrawer = workspace.slice(libraryDrawerStart, libraryDrawerEnd);
  assert.ok(openDrawerStart >= 0 && openDrawerEnd > openDrawerStart);
  assert.ok(libraryDrawerStart >= 0 && libraryDrawerEnd > libraryDrawerStart);
  assert.match(openDrawer, /w-\[min\(12rem,calc\(100vw-1rem\)\)\]/);
  assert.match(libraryDrawer, /w-\[min\(12rem,calc\(100vw-1rem\)\)\]/);
  assert.match(openDrawer, /<div className="flex flex-col gap-2">/);
  assert.match(libraryDrawer, /data-testid="files-sidebar-grid"[\s\S]*?<div className="flex flex-col gap-2">/);
  assert.doesNotMatch(openDrawer, /grid grid-cols-2/);
  assert.doesNotMatch(libraryDrawer, /grid grid-cols-2/);
  assert.match(openDrawer, /aspect-\[3\/4\] w-24/);
  assert.match(libraryDrawer, /aspect-\[3\/4\] w-24/);
  assert.match(workspace, /data-testid=\{`sidebar-file-cover-\$\{d\.id\}`\}/);
  assert.match(workspace, /data-testid=\{`workspace-open-doc-cover-\$\{docId\}`\}/);
  assert.match(workspace, /data-testid=\{`sidebar-file-drag-\$\{d\.id\}`\}/);
  assert.match(workspace, /data-testid=\{`workspace-open-doc-drag-\$\{docId\}`\}/);
  assert.match(workspace, /doc\.kind === 'pptx'[\s\S]*?doc\.kind === 'note'[\s\S]*?<FileText className="size-8"/);
  assert.match(workspace, /setLayout\(next\);\s*setOpenDocumentsDrawer\(false\);\s*window\.dispatchEvent\(new Event\('aew:close-library-files'\)\)/);
});

test('pane swap exchanges documents while preserving pane sizes and orientation', () => {
  const layout = { ...baseLayout, mode: 'split' as const, ratio: 0.65 };
  const next = swapWorkspacePanes(layout);
  assert.equal(next.primaryId, 'old-floating');
  assert.equal(next.secondaryId, 'old-primary');
  assert.equal(next.ratio, 0.65);
  assert.equal(next.orientation, 'vertical');
  assert.deepEqual(next.openIds, layout.openIds);
});

test('split orientation toggles between side-by-side and top-and-bottom without changing ratio', () => {
  const layout = { ...baseLayout, mode: 'split' as const, ratio: 0.65 };
  const horizontal = toggleWorkspaceSplitOrientation(layout);
  assert.equal(horizontal.orientation, 'horizontal');
  assert.equal(horizontal.ratio, 0.65);
  assert.equal(toggleWorkspaceSplitOrientation(horizontal).orientation, 'vertical');
});

test('settings keep the library icon and expose both edge choices and drag/drop targets', async () => {
  const [workspace, settings, edgeZones] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/workspace-edge-zones.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /data-testid="button-fullscreen-files"/);
  assert.match(workspace, /data-testid="button-sync-zoom"/);
  assert.match(workspace, /data-testid="button-swap-panes-divider"/);
  assert.match(workspace, /data-testid="button-toggle-split-orientation-divider"/);
  assert.match(workspace, /className="grid size-12 shrink-0 touch-none[^"]*bg-transparent text-foreground/);
  assert.match(workspace, /ArrowLeftRight className="size-4" strokeWidth=\{2\.9\}/);
  assert.match(workspace, /data-testid="workspace-floating-toolbar-host"/);
  assert.match(workspace, /workspace-whiteboard:/);
  assert.match(workspace, /const sharedWhiteboardId = layout\.secondaryId[\s\S]*?\[layout\.primaryId, layout\.secondaryId\]\.sort\(\)\.map\(encodeURIComponent\)/);
  assert.match(workspace, /data-workspace-board-overlay=\{isSharedWhiteboardPane \? 'true' : undefined\}/);
  assert.match(workspace, /data-workspace-board-overlay=/);
  assert.match(workspace, /annotationLayer === 'board' \? sharedWhiteboardIdRef\.current/);
  assert.match(workspace, /const whiteboardScopeId = sharedWhiteboardId \?\? docId/);
  assert.match(workspace, /pageCount = layer === 'board' \? whiteboardPages\.length/);
  assert.match(workspace, /const targetPageCount = nextLayer === 'board'\s*\? whiteboardPages\.length/);
  assert.match(workspace, /for \(const \[ownerId, group\] of grouped\) await saveAnnotationBatch\(ownerId, group\)/);
  assert.match(workspace, /<WorkspaceToolbarPortal host=\{toolbarPortalHost\} enabled=\{toolbarPortalEnabled\}>[\s\S]*data-testid="fullscreen-reader-controls"/);
  assert.match(workspace, /data-testid="fullscreen-page-counter"/);
  assert.match(workspace, /shortcutOwner=\{isFloatingWindow[\s\S]*?layout\.activePane === pane\}/);
  assert.match(workspace, /toolbarPortalEnabled=\{layout\.mode !== 'single' && \(!isFloatingWindow/);
  assert.match(workspace, /documentSettingKey\(PREFS_KEY, docId\)/);
  assert.match(workspace, /documentSettingKey\(PEN_PRESETS_KEY, docId\)/);
  assert.match(workspace, /documentSettingKey\(DRAWING_TOOL_SETTINGS_KEY, docId\)/);
  assert.match(workspace, /documentSettingKey\(QUICK_COLORS_KEY, docId\)/);
  assert.match(workspace, /data-testid="workspace-document-loading"/);
  assert.match(edgeZones, /data-testid=\{`workspace-edge-swipe-\$\{edge\}`\}/);
  assert.match(edgeZones, /data-testid=\{`workspace-edge-handle-\$\{edge\}`\}/);
  assert.match(edgeZones, /const edges: Array<\{ edge: WorkspaceFileDrawerEdge; action: WorkspaceFileDrawerAction; label: string \}> = \[\s*\{ edge: 'left'[\s\S]*?\{ edge: 'right'/);
  assert.match(edgeZones, /pointer-events-auto absolute z-\[50\] touch-pan-y bg-transparent/);
  assert.match(edgeZones, /const sideInsetPx = android \? EDGE_ZONE_SIDE_INSET_PX : EDGE_ZONE_DESKTOP_SIDE_INSET_PX/, 'Android keeps distance from system back while Windows/web remain flush');
  assert.match(edgeZones, /height: resolveEdgeHandleHeight\(handleLengthPercent\)/);
  assert.match(edgeZones, /height: `\$\{settings\.lengthPct\}%`/);
  assert.match(workspace, /<WorkspaceEdgeZones[\s\S]*?onBegin=\{beginEdgeGesture\}/);
  assert.match(workspace, /setPointerCapture\(event\.pointerId\)[\s\S]*?Workspace-level pointer handlers continue tracking if capture is unavailable/);
  assert.match(workspace, /if \(edgeGesture\.current\?\.pointerId === event\.pointerId\) \{\s*moveEdgeGesture\(event\)/);
  assert.match(settings, /SettingCard id="workspace-edge-zone" title="حجم وموضع السحب والمقبض الجانبي"/);
  assert.match(settings, /slider-workspace-edge-handle-length/);
  assert.match(settings, /slider-edge-zone-length/);
  assert.match(settings, /value=\{edgeZone\.lengthPct\}/);
  assert.match(workspace, /data-testid=\{`sidebar-file-\$\{d\.id\}`\}\s+onPointerDown=\{\(event\) => beginLibraryFilePointerDrag\(d\.id, event\)\}/);
  assert.match(workspace, /filesOpen \? 'z-\[90\]' : 'z-\[35\]'/);
  assert.match(workspace, /data-testid=\{`workspace-open-doc-\$\{docId\}`\}\s+onPointerDown=\{\(event\) => beginOpenDocumentDrag\(docId, event\)\}/);
  assert.match(workspace, /openDocumentsDrawer \? 'z-\[90\]' : 'z-\[35\]'/);
  assert.match(workspace, /data-testid="workspace-open-documents-list"/);
  assert.match(workspace, /data-testid=\{`workspace-open-doc-\$\{docId\}`\}[\s\S]*?touch-none/);
  assert.match(workspace, /data-testid=\{`sidebar-file-\$\{d\.id\}`\}[\s\S]*?touch-none/);
  assert.match(workspace, /data-testid=\{`sidebar-file-drag-\$\{d\.id\}`\}[\s\S]*?onClick=\{\(event\) => \{ event\.preventDefault\(\); event\.stopPropagation\(\); \}\}/);
  const libraryGripStart = workspace.indexOf('data-testid={`sidebar-file-drag-${d.id}`}');
  const libraryGripEnd = workspace.indexOf('</span>', libraryGripStart);
  const openDocumentsGripStart = workspace.indexOf('data-testid={`workspace-open-doc-drag-${docId}`}');
  const openDocumentsGripEnd = workspace.indexOf('</span>', openDocumentsGripStart);
  assert.ok(libraryGripStart >= 0 && libraryGripEnd > libraryGripStart);
  assert.ok(openDocumentsGripStart >= 0 && openDocumentsGripEnd > openDocumentsGripStart);
  assert.doesNotMatch(workspace.slice(libraryGripStart, libraryGripEnd), /onPointerDown=/);
  assert.doesNotMatch(workspace.slice(openDocumentsGripStart, openDocumentsGripEnd), /onPointerDown=/);
  assert.match(workspace, /const targetForFileDrop = \(x: number, y: number\) => \{\s*if \(isPointerOverFileDrawer\(x, y\)\) return null;/);
  assert.match(workspace, /if \(phase === 'drop'\) \{\s*setLibraryFileDrag\(null\);\s*if \(isPointerOverFileDrawer\(x, y\)\) return;/);
  assert.match(workspace, /const beginOpenDocumentDrag = \(docId: string, event: ReactPointerEvent<HTMLElement>\) => \{\s*if \(event\.button !== 0 \|\| !event\.isPrimary\) return;/);
  assert.match(workspace, /const beginLibraryFilePointerDrag = \(docId: string, event: ReactPointerEvent<HTMLElement>\) => \{\s*if \(event\.button !== 0 \|\| !event\.isPrimary\) return;/);
  assert.match(workspace, /classifyWorkspaceFileCardTouchMove\(dx, dy\)/);
  assert.match(workspace, /WORKSPACE_FILE_CARD_TOUCH_HOLD_MS/);
  assert.match(workspace, /list\.scrollTop -= event\.clientY - drag\.lastY/);
  assert.match(workspace, /pointer-events-none absolute z-\[75\][\s\S]*?bg-transparent/);
  assert.doesNotMatch(workspace, /setTimeout\(\(\) => \{ suppress(?:OpenDocument|FileOpen)Click\.current = false; \}, 0\)/);
  assert.match(workspace, /finishOpenDocumentDrag\(event, true\)/);
  assert.match(workspace, /finishLibraryFilePointerDrag\(event, true\)/);
  assert.match(workspace, /document\.addEventListener\('pointerdown', closeDrawerFromDocumentSurface, true\)/);
  assert.match(workspace, /document\.addEventListener\('pointerdown', closeLibraryFilesFromDocumentSurface, true\)/);
  assert.match(workspace, /target\.closest\('\[data-testid="workspace-scroll"\], \[data-testid\^="page-slot-"\]'\)/);
  assert.match(workspace, /if \(next === layout\) \{\s*setOpenDocumentsDrawer\(false\);/);
  assert.match(workspace, /data-testid=\{`file-drop-preview-\$\{libraryFileDrag\.target\}`\}/);
  assert.match(workspace, /aew:close-library-files/);
  assert.match(settings, /select-file-drawer-left-action/);
  assert.match(settings, /select-file-drawer-right-action/);
  assert.match(settings, /testPrefix="workspace-file-drawer-mode"/);
  assert.match(settings, /isAndroidTauri && workspaceFileDrawer\.mode === 'edge' && \(\s*<div data-testid="android-edge-swipe-sensitivity"/);
  assert.match(settings, /testPrefix="android-edge-distance"/);
  assert.match(settings, /workspaceFileDrawer\.androidTouchDistance/);
  assert.match(settings, /setWorkspaceFileDrawer\(\{ \.\.\.DEFAULT_WORKSPACE_FILE_DRAWER_SETTINGS \}\)/);
  assert.match(workspace, /androidEdgeGestures && event\.pointerType === 'touch'[\s\S]*isWithinWorkspaceEdgeSwipeZone\(edge, event\.clientX, bounds\.left, bounds\.right, bounds\.width\)/);
  assert.match(workspace, /workspaceEdgeSwipeTuning\(fileDrawerSettings, touchEnhancement\)/);
  assert.match(workspace, /isInwardEdgeSwipe\(active\.edge, dx, dy, tuning\.triggerDistance, tuning\.horizontalDominance\)/);
});

test('file-tools drawer hides the duplicate page-navigation group while retaining the regular toolbar control', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(
    workspace,
    /visibleMainToolbarItems\.includes\('page-nav'\) && !floatingViewControlsEnabled\s*&& !\(mainToolbarToggleAvailable && mainToolbarDrawerStage > 0\)\s*&& <div[^>]*role="navigation" aria-label=\{t\('التنقل بين الصفحات', 'Page navigation'\)\}/,
  );
  assert.match(workspace, /data-testid="fullscreen-page-counter"/);
});

test('whiteboard view does not wait for a document canvas and stable viewport sizes do not churn layout', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /const documentSurfaceReady = !!meta && viewReady\s*&& \(layer === 'board' \|\| meta\.kind === 'note' \|\| renderedPageDocId === docId\)/);
  assert.match(workspace, /const updateBox = \(\) => \{\s*(?:if \(splitDividerDraggingRef\.current \|\| splitResizeAwaitingFitRef\.current\) return;\s*)?const w = el\.clientWidth;\s*const h = el\.clientHeight;\s*setBox\(\(current\) => current\.w === w && current\.h === h \? current : \{ w, h \}\);\s*\};\s*const ro = new ResizeObserver\(updateBox\)/);
  assert.match(workspace, /const noteRuleSpacing = Math\.max\(1, Math\.round\(\(p\.paper === 'lined' \? 26 : 18\) \* p\.zoom\)\)/);
  assert.match(workspace, /const boardRuleSpacing = Math\.max\(8, Math\.round\(p\.boardLineSpacing \* p\.boardLineScale\)\)/);
  assert.match(workspace, /top: Math\.round\(p\.top\),\s*left: Math\.round\(p\.left\)/);
});
