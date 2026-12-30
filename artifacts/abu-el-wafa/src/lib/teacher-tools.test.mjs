import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  canStartTeacherSelectionPointer, cropCanvasToPng, normalizeSelection, resizeBoxFromHandle, scalePointsToBox, selectionBounds, validateExamQuestion,
} from './teacher-tools.mjs';
import { orderAnnotationsByInkLayer } from './annotations.ts';

test('teacher selection accepts touch only when the active selection allows it', () => {
  assert.equal(canStartTeacherSelectionPointer('pen', 0, true), true);
  assert.equal(canStartTeacherSelectionPointer('mouse', 0, true), true);
  assert.equal(canStartTeacherSelectionPointer('pen', -1, false, false, 1), false,
    'a non-primary pen fallback is disabled unless the Windows runtime opts in');
  assert.equal(canStartTeacherSelectionPointer('pen', -1, false, false, 1, true), true,
    'Windows pen tip contact is accepted through its buttons state');
  assert.equal(canStartTeacherSelectionPointer('mouse', 0, false, false, 1), false,
    'a non-primary mouse-like TACT event does not widen desktop behavior by default');
  assert.equal(canStartTeacherSelectionPointer('mouse', 0, false, false, 1, true), true,
    'Windows accepts a tracked stylus that reports itself as a mouse');
  assert.equal(canStartTeacherSelectionPointer('pen', 2, false, false, 3, true), false,
    'a pen barrel-button press does not start a selection');
  assert.equal(canStartTeacherSelectionPointer('touch', 0, true), false);
  assert.equal(canStartTeacherSelectionPointer('touch', 0, true, true), true);
  assert.equal(canStartTeacherSelectionPointer('touch', 0, false, true), false);
  assert.equal(canStartTeacherSelectionPointer('touch', 1, true, true), false);
  assert.equal(canStartTeacherSelectionPointer('unknown', 0, true, true), false);
});

test('selection bounds are finite and selections clamp to page bounds', () => {
  assert.deepEqual(selectionBounds([10, 20, 60, 20, 60, 70, 10, 70]), { x: 10, y: 20, w: 50, h: 50 });
  assert.deepEqual(normalizeSelection([-5, 10, 60, 10, 60, 80], 50, 60)?.bounds, { x: 0, y: 10, w: 50, h: 50 });
  assert.equal(normalizeSelection([1, 1, 2, 2], 100, 100), null);
  assert.equal(normalizeSelection([0, 0, Infinity, 3, 4, 4], 100, 100), null);
});

test('image and cover resize handles adjust the requested edges and may lock corner ratio', () => {
  const start = { x: 20, y: 30, w: 100, h: 50 };
  assert.deepEqual(resizeBoxFromHandle(start, 'e', { x: 150, y: 30 }), { x: 20, y: 30, w: 130, h: 50 });
  assert.deepEqual(resizeBoxFromHandle(start, 's', { x: 20, y: 110 }), { x: 20, y: 30, w: 100, h: 80 });
  const locked = resizeBoxFromHandle(start, 'se', { x: 160, y: 120 }, true);
  assert.ok(Math.abs(locked.w / locked.h - 2) < 0.001);
});

test('freehand cover points scale with a resized bounding box', () => {
  const points = [10, 10, 30, 10, 25, 30, 10, 10];
  assert.deepEqual(scalePointsToBox(points, { x: 10, y: 10, w: 20, h: 20 }, { x: 20, y: 5, w: 40, h: 10 }),
    [20, 5, 60, 5, 50, 15, 20, 5]);
});

test('pen strokes drawn after a solution cover stay above it', () => {
  const cover = { id: 'cover', type: 'solution-cover' };
  const ink = { id: 'ink', type: 'pen' };
  assert.deepEqual(orderAnnotationsByInkLayer([cover, ink]).map((object) => object.id), ['cover', 'ink']);
  assert.deepEqual(orderAnnotationsByInkLayer([cover, ink], true).map((object) => object.id), ['cover', 'ink']);
});

