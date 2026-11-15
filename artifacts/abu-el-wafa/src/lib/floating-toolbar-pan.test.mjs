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
  assert.match(component, /onClickCapture=\{suppressToolbarClick\}/);
});

test('Floating Bar keeps mode and presenter controls fixed outside its tool scroller', () => {
  assert.match(component, /const vertical = toolbarDockAxis\(dock\) === 'vertical'/);
  assert.match(component, /toolbar-vertical-scroll flex-col flex-nowrap/);
  assert.match(component, /const verticalRailWidth = p\.presentation\.floatingBarIconStyle === 'modern3d' \? 56 : 68/);
  assert.match(component, /verticalScroll\s*\?\s*`min\(\$\{verticalRailWidth\}px, calc\(100vw - 16px\)\)`/);
  assert.match(component, /onWheel = \(event: WheelEvent\) => \{\s*if \(verticalScroll\)/);
  assert.match(component, /toolbar-vertical-fixed-mode/);
  assert.match(component, /toolbar-fixed-controls[\s\S]*?toolbar-horizontal-fixed-mode/);
  assert.match(component, /toolbar-fixed-controls[\s\S]*?button-presenter-pointer/);
  assert.match(component, /data-testid="toolbar-scroll-viewport"[\s\S]*?onPointerDown=\{onToolbarScrollPointerDown\}/);
  assert.ok(component.indexOf('data-testid="toolbar-fixed-controls"') < component.indexOf('data-testid="toolbar-scroll-viewport'));
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-vertical-scroll \.floating-bar-palette\s*\{[^}]*grid-template-columns:\s*repeat\(2, 18px\)/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-vertical-scroll \.toolbar-compact-width\s*\{[^}]*flex-direction:\s*column/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\.toolbar-vertical-shell \.toolbar-fixed-controls \.relative\.flex\.items-center[\s\S]*?flex-direction:\s*column/s);
});

test('Floating Bar uses an overlay drag line without adding toolbar height', () => {
  assert.match(component, /barVisibleCount:\s*6/);
  assert.match(component, /data-toolbar-visible-count=\{compactScroll \? p\.presentation\.barVisibleCount : undefined\}/);
  assert.match(component, /toolbar-horizontal-fixed-grip/);
  assert.match(component, /toolbar-grip-line-horizontal/);
  assert.match(component, /const gripControl = \(positionClass: string\)/);
  assert.match(component, /width: compactDockedExpanded \? '100%' : verticalScroll\s*\?\s*`min\(\$\{verticalRailWidth\}px, calc\(100vw - 16px\)\)`\s*:\s*horizontalScroll \? 'max-content' : undefined/);
  assert.match(component, /maxWidth: compactDockedExpanded \? '100%' : horizontalScroll/);
  assert.match(settings, /data-testid="range-toolbar-visible-count"/);
  assert.match(styles, /\.toolbar-grip-line-horizontal\s*\{\s*width:\s*18px;\s*height:\s*4px;/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\.toolbar-horizontal-shell \.toolbar-floating-grip\s*\{[^}]*position:\s*absolute;[^}]*bottom:\s*-7px;[^}]*height:\s*14px;/s);
});

test('Floating Bar collapses to one draggable selected-tool icon and expands on tap', () => {
  assert.match(component, /data-testid="button-toolbar-expand"/);
  assert.match(component, /data-toolbar-selected-tool=\{selectedToolId\}/);
  assert.match(component, /data-testid="floating-bar-current-tool"/);
  assert.match(component, /collapsedFloatingBar:\s*p\.state\.style === 'compact' && p\.state\.collapsed/);
  assert.match(component, /defaultCompactTopLeft/);
  assert.doesNotMatch(component, /toolbar-collapsed-controls/);
});

test('Floating Bar auto-collapses only when it is free-floating', () => {
  assert.match(component, /testId="button-toolbar-collapse"/);
  assert.match(component, /toolbar-horizontal-fixed-collapse/);
  assert.match(component, /shouldExpandFloatingBarAfterDrop\(p\.state\.style, next\.dock\)/);
  assert.match(component, /compactFlushStyle/);
  assert.match(component, /\{dock === 'float' && <TBtn side=\{tipSide\} testId="button-toolbar-collapse"/);
  assert.match(component, /if \(p\.state\.style !== 'compact' \|\| p\.state\.collapsed\s*\|\|\s*p\.state\.dock !== 'float' \|\| !p\.presentation\.floatingBarAutoCollapse\)/);
  assert.match(component, /latest\.style === 'compact' && latest\.dock === 'float' && !latest\.hidden && !latest\.collapsed/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-horizontal-fixed-collapse\s*\{[^}]*position:\s*sticky;[^}]*right:\s*0;/s);
});

