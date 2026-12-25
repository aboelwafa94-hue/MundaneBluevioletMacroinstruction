import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const component = await readFile(resolve(import.meta.dirname, '../components/floating-toolbar.tsx'), 'utf8');
const settings = await readFile(resolve(import.meta.dirname, '../components/toolbar-settings-dialog.tsx'), 'utf8');
const settingsCenter = await readFile(resolve(import.meta.dirname, '../pages/settings-center.tsx'), 'utf8');
const workspace = await readFile(resolve(import.meta.dirname, '../pages/workspace.tsx'), 'utf8');
const modern3DAssets = await readFile(resolve(import.meta.dirname, './radial-modern-3d-assets.ts'), 'utf8');
const floatingBar3DAssets = await readFile(resolve(import.meta.dirname, './floating-bar-3d-assets.ts'), 'utf8');
const styles = await readFile(resolve(import.meta.dirname, '../index.css'), 'utf8');

test('Floating Bar uses one captured pointer-pan path for both scroll directions', () => {
  assert.match(component, /allowInteractiveTargets:\s*true,\s*allowTouch:\s*true/);
  assert.match(component, /event\.currentTarget\.setPointerCapture\(event\.pointerId\)/);
  assert.doesNotMatch(component, /viewport\.setPointerCapture\(event\.pointerId\)/);
  assert.match(styles, /\.toolbar-surface\.toolbar-pan-gesture-surface\s*\{[^}]*touch-action:\s*none/s);
  assert.match(component, /suppressToolbarClickRef\.current = true/);
  assert.match(component, /onClickCapture=\{suppressToolbarClick\}/);
  assert.match(component, /const startToolbarMomentum = \(viewport: HTMLDivElement, axis: 'x' \| 'y', initialVelocity: number\)/);
  assert.match(component, /event\.type === 'pointerup'[\s\S]*?pan\.pointerType === 'touch'[\s\S]*?startToolbarMomentum\(viewport, pan\.axis, pan\.velocityPxPerMs\)/);
  assert.match(component, /toolbarMomentumFrameRef\.current = window\.requestAnimationFrame\(tick\)/);
});