test('crop uses a clipped local canvas region and rotates output without uploading or retaining a source canvas', () => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const contexts = [];
  const canvases = [];
  class Canvas {
    width = 0;
    height = 0;
    context = {
      beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, clip() {}, drawImage() {}, translate() {}, rotate() {},
    };
    getContext() { contexts.push(this.context); return this.context; }
    toDataURL(type) { return `${type}:${this.width}x${this.height}`; }
  }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => {
    const canvas = new Canvas();
    canvases.push(canvas);
    return canvas;
  } } });
  try {
    const source = new Canvas();
    source.width = 400; source.height = 200;
    const result = cropCanvasToPng(source, 200, 100, [10, 10, 50, 10, 50, 30, 10, 30], 90);
    assert.equal(result, 'image/png:40x80');
    assert.ok(contexts.length >= 2);
    assert.equal(source.width, 400, 'the PDF canvas is not modified');
    assert.deepEqual(canvases.map(({ width, height }) => [width, height]), [[0, 0], [0, 0]],
      'both temporary canvases release their pixel buffers after encoding');

    const unrotated = cropCanvasToPng(source, 200, 100, [10, 10, 50, 10, 50, 30, 10, 30]);
    assert.equal(unrotated, 'image/png:80x40');
    assert.deepEqual([canvases[2].width, canvases[2].height], [0, 0],
      'the unrotated temporary crop canvas is also released after encoding');
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('exam questions require a prompt, at least two options, and a valid manually selected answer', () => {
  assert.deepEqual(validateExamQuestion('  ما الناتج؟ ', ['٢', '٣', ''], 1),
    { ok: true, question: 'ما الناتج؟', options: ['٢', '٣'], correctIndex: 1 });
  assert.equal(validateExamQuestion('', ['أ', 'ب'], 0).ok, false);
  assert.equal(validateExamQuestion('سؤال', ['أ'], 0).ok, false);
  assert.equal(validateExamQuestion('سؤال', ['أ', 'ب'], 2).ok, false);
  assert.deepEqual(validateExamQuestion('سؤال', ['', 'أ', 'ب'], 2),
    { ok: true, question: 'سؤال', options: ['أ', 'ب'], correctIndex: 1 });
});

test('teaching actions are wired into PDF workspace selection, local annotations, and reveal controls', async () => {
  const [workspace, annotationLayer, selection, teachingMenu, inputMode] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/teacher-selection-overlay.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/teacher-tools.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8'),
  ]);
  assert.match(teachingMenu, /teacher-tool-\$\{id\}/);
  assert.match(teachingMenu, /id: 'crop'/);
  assert.match(teachingMenu, /id: 'cover'/);
  assert.match(teachingMenu, /id: 'exam'/);
  assert.match(workspace, /cropCanvasToPng/);
  assert.match(workspace, /annotationKeyFor\('board', boardPage\)/);
  assert.match(workspace, /annotationKeyFor\('page', pageNumber\)/);
  assert.match(selection, /canStartTeacherSelectionPointer\(event\.pointerType, event\.button, event\.isPrimary, true, event\.buttons, allowWindowsTabletFallback\)/);
  assert.match(selection, /if \(allowTouch\) onCancel\(\)/);
  assert.match(workspace, /shouldYieldWorkspacePointerToTeacherSelection/);
  assert.match(workspace, /allowTouch=\{p\.teacherSelectionMode === 'crop'\s+\|\| \(p\.teacherSelectionMode === 'cover' && p\.windowsDesktopInput\)\}/);
  assert.match(workspace, /allowWindowsTabletFallback=\{p\.windowsDesktopInput\}/);
  assert.match(workspace, /containerRef\.current\?\.querySelector<HTMLCanvasElement>/);
  assert.match(workspace, /\.\.\.\(!yieldToTeacherSelection \? pointerHandlers : \{\}\)/);
  assert.match(workspace, /windowsDesktopInput && inputMode === 'scroll'\) resetWindowsInput\(\)/);
  assert.match(inputMode, /if \(!windowsDesktopInput\) return;/);
  assert.match(inputMode, /aew:windows-input-reset/);
  assert.match(annotationLayer, /windowsDesktopInput/);
  assert.match(annotationLayer, /solution-cover-reveal-handle-/);
  assert.match(annotationLayer, /button-solution-cover-eye-/);
  assert.match(annotationLayer, /solutionCoverProgressAfterDrag/);
  assert.match(annotationLayer, /clipPathUnits="userSpaceOnUse"/);
  assert.match(annotationLayer, /objects\.filter\(\(object\): object is SolutionCoverObj => object\.type === 'solution-cover'\)/);
  assert.match(annotationLayer, /data-testid="button-teacher-object-delete"[\s\S]*حذف الغطاء/);
  assert.match(annotationLayer, /aria-label="حذف الغطاء" title="حذف الغطاء"[\s\S]*size-11[\s\S]*<X className="size-5"/);
  assert.doesNotMatch(annotationLayer, /button-toggle-solution-cover/);
  assert.match(annotationLayer, /button-teacher-object-delete/);
  assert.match(annotationLayer, /حذف الغطاء/);
  assert.match(annotationLayer, /case 'solution-cover':[\s\S]*?fill="#fff"/);
  assert.match(annotationLayer, /button-toggle-exam-answer/);
  assert.match(annotationLayer, /button-toggle-exam-original-solution/);
  assert.match(annotationLayer, /button-teacher-image-duplicate/);
});