test('fullscreen top docking merges the bar without moving existing controls', () => {
  assert.match(component, /data-fullscreen-top-merged=\{fullscreenTopDocked \? 'true' : undefined\}/);
  assert.match(component, /fullscreenTopDocked = compactScroll && p\.fullscreen && dock === 'top'/);
  assert.match(component, /fullscreen-top-utility-controls/);
  assert.match(component, /button-fullscreen-toggle-pinned/);
  assert.match(component, /fullscreen-toolbar-left-reserve/);
  assert.match(component, /fullscreen-toolbar-right-reserve/);
  assert.match(styles, /data-fullscreen-top-merged="true"\]\s*\{\s*padding-left:\s*var\(--fullscreen-toolbar-left-reserve/);
});

test('docked Floating Bar fills top and bottom edges; floating mode stays compact', () => {
  assert.match(component, /compactDockedExpanded = compactDockedHorizontal && !p\.state\.collapsed && !drag/);
  assert.match(component, /data-toolbar-edge-fill=\{compactDockedExpanded \? dock : undefined\}/);
  assert.match(component, /width: compactDockedExpanded \? '100%'/);
  assert.match(component, /compactCollapsedEdge \? \{ left: '50%', right: 'auto', transform: 'translateX\(-50%\)' \}/);
  assert.match(component, /data-toolbar-flow-mode=\{dock === 'float' \|\| \(drag && compactDockedHorizontal\) \? 'floating' : 'docked'\}/);
  assert.match(styles, /data-toolbar-edge-fill\]\s*\{\s*width:\s*100%;\s*max-width:\s*100%;\s*justify-content:\s*space-between/s);
  assert.match(styles, /data-toolbar-flow-mode="floating"\]\s*\{\s*gap:\s*0;\s*padding:\s*2px 4px;/);
  assert.match(component, /const floatingWidth = edgeFilled/);
  assert.match(component, /w: floatingWidth/);
  assert.match(component, /new ResizeObserver\(clampToViewport\)/);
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
  for (const file of ['ballpoint.png', 'fountain.png', 'pencil.png', 'marker.png', 'highlighter.png', 'eraser.png', 'lasso.png', 'shape-pen.png', 'laser-pen.png']) {
    assert.match(floatingBar3DAssets, new RegExp(file.replace('.', '\\.')));
  }
  assert.match(component, /floatingBarAutoCollapse:\s*true/);
  assert.match(component, /floatingBarAutoCollapseDelay:\s*800/);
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

test('Modern 3D Floating Bar removes duplicate brush buttons and raises the active artwork', () => {
  assert.match(component, /p\.presentation\.floatingBarIconStyle === 'modern3d' \?/);
  assert.match(component, /onClick=\{\(\) => \{\s*if \(p\.tool === 'pen'\) toggle\('pen'\)/);
  assert.match(component, /p\.onBrush\(brush\); p\.onTool\('pen'\)/);
  assert.match(styles, /\.toolbar-action\[aria-pressed="true"\] \.floating-bar-3d-icon\s*\{\s*transform:\s*translateY\(-3px\) scale\(1\.14\)/);
  assert.match(styles, /data-testid="button-toolbar-style"\][\s\S]*?display:\s*none/s);
});

test('quick taps select tools; pointer capture starts only after a drag threshold', () => {
  const pointerDownStart = component.indexOf('const onToolbarScrollPointerDown =');
  const pointerMoveStart = component.indexOf('const onToolbarScrollPointerMove =');
  const pointerDownHandler = component.slice(pointerDownStart, pointerMoveStart);
  assert.ok(pointerDownStart >= 0 && pointerMoveStart > pointerDownStart);
  assert.doesNotMatch(pointerDownHandler, /setPointerCapture/);
  assert.match(component, /if \(!pan\.dragging && isDragging\) \{\s*pan\.dragging = true;\s*setToolbarPanning\(true\);\s*event\.currentTarget\.setPointerCapture\(event\.pointerId\);/);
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
