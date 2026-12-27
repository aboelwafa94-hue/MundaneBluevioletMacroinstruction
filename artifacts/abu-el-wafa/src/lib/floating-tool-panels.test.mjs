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

test('drawing tool settings use a compact responsive layout without removing controls', async () => {
  const [component, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  const panel = component.slice(component.indexOf('function DrawingToolOptionsPanel'), component.indexOf('export function FloatingToolbar'));
  assert.match(panel, /className="drawing-options-panel[^"]*space-y-1 overflow-x-hidden/);
  assert.match(panel, /className="drawing-options-stack"/);
  assert.ok(panel.indexOf('data-testid="drawing-size-section"') < panel.indexOf('data-testid="drawing-color-section"'),
    'thickness and size should appear before colors');
  assert.match(panel, /flex flex-wrap items-center gap-1\.5/);
  assert.match(panel, /size-\[18px\]/);
  for (const section of ['drawing-tip-section', 'drawing-color-section', 'drawing-size-section', 'drawing-opacity-section', 'drawing-pressure-section']) {
    assert.match(panel, new RegExp(`data-testid="${section}"`));
  }
  assert.match(panel, /profile\.quickWidths\.map/);
  assert.match(panel, /pressureSensitivity/);
  assert.match(panel, /roundness/);
  assert.match(panel, /profile\.opacity/);
  assert.match(css, /\.drawing-options-panel\s*\{[^}]*scrollbar-width:\s*thin/s);
  assert.match(css, /\.drawing-options-stack\s*\{[^}]*flex-direction:\s*column[^}]*gap:\s*8px/s);
  const drawingStackRule = css.match(/\.drawing-options-stack\s*\{[^}]*\}/)?.[0] ?? '';
  assert.ok(drawingStackRule, 'drawing options should keep a dedicated responsive stack');
  assert.doesNotMatch(drawingStackRule, /grid-template-columns:\s*repeat\(2/);
  assert.match(css, /@media \(max-width:\s*520px\)[\s\S]*?\.drawing-options-panel\s*\{[^}]*width:\s*100%[^}]*max-height:\s*none/s);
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

  assert.match(eraserPanel, /w-full min-w-0 max-w-full space-y-2 overflow-x-hidden/);
  assert.match(eraserPanel, /eraser-mode-grid grid gap-1/);
  assert.match(eraserPanel, /min-h-10 min-w-0 whitespace-normal/);
  assert.match(eraserPanel, /data-testid="eraser-mode-section"/);
  assert.match(eraserPanel, /data-testid="eraser-page-clear-section"/);
  assert.match(eraserPanel, /data-testid="eraser-size-section"/);
  assert.match(eraserPanel, /data-testid="eraser-scope-section"/);
  assert.match(eraserPanel, /data-testid="eraser-document-section"/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onClearCurrentPageAnnotations\(\); onClose\(\); \}\}/);
  assert.match(eraserPanel, /مسح الكتابة على الصفحة الحالية/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onClearAllDocumentAnnotations\(\); onClose\(\); \}\}/);
  assert.match(eraserPanel, /data-testid="eraser-clear-all-document-pages"/);
  assert.match(eraserPanel, /p\.hasDocumentAnnotationRecovery/);
  assert.match(eraserPanel, /onClick=\{\(\) => \{ p\.onExportAnnotatedPdf\(\); onClose\(\); \}\}/);
  assert.match(source, /'max-h-\[min\(68dvh,440px\)\] p-2\.5'/);
  assert.match(source, /<ToolSettingsPanel asChild variant="body"/);
  assert.match(source, /\['eraser', 'pen', 'pencil', 'highlight', 'shape', 'color', 'width', 'quickColors', 'pointer'\]\.includes\(fly\)[\s\S]*?w-\[min\(320px,calc\(100vw-16px\)\)\]/);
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
  assert.match(source, /<h3 className="min-w-0 flex-1 text-xs font-semibold">\{label\}<\/h3>/);
});