test('toolbar dragging paints at animation-frame rate without rerendering for every pointer event', () => {
  const moveHandler = component.slice(component.indexOf('const onGripMove ='), component.indexOf('const onGripUp ='));
  assert.match(moveHandler, /window\.requestAnimationFrame/);
  assert.match(moveHandler, /root\.style\.left = `\$\{latest\.x\}px`/);
  assert.match(moveHandler, /root\.style\.top = `\$\{latest\.y\}px`/);
  assert.doesNotMatch(moveHandler, /setDrag\(/);
  assert.match(component, /window\.cancelAnimationFrame\(dragFrameRef\.current\)/);
  assert.doesNotMatch(component, /onPointerMove=\{onGripMove\}/);
});

test('Shape library keeps wheel, pen, and touch scrolling with a narrow quiet scrollbar', () => {
  assert.match(component, /shape-picker-scroll max-h-\[min\(56dvh,24rem\)\][^"]*overflow-y-auto overscroll-contain/);
  assert.match(styles, /\.shape-picker-scroll\s*\{[^}]*scrollbar-width:\s*thin/s);
  assert.match(styles, /\.shape-picker-scroll::-webkit-scrollbar\s*\{\s*width:\s*4px;\s*height:\s*4px;/);
  assert.match(styles, /\.shape-picker-scroll::-webkit-scrollbar-button\s*\{\s*display:\s*none;/);
});

test('Floating Bar keeps mode and presenter controls fixed outside its tool scroller', () => {
  assert.match(component, /const vertical = toolbarDockAxis\(dock\) === 'vertical'/);
  assert.match(component, /toolbar-vertical-scroll flex-col flex-nowrap/);
  assert.match(component, /const verticalRailWidth = p\.presentation\.floatingBarIconStyle === 'modern3d' \? 56 : 68/);
  assert.match(component, /const sideDockRailWidth = p\.presentation\.floatingBarIconStyle === 'modern3d' \? 52 : 64/);
  assert.match(component, /const effectiveVerticalRailWidth = verticalSideDocked \? sideDockRailWidth : verticalRailWidth/);
  assert.match(component, /verticalScroll\s*\?\s*`min\(\$\{effectiveVerticalRailWidth\}px, calc\(100vw - 16px\)\)`/);
  assert.match(component, /onWheel = \(event: WheelEvent\) => \{\s*if \(verticalScroll\)/);
  assert.match(component, /toolbar-vertical-fixed-mode/);
  assert.match(component, /toolbar-fixed-controls[\s\S]*?toolbar-horizontal-fixed-mode/);
  assert.match(component, /toolbar-fixed-controls[\s\S]*?button-presenter-pointer/);
  assert.match(component, /data-testid="floating-bar-surface"[\s\S]*?onPointerDown=\{onToolbarScrollPointerDown\}/);
  const fixedControlsStart = component.indexOf('data-testid="toolbar-fixed-controls"');
  const viewportStart = component.indexOf('data-testid="toolbar-scroll-viewport"', fixedControlsStart);
  assert.ok(fixedControlsStart >= 0 && viewportStart > fixedControlsStart);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-vertical-scroll \.floating-bar-palette\s*\{[^}]*grid-template-columns:\s*repeat\(1, 18px\)/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-vertical-scroll\s*\{[^}]*padding-block:\s*6px;/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-horizontal-scroll \.floating-bar-palette\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*nowrap;/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-vertical-scroll \.toolbar-compact-width\s*\{[^}]*flex-direction:\s*column/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\.toolbar-vertical-shell \.toolbar-fixed-controls \.relative\.flex\.items-center[\s\S]*?flex-direction:\s*column/s);
  assert.doesNotMatch(component.slice(fixedControlsStart, viewportStart), /verticalScroll && gripControl/);
  assert.match(component, /\{verticalScroll && gripControl\('toolbar-vertical-fixed-grip'\)\}/);
});

test('side docks extend to the edge and inset tools between corner controls', () => {
  assert.match(component, /const verticalSideDocked = verticalScroll && !drag && \(dock === 'left' \|\| dock === 'right'\)/);
  assert.match(component, /verticalSideDocked\s*\?\s*\{\s*top: 0,\s*bottom: 0,\s*transform: 'none'\s*\}/);
  assert.match(component, /data-side-docked-merged=\{verticalSideDocked \? dock : undefined\}/);
  assert.match(component, /const bounds = root\.getBoundingClientRect\(\)/);
  assert.match(component, /'\[data-testid=\"fullscreen-top-utility-controls\"\]'/);
  assert.match(component, /'\[data-testid=\"fullscreen-reader-controls\"\]'/);
  assert.match(component, /Math\.max\(72, \.\.\.topRects\.map\(\(rect\) => rect\.bottom - bounds\.top \+ 16\)\)/);
  assert.match(component, /Math\.max\(72, \.\.\.bottomRects\.map\(\(rect\) => bounds\.bottom - rect\.top \+ 16\)\)/);
  assert.match(component, /height: verticalSideDocked\s*\?\s*'calc\(100% - var\(--toolbar-side-top-reserve, 72px\) - var\(--toolbar-side-bottom-reserve, 72px\)\)'/);
  assert.match(component, /marginTop: verticalSideDocked \? 'var\(--toolbar-side-top-reserve, 72px\)'/);
  assert.match(component, /marginBottom: verticalSideDocked \? 'var\(--toolbar-side-bottom-reserve, 72px\)'/);
  assert.match(component, /root\.style\.setProperty\('--floating-bar-side-width', p\.presentation\.floatingBarIconStyle === 'modern3d' \? '52px' : '64px'\)/);
  assert.match(component, /data-toolbar-paper-dock=\{paperDocked \? 'true' : undefined\}/);
  assert.match(component, /paddingInline: verticalSideDocked \? 6 : undefined/);
  assert.match(component, /maxHeight: verticalScroll\s*\?\s*verticalSideDocked \? '100%' : `min/);
  assert.match(styles, /html\[data-floating-bar-side="left"\]::before,[\s\S]*?position:\s*fixed;[^}]*top:\s*0;[^}]*bottom:\s*0;[^}]*width:\s*var\(--floating-bar-side-width, 64px\);/s);
  assert.match(styles, /html\[data-floating-bar-side="left"\]::before\s*\{[^}]*left:\s*0;[^}]*border-right:\s*1px solid/s);
  assert.match(styles, /html\[data-floating-bar-side="right"\]::before\s*\{[^}]*right:\s*0;[^}]*border-left:\s*1px solid/s);
  assert.match(styles, /\.floating-toolbar-root\[data-side-docked-merged="left"\],\s*\.floating-toolbar-root\[data-side-docked-merged="right"\]\s*\{[^}]*pointer-events:\s*none;/s);
  assert.match(styles, /\.floating-toolbar-root\[data-side-docked-merged="left"\] \.toolbar-surface,[\s\S]*?background:\s*transparent !important;[^}]*pointer-events:\s*auto;/s);
  assert.match(styles, /\.floating-toolbar-root\[data-side-docked-merged="left"\] \.toolbar-floating-grip,[\s\S]*?pointer-events:\s*auto;/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-paper-dock="true"\]\s*\{[^}]*background:\s*hsl\(0 0% 100% \/ \.98\)/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-paper-dock="true"\] \.toolbar-action\s*\{[^}]*color:\s*hsl\(220 30% 28%\)/s);
});

test('bottom dock matches the top dock: full-width background with an inset tool lane', () => {
  assert.match(component, /const bottomDockedExpanded = compactScroll && dock === 'bottom' && !p\.state\.collapsed && !drag/);
  assert.match(component, /querySelector<HTMLElement>\('\[data-testid="fullscreen-reader-controls"\]'\)/);
  assert.match(component, /querySelector<HTMLElement>\('\[data-testid="fullscreen-page-counter"\]'\)/);
  assert.match(component, /Math\.max\(72, leftRect\.right - bounds\.left \+ 16\)/);
  assert.match(component, /Math\.max\(72, bounds\.right - rightRect\.left \+ 16\)/);
  assert.match(component, /const leftControls = document\.querySelector<HTMLElement>\('\[data-testid="fullscreen-reader-controls"\]'\)/);
  assert.match(component, /const rightControls = document\.querySelector<HTMLElement>\('\[data-testid="fullscreen-page-counter"\]'\)/);
  assert.match(component, /const bounds = rootRef\.current\?\.getBoundingClientRect\(\) \?\? surface\.getBoundingClientRect\(\)/);
  assert.match(component, /compactDockedExpanded \? '100%'/);
  assert.match(component, /data-bottom-docked-merged=\{bottomDockedExpanded \? 'true' : undefined\}/);
  assert.match(component, /bottomDockedExpanded\s*\?\s*'calc\(100% - var\(--fullscreen-toolbar-left-reserve, 72px\) - var\(--fullscreen-toolbar-right-reserve, 72px\)\)'/);
  assert.match(component, /marginLeft:\s*bottomDockedExpanded \? 'var\(--fullscreen-toolbar-left-reserve, 72px\)'/);
  assert.match(component, /marginRight:\s*bottomDockedExpanded \? 'var\(--fullscreen-toolbar-right-reserve, 72px\)'/);
  assert.match(component, /data-toolbar-bottom-safe-insets=\{bottomDockedExpanded \? 'true' : undefined\}/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-edge-fill\]\s*\{[^}]*width:\s*100%;/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-bottom-safe-insets="true"\] \.toolbar-tools-viewport:not\(\.toolbar-vertical-scroll\)\s*\{[^}]*flex:\s*1 1 0px;/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-paper-dock="true"\]\[data-toolbar-edge-fill="bottom"\]\s*\{[^}]*border-top:\s*0 !important;[^}]*border-radius:\s*0 !important;[^}]*box-shadow:\s*none !important;/s);
  assert.match(styles, /\.floating-toolbar-root\[data-bottom-docked-merged="true"\]::before\s*\{[^}]*inset:\s*0;[^}]*background:\s*hsl\(0 0% 100% \/ \.98\);/s);
  assert.match(styles, /\.floating-toolbar-root\[data-bottom-docked-merged="true"\] \.toolbar-surface\s*\{[^}]*background:\s*transparent !important;[^}]*pointer-events:\s*auto;/s);
  assert.doesNotMatch(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-edge-fill="bottom"\] \.toolbar-grip-line-horizontal\s*\{\s*opacity:\s*0;/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\.toolbar-horizontal-shell\[data-toolbar-dock="bottom"\] \.toolbar-floating-grip\s*\{[^}]*top:\s*-42px;[^}]*height:\s*42px;[^}]*place-items:\s*end center;/s);
});

test('edge-docked toolbar removes the dark seam against the PDF page', () => {
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-edge-fill="top"\]\s*\{[^}]*border-bottom:\s*0 !important;[^}]*box-shadow:\s*none !important;/s);
  assert.match(styles, /\.floating-toolbar-root\[data-top-docked-merged="true"\]::before\s*\{[^}]*border-bottom:\s*0;[^}]*box-shadow:\s*none;/s);
  assert.match(styles, /\[data-testid="workspace-scroll"\]:is\([\s\S]*?\[data-toolbar-inset-bottom\][\s\S]*?\) \[data-document-kind="pdf"\]\[data-current-page="true"\]\s*\{\s*box-shadow:\s*none !important;/s);
});

test('Floating Bar uses an overlay drag line without adding toolbar height', () => {
  assert.match(component, /barVisibleCount:\s*8/);
  assert.match(component, /const updatedBarVisibleCount = value\?\.barVisibleCountRevision === 2\s*\?\s*storedBarVisibleCount\s*:\s*storedBarVisibleCount === 6 \? 8\s*:\s*storedBarVisibleCount === 10 \? 12/);
  assert.match(component, /barVisibleCount: Math\.max\(3, Math\.min\(12, updatedBarVisibleCount\)\)/);
  assert.match(component, /barVisibleCountRevision: 0/);
  assert.match(component, /barVisibleCountRevision: 2/);
  assert.match(component, /data-toolbar-visible-count=\{compactScroll \? p\.presentation\.barVisibleCount : undefined\}/);
  assert.match(component, /toolbar-horizontal-fixed-grip/);
  assert.match(component, /toolbar-grip-line-horizontal/);
  assert.match(component, /const gripControl = \(positionClass: string\)/);
  assert.match(component, /width: topDockedMerged\s*\?\s*'calc\(100% - var\(--fullscreen-toolbar-left-reserve, 0px\) - var\(--fullscreen-toolbar-right-reserve, 0px\)\)'/);
  assert.match(component, /maxWidth: compactDockedExpanded \? '100%' : horizontalScroll/);
  assert.match(settingsCenter, /value=\{toolbarPresentation\.barVisibleCount\} min=\{3\} max=\{12\}/);
  assert.match(settings, /data-testid="range-toolbar-visible-count"/);
  assert.match(styles, /\.toolbar-grip-line-horizontal\s*\{\s*width:\s*30px;\s*height:\s*5px;/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\.toolbar-horizontal-shell \.toolbar-floating-grip\s*\{[^}]*position:\s*absolute;[^}]*bottom:\s*-30px;[^}]*width:\s*56px;[^}]*height:\s*30px;/s);
  assert.match(component, /boundsHeight: r\.height \+ \(horizontalScroll && !p\.state\.collapsed \? 30 : 0\)/);
  assert.match(component, /toolbarHeight: rect\.height \+ \(horizontalScroll && !state\.collapsed && state\.dock === 'float' \? 30 : 0\)/);
  assert.match(styles, /left:\s*50%;\s*bottom:\s*-30px;[^}]*place-items:\s*start center;/s);
  assert.match(styles, /data-toolbar-dock="bottom"\] \.toolbar-floating-grip\s*\{[^}]*top:\s*-42px;[^}]*height:\s*42px;[^}]*place-items:\s*end center;/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\.toolbar-vertical-shell \.toolbar-floating-grip\s*\{[^}]*position:\s*absolute;[^}]*top:\s*50%;[^}]*width:\s*30px;[^}]*height:\s*56px;/s);
  assert.match(styles, /data-toolbar-dock="left"\] \.toolbar-floating-grip\s*\{\s*left:\s*100%;\s*right:\s*auto;/);
  assert.match(styles, /data-toolbar-dock="right"\] \.toolbar-floating-grip\s*\{\s*right:\s*100%;\s*left:\s*auto;/);
  assert.match(styles, /data-toolbar-dock="left"\] \.toolbar-grip-line-vertical\s*\{\s*justify-self:\s*left;/);
  assert.match(styles, /data-toolbar-dock="right"\] \.toolbar-grip-line-vertical\s*\{\s*justify-self:\s*right;/);
  assert.match(styles, /\.toolbar-grip-line-vertical\s*\{\s*width:\s*5px;\s*height:\s*30px;/);
});

test('full-width dock drag maps the grip point to the floating bar width', () => {
  assert.match(component, /const edgeBounds = edgeFilled \? surface\?\.getBoundingClientRect\(\) \?\? r : r/);
  assert.match(component, /mapToolbarDragOffset\(pointerOffsetX, edgeBounds\.width, floatingWidth\)/);
});

test('edge-docked drag corrects its anchor to the measured floating width before paint', () => {
  assert.match(component, /edgeFilled: boolean; edgePointerOffsetX: number; edgeSourceWidth: number; lastPointerX: number; lastPointerY: number/);
  assert.match(component, /const measured = root\.getBoundingClientRect\(\)/);
  assert.match(component, /d\.w = measured\.width/);
  assert.match(component, /d\.ox = mapToolbarDragOffset\(d\.edgePointerOffsetX, d\.edgeSourceWidth, measured\.width\)/);
  assert.match(component, /d\.x = Math\.max\(minX, Math\.min\(maxX, d\.lastPointerX - d\.px - d\.ox\)\)/);
  assert.match(component, /root\.style\.left = `\$\{d\.x\}px`/);
});

test('Floating Bar collapses to one draggable selected-tool icon and expands on tap', () => {
  assert.match(component, /data-testid="button-toolbar-expand"/);
  assert.match(component, /data-toolbar-selected-tool=\{selectedToolId\}/);
  assert.match(component, /data-testid="floating-bar-current-tool"/);
  assert.match(component, /collapsedFloatingBar:\s*p\.state\.style === 'compact' && p\.state\.collapsed/);
  assert.match(component, /const compactDockedHorizontal = compactScroll && \(dock === 'top' \|\| dock === 'bottom'\)/);
  assert.doesNotMatch(component, /toolbar-collapsed-controls/);
});

test('collapsed Floating Bar shows the selected pen tip and its color/width sample', () => {
  assert.match(component, /const barPenIconId = drawingTipIconId\(p\.brush\)/);
  assert.match(component, /data-selected-brush=\{p\.tool === 'pen' \|\| p\.tool === 'pencil' \? p\.brush : undefined\}/);
  assert.match(component, /data-testid="floating-bar-current-tool-sample"/);
  assert.match(component, /backgroundColor: p\.penColor,[\s\S]*?Math\.min\(5, p\.preciseWidth\)/);
  assert.match(floatingBar3DAssets, /case 'felt-tip':[\s\S]*?case 'brush':[\s\S]*?return brush/);
  assert.match(styles, /\.floating-bar-current-tool-sample\s*\{[^}]*position:\s*absolute;[^}]*width:\s*22px;[^}]*border-radius:\s*999px;/s);
  assert.match(styles, /\.floating-bar-collapsed-trigger \.floating-bar-3d-icon\s*\{[^}]*width:\s*38px;[^}]*height:\s*38px;/s);
});

test('normal-view Floating Bar stays expanded; fullscreen may auto-collapse when floating', () => {
  assert.match(component, /testId="button-toolbar-collapse"/);
  assert.match(component, /toolbar-horizontal-fixed-collapse/);
  assert.match(component, /shouldExpandFloatingBarAfterDrop\(p\.state\.style, next\.dock\)/);
  assert.match(component, /compactFlushStyle/);
  assert.match(component, /\{dock === 'float' && <TBtn side=\{tipSide\} testId="button-toolbar-collapse"/);
  assert.match(component, /if \(p\.state\.style !== 'compact' \|\| p\.state\.collapsed \|\| !p\.fullscreen\s*\|\|\s*p\.state\.dock !== 'float' \|\| !p\.presentation\.floatingBarAutoCollapse\)/);
  assert.match(component, /p\.fullscreen && latest\.style === 'compact' && latest\.dock === 'float' && !latest\.hidden && !latest\.collapsed/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-horizontal-fixed-collapse\s*\{[^}]*position:\s*sticky;[^}]*right:\s*0;/s);
  assert.match(styles, /\[dir="rtl"\] \.toolbar-surface\.floating-bar-capsule \.toolbar-horizontal-fixed-collapse\s*\{[^}]*left:\s*0;[^}]*right:\s*auto;[^}]*box-shadow:\s*8px 0/s);
  assert.match(styles, /\[dir="rtl"\] \.toolbar-surface\.floating-bar-capsule\[data-toolbar-theme="dark"\] \.toolbar-horizontal-fixed-collapse\s*\{[^}]*box-shadow:\s*8px 0/s);
});

test('top docking shares a centered scroll lane in fullscreen and normal mode', () => {
  assert.match(component, /const topDockedMerged = topDockedExpanded/);
  assert.match(component, /data-top-docked-merged=\{topDockedMerged \? 'true' : undefined\}/);
  assert.match(component, /data-fullscreen-top-merged=\{fullscreenTopDocked \? 'true' : undefined\}/);
  assert.match(component, /data-shared-pane-top-merged=\{sharedPaneNormalTopDocked \? 'true' : undefined\}/);
  assert.match(component, /fullscreenTopDocked = topDockedMerged && p\.fullscreen/);
  assert.match(component, /sharedPaneNormalTopDocked = p\.sharedPaneLayout && !p\.fullscreen/);
  assert.match(component, /mainToolbars = !p\.fullscreen[\s\S]*document\.querySelectorAll<HTMLElement>\('\[data-testid="main-document-toolbar"\]'\)/);
  assert.match(component, /p\.fullscreen \|\| sharedPaneNormalTopDocked \? 208 : 0/);
  assert.match(component, /p\.fullscreen \|\| sharedPaneNormalTopDocked \? 144 : 0/);
  assert.match(component, /top: 0, bottom: 'auto'/);
  assert.match(component, /const topDockedExpanded = compactScroll && dock === 'top' && !p\.state\.collapsed && !drag/);
  assert.match(component, /observeSize\(rootRef\.current\)/);
  assert.match(component, /const bounds = \(p\.fullscreen \? surface : rootRef\.current\)\?\.getBoundingClientRect\(\)\s*\?\?\s*surface\.getBoundingClientRect\(\)/);
  assert.match(component, /const compactDockedHorizontal = compactScroll && \(dock === 'top' \|\| dock === 'bottom'\)/);
  assert.match(component, /data-toolbar-top-safe-insets=\{topDockedExpanded \? 'true' : undefined\}/);
  assert.match(component, /fullscreen-top-utility-controls/);
  assert.match(component, /fullscreen-right-utility-controls/);
  assert.match(component, /p\.fullscreen \? document\.querySelector<HTMLElement>\('\[data-testid="fullscreen-right-utility-controls"\]'\)/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-edge-fill="top"\]\s*\{[^}]*border-radius:\s*0 !important;/s);
  assert.match(styles, /\.floating-toolbar-root\[data-top-docked-merged="true"\]::before\s*\{[^}]*border-radius:\s*0;/s);
  assert.match(component, /normalFullscreenToggle = !p\.fullscreen[\s\S]*button-workspace-fullscreen-toggle/);
  assert.match(component, /observeSize\(normalFullscreenToggle\)/);
  assert.doesNotMatch(component, /!p\.fullscreen \? document\.querySelector<HTMLElement>\('\[data-testid="button-fullscreen-toggle-pinned"\]'\)/);
  assert.match(component, /button-workspace-fullscreen-toggle/);
  assert.match(component, /button-header-fullscreen/);
  assert.match(component, /const requestedRightReserve = rightRects\.reduce/);
  assert.match(component, /const mainToolbars = !p\.fullscreen[\s\S]*document\.querySelectorAll<HTMLElement>\('\[data-testid="main-document-toolbar"\]'\)/);
  assert.match(component, /mainToolbarControls\(\)\.map\(\(element\) => element\.getBoundingClientRect\(\)\)/);
  assert.match(component, /const mainToolbarFixedGroups = \(\) => mainToolbars\.flatMap/);
  assert.match(component, /mainToolbarGroupRects[\s\S]*filter\(\(rect\) => rect\.left \+ rect\.width \/ 2 < centerX\)/);
  assert.match(component, /document\.querySelector<HTMLElement>\('\[data-testid="button-header-fullscreen"\]'\)/);
  assert.match(component, /const overlapsToolbarBand = \(rect: DOMRect\)[\s\S]*?rect\.bottom > toolbarBand\.top && rect\.top < toolbarBand\.bottom/);
  assert.match(component, /const mainToolbarToggleRect = mainToolbarToggle\?\.getAttribute\('aria-expanded'\) === 'false'[\s\S]*?mainToolbarToggle\.getBoundingClientRect\(\)/);
  assert.match(component, /\.\.\.\(mainToolbarToggleRect \? \[\{ rect: mainToolbarToggleRect, minimum: 0 \}\] : \[\]\)/);
  assert.match(component, /mainToolbarControls\(\)\.map\(\(element\) => element\.getBoundingClientRect\(\)\)\s*\.filter\(overlapsToolbarBand\)/);
  assert.match(component, /rightControls\.map\(\(element\) => element\.getBoundingClientRect\(\)\)\.filter\(overlapsToolbarBand\)/);
  assert.match(component, /fullscreen-toolbar-left-reserve/);
  assert.match(component, /fullscreen-toolbar-right-reserve/);
  assert.match(component, /const leftReserve = Math\.ceil\(Math\.min\(bounds\.width, requestedLeftReserve\)\)/);
  assert.match(component, /const rightReserve = Math\.ceil\(Math\.min\(bounds\.width, requestedRightReserve\)\)/);
  assert.doesNotMatch(component, /insetScale|maxReserve = Math\.max/);
  assert.match(component, /topDockedMerged\s*\?\s*'calc\(100% - var\(--fullscreen-toolbar-left-reserve, 0px\) - var\(--fullscreen-toolbar-right-reserve, 0px\)\)'/);
  assert.match(styles, /data-toolbar-top-safe-insets="true"\]:not\(\[data-top-docked-merged="true"\]\)\s*\{[^}]*padding-left:\s*var\(--fullscreen-toolbar-left-reserve, 0px\);[^}]*padding-right:\s*var\(--fullscreen-toolbar-right-reserve, 144px\)/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-top-docked-merged="true"\]\s*\{[^}]*--fullscreen-toolbar-left-reserve:\s*0px;[^}]*--fullscreen-toolbar-right-reserve:\s*0px;[^}]*margin-left:\s*var\(--fullscreen-toolbar-left-reserve, 0px\);[^}]*margin-right:\s*var\(--fullscreen-toolbar-right-reserve, 0px\);/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-fullscreen-top-merged="true"\]\s*\{[^}]*--fullscreen-toolbar-left-reserve:\s*208px;[^}]*--fullscreen-toolbar-right-reserve:\s*144px;/s);
  assert.doesNotMatch(styles, /:root:has\(\[data-testid="button-toggle-main-toolbar"\]\[aria-expanded="false"\]\)[\s\S]*data-top-docked-merged="true"[\s\S]*--fullscreen-toolbar-left-reserve:\s*56px/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule \.toolbar-tools-viewport\s*\{[^}]*flex:\s*1 1 auto;[^}]*min-width:\s*0;/s);
  assert.match(styles, /\.floating-toolbar-root\[data-top-docked-merged="true"\]::before\s*\{[^}]*pointer-events:\s*none;/s);
  assert.match(styles, /\.floating-toolbar-root\[data-top-docked-merged="true"\]\s*\{[^}]*pointer-events:\s*none;/s);
  assert.match(styles, /\.floating-toolbar-root\[data-top-docked-merged="true"\] \.toolbar-surface\s*\{[^}]*pointer-events:\s*auto;/s);
  assert.match(styles, /\.toolbar-tools-viewport:not\(\.toolbar-vertical-scroll\)\s*\{[^}]*justify-content:\s*safe center;/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule:not\(\.toolbar-vertical-shell\) \.toolbar-tools-viewport\s*\{[^}]*flex:\s*0 1 auto;/s);
});

test('top docking remeasures late-mounted controls and clips scrolling between them', () => {
  assert.match(component, /const portalHost = rootRef\.current\?\.parentElement \?\? surface\.parentElement \?\? document\.body/);
  assert.match(component, /const fullscreenLeftControls = p\.fullscreen\s*\?\s*document\.querySelector/);
  assert.match(component, /const rightControls = \[/);
  assert.match(component, /const observeSize = \(element: HTMLElement \| null \| undefined\)/);
   assert.match(component, /\}, p\.fullscreen \|\| sharedPaneNormalTopDocked \? 208 : 0\)/);
   assert.match(component, /: reserve, p\.fullscreen \|\| sharedPaneNormalTopDocked \? 144 : 0\)/);
  assert.match(component, /new MutationObserver\(updateInsets\)/);
  assert.match(component, /mutations\?\.observe\(portalHost, \{ childList: true, subtree: true \}\)/);
  assert.match(component, /scheduleUpdateInsets = \(\) => \{\s*cancelAnimationFrame\(settledFrame\);\s*settledFrame = requestAnimationFrame\(updateInsets\);\s*\}/);
  assert.match(component, /observeToolbarPositionTransitions\(root, scheduleUpdateInsets\)/);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-toolbar-top-safe-insets="true"\] \.toolbar-tools-viewport:not\(\.toolbar-vertical-scroll\)\s*\{[^}]*width:\s*0;[^}]*flex:\s*1 1 0px;/s);
});

test('docked Floating Bar fills top and bottom edges; floating mode stays compact', () => {
  assert.match(component, /compactDockedExpanded = compactDockedHorizontal && !p\.state\.collapsed && !drag/);
  assert.match(component, /data-toolbar-edge-fill=\{compactDockedExpanded \? dock : undefined\}/);
  assert.match(component, /width: topDockedMerged\s*\?[^:]+:\s*bottomDockedExpanded\s*\?[^:]+:\s*compactDockedExpanded \? '100%'/);
  assert.match(component, /compactCollapsedEdge \? \{ left: '50%', right: 'auto', transform: 'translateX\(-50%\)' \}/);
  assert.match(component, /data-toolbar-flow-mode=\{dock === 'float' \|\| \(drag && compactDockedHorizontal\) \? 'floating' : 'docked'\}/);
  assert.match(styles, /data-toolbar-edge-fill\]\s*\{\s*width:\s*100%;\s*max-width:\s*100%;\s*justify-content:\s*center/s);
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule:not\(\.toolbar-vertical-shell\)\s*\{\s*justify-content:\s*center;/s);
  assert.match(styles, /data-toolbar-flow-mode="floating"\]\s*\{\s*gap:\s*0;\s*padding:\s*2px 4px;/);
  assert.match(component, /const floatingWidth = edgeFilled/);
  assert.match(component, /w: floatingWidth/);
  assert.match(component, /new ResizeObserver\(clampToViewport\)/);
  assert.doesNotMatch(component, /observer\.observe\(element\);\s*if \(element\.offsetParent instanceof HTMLElement\)/);
  assert.match(component, /if \(element\.offsetParent instanceof HTMLElement\) observer\.observe\(element\.offsetParent\)/);
});

test('Floating Bar ordering stays independent from radial ordering', () => {
  assert.match(component, /floatingBarOrder:\s*\['palette', 'strokeWidth', 'pen', 'pencil', 'my-brushes', 'highlight', 'eraser', 'select', 'shapes', 'text', 'teacherTools', 'undo', 'redo', 'ruler', 'delete', 'insert-image', 'sticker-library', 'inspiration', 'viewControls', 'pen-settings', 'scroll-settings'\]/);
  assert.match(component, /const barOrder = p\.presentation\.floatingBarOrder/);
  assert.match(settingsCenter, /const activeToolbarOrder:[^=]+=\s*toolbar\.style === 'compact'\s*\? toolbarPresentation\.floatingBarOrder\s*:\s*isRadialToolbar \? toolbarPresentation\.radialOrder : toolbarPresentation\.order/);
  assert.match(component, /radialOrder:\s*RADIAL_TOOL_IDS\.filter\(\(item\) => item !== 'scientific-library'\)/);
  assert.match(component, /export const RADIAL_TOOL_CATALOG = RADIAL_TOOL_IDS\.map/);
  assert.match(component, /const radialAppActionEntry = \(tool: RadialToolItem\)/);
  assert.match(component, /entry\.onClick = \(\) => p\.onMainToolbarAction\(action\)/);
  assert.match(component, /case 'zoom-lock':[\s\S]*?entry\.onClick = p\.onToggleZoomLock/);
  assert.match(component, /closedRadialItemsRevision !== 1[\s\S]*?closedRadialItems\.push\('laser'\)/);
  assert.match(component, /closedRadialItemsRevision: 1/);
  assert.match(settingsCenter, /RADIAL_TOOL_CATALOG\.map\(\(item\) => \[item\.id, item\.labelAr\]\)/);
  assert.match(component, /id: 'laser', label: t\('مؤشر الليزر', 'Laser pointer'\)[\s\S]*?active: p\.presenterOn/);
  assert.match(settingsCenter, /radialOrder: order as RadialOrderItem\[\]/);
  assert.match(settingsCenter, /button-add-radial-separator/);
  assert.match(settingsCenter, /button-remove-\$\{tool\}/);
  assert.match(component, /id: 'laser', label: t\('مؤشر الليزر', 'Laser pointer'\)[\s\S]*?active: p\.presenterOn, option: 'pointer'/);
  assert.match(component, /p\.presentation\.radialOrder\.flatMap/);
  assert.match(component, /if \(entry\.separator\)/);
  assert.match(component, /data-testid=\{entry\.testId\}/);
  assert.match(component, /compactScroll \? \{ order: barOrder\.indexOf\('palette'\) \+ 1 \}/);
  assert.match(component, /compactScroll \? \{ order: barOrder\.indexOf\('strokeWidth'\) \+ 1 \}/);
  assert.match(settingsCenter, /palette: 'الألوان السريعة'/);
  assert.match(settingsCenter, /strokeWidth: 'سماكة القلم'/);
  assert.match(settingsCenter, /saveToolbarOrder\(order\)/);
  assert.match(settingsCenter, /floatingBarOrder: order as FloatingBarItem\[\]/);
  assert.match(component, /const firstFloatingToolIndex/);
  assert.match(component, /const missingFloatingControls/);
  assert.match(settingsCenter, /button-floating-bar-restore-tools/);
  assert.match(component, /export type FloatingBarTool = ToolbarItem \| 'undo' \| 'redo' \| 'ruler' \| 'delete' \| 'viewControls' \| 'my-brushes' \| 'sticker-library'/);
  assert.match(component, /FLOATING_BAR_TOOLS\.includes\(item as FloatingBarTool\)/);
  assert.match(component, /testId="tool-undo"/);
  assert.match(component, /testId="tool-redo"/);
  assert.match(component, /testId="tool-ruler"/);
  assert.match(component, /testId="tool-delete-selection"/);
  assert.match(settingsCenter, /undo: 'تراجع'/);
  assert.match(settingsCenter, /redo: 'إعادة'/);
  assert.match(settingsCenter, /ruler: 'المسطرة والمنقلة والفرجار'/);
  assert.match(settingsCenter, /delete: 'حذف المحدد'/);
  assert.match(settingsCenter, /'sticker-library': 'مكتبة الملصقات'/);
  assert.match(workspace, /onToggleGeometryTools=\{\(\) => setGeometryPanelOpen\(\(open\) => !open\)\}/);
});

test('Floating Bar laser activates on first tap and opens options on the next tap', () => {
  assert.match(component, /const onPresenterIconClick = \(\) => \{\s*if \(p\.presenterOn\) \{\s*setFly\(\(current\) => current === 'pointer' \? null : 'pointer'\);/);
  assert.doesNotMatch(component, /data-testid="options-pointer"/);
  assert.doesNotMatch(component, /presenterTapTimerRef/);
  assert.match(component, /مؤشر العرض نشط — اضغط مرة أخرى للإعدادات/);
  assert.match(workspace, /remote\.setPresenter\(\{ visible: next \}\)/);
  assert.match(component, /if \(p\.presenterOn\) \{ p\.onTool\('pen'\); afterAction\(true\); \}/);
});

test('Floating Bar dividers can be added, reordered, removed, and rendered', () => {
  assert.match(component, /export type FloatingBarSeparator = 'separator1' \| 'separator2' \| 'separator3'/);
  assert.match(component, /FLOATING_BAR_SEPARATORS\.includes\(item as FloatingBarSeparator\)/);
  assert.match(component, /data-testid=\{`floating-bar-\$\{separator\}`\}/);
  assert.match(settingsCenter, /button-add-floating-bar-separator/);
  assert.match(settingsCenter, /button-remove-floating-bar-\$\{tool\}/);
  assert.match(settingsCenter, /separator1: 'فاصل ١'/);
});

test('Floating Bar previews quick width with a wavy stroke and blue-only active state', () => {
  assert.match(component, /data-testid=\{`quick-width-\$\{lv\}`\}[^]*?className="floating-bar-width-choice/s);
  assert.match(component, /className="floating-bar-width-sample rounded-full" aria-hidden="true"[^]*?<svg viewBox="0 0 28 18" width="28" height="18">[^]*?<path[^]*?stroke=\{p\.color\}[^]*?strokeWidth=\{Math\.max\(1\.5, Math\.min\(8, p\.widths\[lv\]\)\)\}/s);
  assert.doesNotMatch(component, /floating-bar-width-dot/);
  assert.doesNotMatch(component, /p\.level === lv && 'bg-secondary ring-1 ring-\[hsl\(var\(--gold\)\)\]'/);
  assert.match(styles, /\.floating-bar-width-choice\[aria-pressed="true"\] \.floating-bar-width-sample\s*\{\s*box-shadow:\s*none;\s*\}/);
  assert.match(styles, /\.floating-bar-width-choice\[aria-pressed="true"\]\s*\{\s*border-color:\s*transparent;\s*background:\s*hsl\(var\(--petrol\) \/ \.16\);\s*box-shadow:\s*none;\s*\}/);
});

test('Floating Bar quick widths select first and open editing from the selected size', () => {
  assert.match(component, /const selectQuickWidth = \(level: number\) => \{\s*if \(p\.level === level\) \{\s*toggle\('width'\);\s*return;\s*\}\s*setFly\(null\);\s*p\.onLevel\(level\);\s*\}/);
  assert.match(component, /onClick=\{\(\) => selectQuickWidth\(lv\)\}/);
  assert.match(component, /aria-description=\{p\.level === lv \? t\('المس مرة أخرى لفتح إعدادات هذه الدرجة'/);
  assert.doesNotMatch(component, /data-testid="button-quick-width-settings"/);
  assert.match(component, /testId="compact-precise-tool-width"/);
});

test('Floating Bar palette applies colors, opens the custom picker directly, and supports drag reorder', () => {
  assert.match(component, /const openPaletteColorPicker = \(color: string, index: number\) => \{\s*lastPaletteTapRef\.current = null;\s*p\.onColor\(color\);\s*paletteColorInputRefs\.current\[index\]\?\.click\(\);/);
  assert.match(component, /p\.palette\.map\(\(color, index\) => \(\s*<span key=\{`floating-bar-color-slot-\$\{index\}`\}/);
  assert.doesNotMatch(component, /<span key=\{`\$\{color\}-\$\{index\}`\}/);
  assert.match(component, /onDoubleClick=\{\(event\) => \{\s*if \(palettePointerTypeRef\.current === 'mouse'\)/);
  assert.match(component, /palettePointerTypeRef\.current !== 'mouse'/);
  assert.match(component, /selectPaletteColor\(color, index\)/);
  assert.match(component, /onPaletteChange: \(colors: string\[\]\) => void/);
  assert.match(component, /replacePaletteColorSlot\(p\.palette, index, color\)/);
  assert.match(component, /onChange=\{\(event\) => updatePaletteColor\(index, event\.currentTarget\.value\)\}/);
  assert.match(component, /draggable data-floating-bar-color-index=\{index\}/);
  assert.match(component, /reorderPaletteColors\(from, index\)/);
  assert.match(component, /if \(event\.pointerType === 'mouse' && element\?\.closest\('\[data-floating-bar-color-index\]'\)\) return;/);
  assert.match(component, /data-testid=\{`custom-floating-bar-color-\$\{index\}`\}/);
  assert.match(component, /double-click to edit; drag to reorder/);
  assert.doesNotMatch(component, /data-testid="button-floating-bar-quick-colors"/);
});

test('Floating Bar has independent 3D artwork, collapse timing, and adjustment controls', () => {
  assert.match(component, /floatingBarTheme:\s*'light'/);
  assert.match(component, /floatingBarIconStyle:\s*'modern3d'/);
  assert.match(component, /floatingBarOpacity:\s*92/);
  assert.match(component, /floatingBar3DIconUrl\(id\)/);
  for (const file of ['ballpoint.png', 'fountain.png', 'pencil.png', 'marker.png', 'highlighter.png', 'eraser.png', 'lasso.png', 'shapes-library.png', 'laser-pen.png']) {
    assert.match(floatingBar3DAssets, new RegExp(file.replace('.', '\\.')));
  }
  assert.match(floatingBar3DAssets, /shapes:\s*shapeLibraryUrl/);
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

test('Floating Bar keeps separate pen and pencil tools with their own settings', () => {
  assert.match(component, /testId="tool-pen"/);
  assert.match(component, /testId="tool-pencil"/);
  assert.match(component, /profileKind="pen"/);
  assert.match(component, /profileKind="pencil"/);
  assert.match(component, /isPencil \? PENCIL_BRUSHES : PEN_BRUSHES/);
  assert.doesNotMatch(component, /tool-pen-\$\{brush\}/);
  assert.match(styles, /\.toolbar-action\[aria-pressed="true"\] \.floating-bar-3d-icon\s*\{\s*transform:\s*translateY\(-5px\) scale\(1\.04\)/);
  assert.match(styles, /toolbar-tools-viewport \.floating-bar-3d-icon\s*\{\s*width:\s*48px;\s*height:\s*48px;/);
  assert.match(styles, /data-testid="button-toolbar-style"\][\s\S]*?display:\s*none/s);
});

test('pen taps get a wider drag dead zone than mouse and touch', () => {
  // A pen tap carries a few px of jitter; with the mouse/touch threshold it became a drag and
  // the click was suppressed, so the pen intermittently failed to select tools.
  assert.match(component, /const dragThreshold = pan\.pointerType === 'pen' \? 12 : 6;/,
    'the toolbar pan must give the pen a 12px dead zone, mouse and touch keep 6px');
  assert.match(component, /const dragThreshold = gesture\.pointerType === 'pen' \? 12 : 5;/,
    'the radial reorder drag must give the pen a 12px dead zone, mouse and touch keep 5px');
  assert.match(component, /pointerType: event\.pointerType,\s*axis: verticalScroll \? 'y' : 'x',/,
    'the pan remembers its pointer type');
  assert.match(component, /pointerId: event\.pointerId, pointerType: event\.pointerType, startX: event\.clientX/,
    'the radial reorder drag remembers its pointer type');
  assert.match(component, /threshold: dragThreshold,/,
    'toolbarPanPosition uses the pointer-aware threshold');
});

test('toolbar release momentum follows the physical finger direction in both axes', () => {
  assert.match(component, /const scrollVelocity = pan\.axis === 'x' && pan\.direction === 'rtl' \? pointerDelta : -pointerDelta/);
  assert.match(component, /const sampleVelocity = Math\.max\(-2\.5, Math\.min\(2\.5, scrollVelocity \/ elapsed\)\)/);
});

test('quick taps select tools; pointer capture starts only after a drag threshold', () => {
  const pointerDownStart = component.indexOf('const onToolbarScrollPointerDown =');
  const pointerMoveStart = component.indexOf('const onToolbarScrollPointerMove =');
  const pointerDownHandler = component.slice(pointerDownStart, pointerMoveStart);
  const pointerMoveEnd = component.indexOf('const stopToolbarScrollPointer =', pointerMoveStart);
  const pointerMoveHandler = component.slice(pointerMoveStart, pointerMoveEnd);
  assert.ok(pointerDownStart >= 0 && pointerMoveStart > pointerDownStart);
  assert.doesNotMatch(pointerDownHandler, /setPointerCapture/);
  assert.match(pointerMoveHandler, /if \(!pan\.dragging && isDragging\) \{\s*pan\.dragging = true;\s*setToolbarPanning\(true\);\s*try \{\s*event\.currentTarget\.setPointerCapture\(event\.pointerId\);/);
  assert.match(pointerMoveHandler, /catch \{\s*\/\* Synthetic pointers may not support capture\. \*\//);
});

test('light Modern 3D Floating Bar keeps tool icons, drag grip and shortcut access visible', () => {
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-floating-bar-icon-style="modern3d"\]\[data-toolbar-theme="light"\] \.floating-bar-3d-icon\s*\{[^}]*drop-shadow\(0 0 1\.5px/s,
    'white 3D assets need a dark outline on the light surface');
  assert.match(styles, /\.floating-toolbar-root\[data-toolbar-theme="light"\] \.toolbar-floating-grip\s*\{\s*color:\s*hsl\(221 38% 22%\)/,
    'the drag grip needs enough contrast on the light surface');
  assert.match(styles, /\.floating-toolbar-root\[data-top-docked-merged="true"\] :is\(\.toolbar-action, \.toolbar-tools-viewport, \.toolbar-floating-grip\)\s*\{\s*pointer-events:\s*auto;/,
    'top-docked controls and drag handle must remain hit-testable');
  assert.match(component, /testId="button-toolbar-shortcuts"[\s\S]*?floating-bar-shortcuts-access/,
    'shortcut and remote settings must remain reachable in Modern 3D mode');
  assert.match(component, /testId="button-toolbar-shortcuts"[\s\S]*?p\.onOpenSettings\(\)/,
    'the shortcut button must keep opening the existing settings action');
  assert.match(styles, /\.toolbar-surface\.floating-bar-capsule\[data-floating-bar-icon-style="modern3d"\] \.floating-bar-shortcuts-access\s*\{\s*display:\s*inline-flex !important;/,
    'Modern 3D mode must not hide the shortcut entry point');
});

test('every Modern 3D artwork used by Floating Bar resolves to a bundled asset', () => {
  const assetIds = new Set([...modern3DAssets.matchAll(/^\s*(?:'([^']+)'|([A-Za-z][\w-]*)):\s*'/gm)]
    .map(([, quoted, plain]) => quoted ?? plain));
  const floatingBarIconIds = [
    'input-mode-write', 'input-mode-scroll', 'pointer', 'select', 'pen', 'pencil', 'marker', 'fountain', 'brush', 'felt-tip',
    'highlight', 'eraser', 'shapes', 'text', 'teacher-tools', 'line', 'shape-arrow', 'rect', 'ellipse', 'circle', 'angle',
  ];
  for (const id of floatingBarIconIds) assert.ok(assetIds.has(id), `missing locally bundled 3D artwork mapping for ${id}`);
});

test('uploaded transparent tool art is split cleanly and mapped to existing actions', async () => {
  const uploadedFiles = [
    'ballpoint.png', 'eraser.png', 'fountain.png', 'highlighter.png', 'laser-pen.png',
    'lasso.png', 'masking-tape.png', 'pencil.png', 'shape-pen.png', 'shapes-library.png',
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
  assert.match(floatingBar3DAssets, /shapes:\s*shapeLibraryUrl/);
  assert.match(floatingBar3DAssets, /pointer:\s*laserPenUrl/);
  assert.match(floatingBar3DAssets, /masking-tape cutout has no matching action/);
});
