import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resolve } from 'node:path';

const appRoot = resolve(import.meta.dirname, '../..');

test('drawing panels keep per-tool settings, quick colors, and quick thickness controls grouped', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const drawingPanel = source.slice(
    source.indexOf('function DrawingToolOptionsPanel'),
    source.indexOf('export function FloatingToolbar'),
  );

  assert.match(drawingPanel, /data-testid="drawing-tip-section"/);
  assert.match(drawingPanel, /data-testid="drawing-color-section"/);
  assert.match(drawingPanel, /data-testid="drawing-size-section"/);
  assert.match(drawingPanel, /data-testid="drawing-opacity-section"/);
  assert.match(drawingPanel, /data-testid="drawing-pressure-section"/);
  assert.match(drawingPanel, /profile\.quickWidths\.map/);
  assert.match(drawingPanel, /p\.onDrawingProfileChange\(profileId,\s*\{\s*color\s*\}\)/);
  assert.match(drawingPanel, /p\.onProfilePreciseWidth\(profileId,\s*width\)/);
});

test('drawing tool settings panels reduce spacing without removing any setting group', async () => {
  const [component, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  const panel = component.slice(component.indexOf('function DrawingToolOptionsPanel'), component.indexOf('export function FloatingToolbar'));
  assert.match(panel, /className="drawing-options-panel[^"]*space-y-1\.5/);
  assert.match(panel, /w-\[min\(360px,calc\(100vw-20px\)\)\]/);
  for (const section of ['drawing-tip-section', 'drawing-color-section', 'drawing-size-section', 'drawing-opacity-section', 'drawing-pressure-section']) {
    assert.match(panel, new RegExp(`data-testid="${section}"`));
  }
  assert.match(panel, /profile\.quickWidths\.map/);
  assert.match(panel, /pressureSensitivity/);
  assert.match(panel, /roundness/);
  assert.match(panel, /profile\.opacity/);
  assert.match(css, /\.drawing-options-panel\s*\{[^}]*scrollbar-width:\s*thin/s);
});

test('eraser actions remain grouped and keep their existing callbacks', async () => {
  const [source, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  const eraserPanel = source.slice(
    source.indexOf('function EraserOptionsPanel'),
    source.indexOf('function DrawingToolOptionsPanel'),
  );

  assert.match(eraserPanel, /w-full min-w-0 max-w-full space-y-2\.5 overflow-x-hidden/);
  assert.match(eraserPanel, /eraser-mode-grid grid gap-1/);
  assert.match(eraserPanel, /min-h-10 min-w-0 whitespace-normal/);
  assert.match(eraserPanel, /data-testid="eraser-mode-section"/);
  assert.match(eraserPanel, /data-testid="eraser-page-clear-section"/);
  assert.match(eraserPanel, /data-testid="eraser-size-section"/);
  assert.match(eraserPanel, /data-testid="eraser-scope-section"/);
  assert.match(eraserPanel, /data-testid="eraser-document-section"/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onClearPdfPage\(\); onClose\(\); \}\}/);
  assert.match(eraserPanel, /مسح كل تعليقات الصفحة الحالية/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onClearAllPdfAnnotations\(\); onClose\(\); \}\}/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onExportAnnotatedPdf\(\); onClose\(\); \}\}/);
  assert.match(source, /max-h-\[calc\(100dvh-16px\)\][^"]*overflow-x-hidden overflow-y-auto overscroll-contain/);
  assert.match(source, /fly === 'eraser' \|\| fly === 'pen' \|\| fly === 'highlight'[\s\S]*?w-\[min\(360px,calc\(100vw-20px\)\)\]/);
  assert.match(css, /\.toolbar-popover-surface\s*\{[^}]*-webkit-overflow-scrolling:\s*touch/s);
  assert.match(css, /\.toolbar-popover-surface\s*\{[^}]*overscroll-behavior:\s*contain/s);
  assert.match(css, /\.eraser-mode-grid\s*\{[^}]*repeat\(auto-fit,\s*minmax\(min\(100%,\s*88px\),\s*1fr\)\)/s);
});

test('current-page clear remains page-scoped and undoable', async () => {
  const source = await readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8');
  assert.match(source, /Only annotations on this page will be cleared/);
  assert.match(source, /Use Undo to restore them/);
  assert.match(source, /commit\(key, \[\]\)/);
});

test('tool popovers have a visible heading without changing their dialog label', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(source, /role="dialog"\s+aria-label=\{label\}/);
  assert.match(source, /data-testid="toolbar-popover-heading"[^>]*>/);
  assert.match(source, /<h3 className="text-xs font-semibold">\{label\}<\/h3>/);
});
