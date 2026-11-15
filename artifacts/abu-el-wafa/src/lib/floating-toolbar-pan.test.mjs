import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const component = await readFile(resolve(import.meta.dirname, '../components/floating-toolbar.tsx'), 'utf8');
const settings = await readFile(resolve(import.meta.dirname, '../components/toolbar-settings-dialog.tsx'), 'utf8');
const settingsCenter = await readFile(resolve(import.meta.dirname, '../pages/settings-center.tsx'), 'utf8');
const modern3DAssets = await readFile(resolve(import.meta.dirname, './radial-modern-3d-assets.ts'), 'utf8');
const floatingBar3DAssets = await readFile(resolve(import.meta.dirname, './floating-bar-3d-assets.ts'), 'utf8');
const styles = await readFile(resolve(import.meta.dirname, '../index.css'), 'utf8');

test('Floating Bar can pan from tool buttons on touch without turning a drag into a click', () => {
  assert.match(component, /allowInteractiveTargets:\s*true,\s*allowTouch:\s*true/);
  assert.match(component, /suppressToolbarClickRef\.current = true/);
  assert.match(component, /onClickCapture=\{compactScroll \? suppressToolbarClick : undefined\}/);
});

test('Floating Bar scrolls horizontally or vertically and keeps the active mode reachable', () => {
  assert.match(component, /const vertical = toolbarDockAxis\(dock\) === 'vertical'/);
  assert.match(component, /toolbar-vertical-scroll flex-col flex-nowrap/);
  assert.match(component, /onWheel = \(event: WheelEvent\) => \{\s*if \(verticalScroll\)/);
  assert.match(component, /toolbar-vertical-fixed-mode/);
  assert.match(component, /data-toolbar-scrollable=\{compactScroll\}/);
});

test('Floating Bar keeps its mode and move controls fixed and exposes a saved visible-count setting', () => {
  assert.match(component, /barVisibleCount:\s*6/);
  assert.match(component, /data-toolbar-visible-count=\{compactScroll \? p\.presentation\.barVisibleCount : undefined\}/);
  assert.match(component, /toolbar-horizontal-fixed-(?:grip|mode)/);
  assert.match(component, /width: horizontalScroll\s*\?\s*`min\(calc\(\$\{p\.presentation\.barVisibleCount\} \* 42px \+ 300px\)/);
  assert.match(settings, /data-testid="range-toolbar-visible-count"/);
  assert.match(styles, /\.toolbar-horizontal-scroll \.toolbar-horizontal-fixed-mode\s*\{ inset-inline-start: 48px; \}/);
});

test('Floating Bar collapses to one draggable selected-tool icon and expands on tap', () => {
  assert.match(component, /data-testid="button-toolbar-expand"/);
  assert.match(component, /data-toolbar-selected-tool=\{selectedToolId\}/);
  assert.match(component, /data-testid="floating-bar-current-tool"/);
  assert.match(component, /collapsedFloatingBar:\s*p\.state\.style === 'compact' && p\.state\.collapsed/);
  assert.match(component, /defaultCompactTopLeft/);
  assert.doesNotMatch(component, /toolbar-collapsed-controls/);
});

test('Floating Bar expands when docked and exposes collapse only while floating', () => {
  assert.match(component, /testId="button-toolbar-collapse"/);
  assert.match(component, /toolbar-horizontal-fixed-collapse/);
  assert.match(component, /shouldExpandFloatingBarAfterDrop\(p\.state\.style, next\.dock\)/);
  assert.match(component, /compactFlushStyle/);
  assert.match(component, /\{dock === 'float' && <TBtn side=\{tipSide\} testId="button-toolbar-collapse"/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-horizontal-fixed-collapse\s*\{[^}]*position:\s*sticky;[^}]*right:\s*0;/s);
});

test('Floating Bar ordering stays independent from radial ordering', () => {
  assert.match(component, /floatingBarOrder:\s*\['pen', 'text', 'highlight', 'eraser', 'select', 'shapes', 'teacherTools'\]/);
  assert.match(component, /const barOrder = p\.presentation\.floatingBarOrder/);
  assert.match(settingsCenter, /const activeToolbarOrder = toolbar\.style === 'compact'\s*\? toolbarPresentation\.floatingBarOrder : toolbarPresentation\.order/);
  assert.match(settingsCenter, /updateToolbarPresentation\(toolbar\.style === 'compact' \? \{ floatingBarOrder: order \} : \{ order \}\)/);
  assert.match(settingsCenter, /button-floating-bar-restore-tools/);
});

test('Floating Bar has independent 3D artwork, collapse timing, and adjustment controls', () => {
  assert.match(component, /floatingBarTheme:\s*'light'/);
  assert.match(component, /floatingBarIconStyle:\s*'modern3d'/);
  assert.match(component, /floatingBarOpacity:\s*92/);
  assert.match(component, /floatingBar3DIconUrl\(id\)/);
  for (const file of ['pen.png', 'fountain.png', 'pencil.png', 'marker.png', 'highlighter.png', 'eraser.png']) {
    assert.match(floatingBar3DAssets, new RegExp(file.replace('.', '\\.')));
  }
  assert.match(component, /floatingBarAutoCollapse:\s*true/);
  assert.match(component, /floatingBarAutoCollapseDelay:\s*800/);
  assert.match(component, /p\.state\.dock !== 'float'/);
  assert.match(component, /latest\.dock === 'float' && !latest\.hidden/);
  assert.match(component, /const toolSelectionSignature = `\$\{p\.tool\}:\$\{p\.brush\}:\$\{p\.shape\}:\$\{p\.teacherToolsActive\}`/);
  assert.doesNotMatch(floatingBar3DAssets, /floating-bar-reference/);
  assert.match(settings, /checkbox-floating-bar-auto-collapse/);
  assert.match(settings, /range-floating-bar-auto-collapse-delay/);
  assert.match(settingsCenter, /id="floating-bar-settings"/);
  assert.match(settingsCenter, /select-floating-bar-icon-style/);
  assert.match(settingsCenter, /range-floating-bar-opacity/);
  assert.match(settingsCenter, /range-floating-bar-icon-size/);
  assert.match(settingsCenter, /range-floating-bar-visible-count/);
  assert.match(settingsCenter, /button-floating-bar-restore-tools/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule/);
});

test('every Modern 3D artwork used by Floating Bar resolves to a bundled asset', () => {
  const assetIds = new Set([...modern3DAssets.matchAll(/^\s*(?:'([^']+)'|([A-Za-z][\w-]*)):\s*'/gm)]
    .map(([, quoted, plain]) => quoted ?? plain));
  const floatingBarIconIds = [
    'input-mode-write', 'input-mode-scroll', 'pointer', 'select', 'pen', 'pencil', 'marker', 'fountain',
    'highlight', 'eraser', 'shapes', 'text', 'teacher-tools', 'line', 'shape-arrow', 'rect', 'ellipse', 'circle', 'angle',
  ];
  for (const id of floatingBarIconIds) assert.ok(assetIds.has(id), `missing locally bundled 3D artwork mapping for ${id}`);
});

test('uploaded transparent tool art is split cleanly and mapped to existing actions', async () => {
  const uploadedFiles = [
    'ballpoint.png', 'eraser.png', 'fountain.png', 'highlighter.png', 'laser-pen.png',
    'lasso.png', 'masking-tape.png', 'pencil.png', 'shape-pen.png',
  ];
  for (const file of uploadedFiles) {
    const png = await readFile(resolve(import.meta.dirname, `../assets/floating-bar-uploaded-tools/${file}`));
    assert.equal(png.readUInt32BE(16), 256, `${file} width`);
    assert.equal(png.readUInt32BE(20), 256, `${file} height`);
    assert.equal(png[25], 6, `${file} must retain an RGBA alpha channel`);
  }

  assert.match(floatingBar3DAssets, /pen:\s*ballpointUrl/);
  assert.match(floatingBar3DAssets, /pencil:\s*pencilUrl/);
  assert.match(floatingBar3DAssets, /fountain:\s*fountainUrl/);
  assert.match(floatingBar3DAssets, /highlight:\s*highlighterUrl/);
  assert.match(floatingBar3DAssets, /eraser:\s*eraserUrl/);
  assert.match(floatingBar3DAssets, /select:\s*lassoUrl/);
  assert.match(floatingBar3DAssets, /shapes:\s*shapePenUrl/);
  assert.match(floatingBar3DAssets, /pointer:\s*laserPenUrl/);
  assert.match(floatingBar3DAssets, /masking-tape cutout has no matching action/);
});