test('Teacher Tools can be added or removed independently from Smart Dock, Radial, and Floating Bar layouts', async () => {
  const [toolbar, smartDockSettings, settingsCenter, toolbarSettings, workspace] = await Promise.all([
    readFile(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8'),
    readFile(new URL('./smart-dock-settings.ts', import.meta.url), 'utf8'),
    readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/toolbar-settings-dialog.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(smartDockSettings, /id: 'teacherTools', ar: 'أدوات المعلم'/);
  assert.match(settingsCenter, /button-smart-dock-add-\$\{item\.id\}/);
  assert.match(settingsCenter, /button-smart-dock-remove-\$\{index\}/);
  assert.match(toolbar, /teacherTools: \{ icon: ClipboardCheck, ar: 'أدوات المعلم'/);
  assert.match(toolbar, /testId: 'radial-tool-teacher-tools'/);
  assert.match(toolbar, /testId="tool-teacher-tools"/);
  assert.match(toolbar, /radialTools: hasRadialTools/);
  assert.match(toolbar, /const migratedBarTools: FloatingBarTool\[\]/);
  assert.match(toolbar, /barTools: migratedBarTools/);
  assert.match(settingsCenter, /toggle-radial-tool-\$\{tool\}/);
  assert.match(settingsCenter, /toggle-bar-tool-\$\{tool\}/);
  assert.match(toolbarSettings, /RADIAL_TOOL_CATALOG\.map\(\(item\) =>/);
  assert.match(toolbarSettings, /toolbar-radial-tool-\$\{item\.id\}/);
  assert.match(toolbarSettings, /toolbar-bar-tool-\$\{option\.tool\}/);
  assert.match(workspace, /const canAccessTeacherTools = meta\?\.kind === 'pdf' \|\| meta\?\.kind === 'note'/);
  assert.match(workspace, /canUseTeacherTools=\{canAccessTeacherTools\}/);
});

test('Teacher Tools stay available on whiteboards while PDF-only actions remain disabled', async () => {
  const [workspace, menu, toolbar] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/teacher-tools.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /pdfActionsAvailable=\{meta\?\.kind === 'pdf'\}/);
  assert.match(workspace, /button-open-teacher-tools-fullscreen/);
  assert.match(menu, /disabled=\{!pdfActionsAvailable\}/);
  assert.match(menu, /teacher-tool-scientific-library/);
  assert.match(menu, /border border-border bg-secondary text-foreground/);
  assert.match(menu, /text-foreground\/75/);
  assert.match(workspace, /const canAccessTeacherTools = meta\?\.kind === 'pdf' \|\| meta\?\.kind === 'note'/);
  assert.match(toolbar, /case 'teacherTools':\s*return p\.canUseTeacherTools\s*\?\s*mainButton/);
  assert.match(toolbar, /!p\.canUseTeacherTools && item === 'teacherTools'/);
});
