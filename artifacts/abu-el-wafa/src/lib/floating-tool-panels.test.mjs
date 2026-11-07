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

test('eraser actions remain grouped and keep their existing callbacks', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const eraserPanel = source.slice(
    source.indexOf('function EraserOptionsPanel'),
    source.indexOf('function DrawingToolOptionsPanel'),
  );

  assert.match(eraserPanel, /data-testid="eraser-mode-section"/);
  assert.match(eraserPanel, /data-testid="eraser-size-section"/);
  assert.match(eraserPanel, /data-testid="eraser-scope-section"/);
  assert.match(eraserPanel, /data-testid="eraser-document-section"/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onClearPdfPage\(\); onClose\(\); \}\}/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onClearAllPdfAnnotations\(\); onClose\(\); \}\}/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onExportAnnotatedPdf\(\); onClose\(\); \}\}/);
});

test('tool popovers have a visible heading without changing their dialog label', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(source, /role="dialog"\s+aria-label=\{label\}/);
  assert.match(source, /data-testid="toolbar-popover-heading"[^>]*>/);
  assert.match(source, /<h3 className="text-xs font-semibold">\{label\}<\/h3>/);
});