test('collapsed toolbar handles stay above floating windows but yield to modal dialogs', async () => {
  const [source, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(source, /data-toolbar-collapsed="true"[\s\S]*?data-toolbar-icon-priority="true"/);
  assert.match(source, /data-toolbar-icon-priority=\{!open && \(!isMate \|\| mateRadialLevel === 0\) \? 'true' : undefined\}/);
  assert.match(css, /\[data-testid="workspace-floating-toolbar-host"\]:has\(\[data-toolbar-icon-priority="true"\]\)\s*\{\s*z-index:\s*1100/s);
  assert.match(css, /body:has\(\[role="dialog"\]\[data-state="open"\]\)[\s\S]*?z-index:\s*60 !important/s);
  assert.match(css, /body:has\(\[role="alertdialog"\]\[data-state="open"\]\)[\s\S]*?z-index:\s*60 !important/s);
});

test('opening Brush Studio closes tool settings while both surfaces keep working close buttons', async () => {
  const [source, dialog] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/components/brush-studio-dialog.tsx'), 'utf8'),
  ]);
  const panel = source.slice(source.indexOf('function DrawingToolOptionsPanel'), source.indexOf('function BrushStudioHost'));
  const host = source.slice(source.indexOf('function BrushStudioHost'), source.indexOf('function AnimatedPageCount'));
  assert.match(panel, /onClick=\{\(\) => \{ onClose\?\.\(\); p\.onOpenBrushStudio\(studioFamily\); \}\}/);
  assert.doesNotMatch(panel, /<BrushStudioDialog/);
  assert.match(source, /<BrushStudioHost p=\{p\} onCloseFlyout=\{\(\) => setFly\(null\)\} \/>/);
  assert.match(host, /onOpenChange=\{\(open\) => \{\s*if \(open\) onCloseFlyout\(\);/);
  assert.match(source, /data-testid="button-close-tool-settings"[^>]*onClick=\{onClose\}/);
  assert.match(dialog, /data-testid="button-close-brush-studio"/);
});

test('drawing tool settings open beside their trigger with a fixed header and scrolling content', async () => {
  const [source, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.equal((source.match(/toolSettings(?:\s|=)/g) ?? []).length >= 4, true,
    'main toolbar and smart dock should opt into the shared settings surface');
  assert.match(source, /radialToolSettings = \['pen', 'pencil', 'highlight', 'eraser', 'shape', 'color', 'width', 'quickColors'\]/);
  assert.match(source, /radialToolSettings\s*\?\s*cn\('radial-tool-settings-popover w-\[min\(340px,calc\(100vw-16px\)\)\]'/);
  assert.match(source, /className="tool-settings-scroll"/);
  assert.match(source, /data-testid="button-close-tool-settings"/);
  assert.match(source, /const anchorToSource = anchorToTrigger \|\| toolSettings/);
  assert.match(source, /toolSettings\s*\?\s*\(bare \? 'tool-settings-anchored-popover is-bare' : 'tool-settings-anchored-popover w-\[min\(340px,calc\(100vw-16px\)\)\]'\)/);
  assert.match(source, /style=\{anchorToSource \? anchorPosition : style\}/);
  assert.match(css, /\.tool-settings-anchored-popover\s*\{[^}]*position:\s*fixed[^}]*max-height:\s*min\(82dvh,\s*680px\)[^}]*overflow:\s*hidden/s);
  assert.match(css, /\.tool-settings-heading\s*\{[^}]*flex:\s*0\s+0\s+auto/s);
  assert.match(css, /\.tool-settings-scroll\s*\{[^}]*flex:\s*1\s+1\s+auto[^}]*overflow-y:\s*auto/s);
  assert.match(css, /\.radial-tool-settings-popover\s*\{[^}]*height:\s*min\(82dvh,\s*680px\)[^}]*max-height:\s*calc\(100dvh\s*-\s*16px\)/s);
  assert.match(source, /radialToolSettingsPosition\(\{[\s\S]*?radial:\s*toolbar[\s\S]*?viewportWidth:\s*viewport\.width[\s\S]*?viewportHeight:\s*viewport\.height/);
  assert.match(css, /\.drawing-options-color-grid\s*\{[^}]*grid-template-columns:\s*repeat\(8,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(source, /\(profileId === 'highlight' \? HIGHLIGHT_COLORS : INK_PALETTE\)\.map/);
  assert.match(source, /<CustomColorPicker value=\{profile\.color\}/);
});
