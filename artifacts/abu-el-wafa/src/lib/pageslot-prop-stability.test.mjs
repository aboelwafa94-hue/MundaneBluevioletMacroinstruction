import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const annotationSrc = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
const floatingToolbarSrc = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');

// PageSlot is memo() without a custom comparator: a single unstable prop
// re-renders every visible page on each scroll-driven Workspace commit.
// These assertions pin the call site to stable values.
test('PageSlot receives stable callback props instead of inline arrows', () => {
  assert.match(src, /onTeacherSelectionCancel=\{cancelTeacherSelection\}/, 'onTeacherSelectionCancel must be a stable callback');
  assert.match(src, /const cancelTeacherSelection = useCallback\(\(\) => setTeacherSelectionMode\(null\), \[\]\);/);
  assert.match(src, /onPasteSelection=\{pasteSelectionOnPage\}/, 'onPasteSelection must be a stable callback');
  assert.match(src, /const pasteSelectionOnPage = useCallback\(\(pageNumber: number\) => \{ void pasteAnnotationClipboard\(pageNumber\); \}, \[pasteAnnotationClipboard\]\);/);
  assert.doesNotMatch(src, /onTeacherSelectionCancel=\{\(\) =>/, 'inline arrow props defeat memo');
  assert.doesNotMatch(src, /onPasteSelection=\{\(pageNumber\) =>/, 'inline arrow props defeat memo');
  for (const name of ['onTranslatorUseDictionary', 'onTranslatorUseGoogle', 'onTranslatorStop']) {
    assert.doesNotMatch(src, new RegExp(`${name}=\\{\\([^}]*=>`), `${name} must not be an inline callback`);
  }
  assert.match(src, /onTranslatorUseDictionary=\{useDictionaryFromPage\}/);
  assert.match(src, /onTranslatorUseGoogle=\{useExternalTranslatorFromPage\}/);
  assert.match(src, /onTranslatorStop=\{stopTranslatorSelectionFromPage\}/);
});

test('board appearance objects keep identity across renders', () => {
  assert.match(src, /const boardInfo = whiteboardPages\[n - 1\] \?\? DEFAULT_BOARD_INFO;/, 'fallback board info must be a module constant');
  assert.match(src, /const boardAppearance = stableBoardAppearance\(defaultBoardAppearance, boardInfo\);/, 'board appearance must come from the shared cache');
  assert.match(src, /const boardAppearanceCache = new WeakMap/, 'shared board appearance cache missing');
});

test('pen/profile objects passed to PageSlot are memoized', () => {
  assert.match(src, /const drawingProfile = useMemo\(/, 'drawingProfile must be memoized');
  assert.match(src, /const effectivePenSettings: PenSettings = useMemo\(/, 'effectivePenSettings must be memoized');
  assert.match(src, /const updateGeometryTools = useCallback\(/, 'updateGeometryTools must be stable');
  assert.match(src, /const setShapeStyleAsDefault = useCallback\(/, 'setShapeStyleAsDefault must be stable');
});

test('callbacks passed to PageSlot do not depend on the live page state', () => {
  // page changes on most scroll commits; a page dependency re-arms the memo
  // for every visible page. These callbacks read the current page via pageRef.
  for (const name of ['onPageRendered', 'pasteAnnotationClipboard', 'commitGeometryObject', 'exportScientificDiagramCopy', 'restoreScientificDiagramOriginal', 'insertImageOnActivePage']) {
    const startIdx = src.indexOf(`const ${name} = useCallback(`);
    assert.ok(startIdx >= 0, `${name} not found`);
    const endIdx = src.indexOf(']);', startIdx);
    assert.ok(endIdx > startIdx, `${name} dependency list not found`);
    const segment = src.slice(startIdx, endIdx + 3);
    const deps = segment.slice(segment.lastIndexOf('['), segment.lastIndexOf(']') + 1);
    assert.ok(!/(^|[\s,])page([,\s\]])/.test(deps), `${name} must not depend on page`);
  }
});

test('annotation callbacks keep saved shapes memoized during preview updates', () => {
  assert.match(annotationSrc, /const commitObjects = useCallback\(/, 'commitObjects must keep its reference during draft renders');
  assert.match(annotationSrc, /const onExamChoice = useCallback\(/, 'AnnShape must not receive a new exam callback on each draft frame');
});

test('Floating Toolbar skips scroll-only Workspace renders without keeping stale handlers', () => {
  assert.match(floatingToolbarSrc, /export const FloatingToolbar = memo\(function FloatingToolbar\(/,
    'FloatingToolbar must be memoized');
  assert.match(src, /function useStableEventHandlers<T extends Record<string, StableEventHandler>>\(handlers: T\): T/);
  assert.match(src, /handlersRef\.current = handlers;/, 'stable handlers must always call the latest Workspace state');

  const start = src.indexOf('<FloatingToolbar');
  const end = src.indexOf('/>', start);
  assert.ok(start >= 0 && end > start, 'FloatingToolbar JSX must exist');
  const toolbarProps = src.slice(start, end);
  assert.doesNotMatch(toolbarProps, /on[A-Z]\w+=\{\s*\([^}]*=>/,
    'inline callbacks would defeat memo and redraw the toolbar on scroll');
  assert.match(toolbarProps, /quickControlCenterProps=\{quickControlCenterProps\}/,
    'nested quick controls must receive a stable props object');
});
