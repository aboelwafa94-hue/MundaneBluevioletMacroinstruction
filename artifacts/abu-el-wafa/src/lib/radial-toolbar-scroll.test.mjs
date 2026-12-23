import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { matepadRadialCanvasSize, matepadRadialViewportDeltaToLocalOffset, matepadStackedArcRadii, matepadToolArcOffset, matepadToolArcOffsetForLayout } from './matepad-radial-geometry.ts';

const appRoot = resolve(import.meta.dirname, '../..');

test('Huawei radial exposes independent arc membership, positions, and persisted swipe offsets', async () => {
  const [component, settings, itemSettings, css, geometry] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/settings-center.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/components/matepad-arc-items-settings.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
    readFile(resolve(appRoot, 'src/lib/matepad-radial-geometry.ts'), 'utf8'),
  ]);
  assert.match(component, /mateToolEntries = p\.presentation\.matepadToolArcItems/);
  assert.match(component, /mateFixedEntries = p\.presentation\.matepadFixedArcItems/);
  assert.match(component, /matepadToolArcItems: MatepadArcItem\[\]; matepadFixedArcItems: MatepadArcItem\[\]/);
  assert.match(component, /matepadToolArcScrollOffset: normalizeArcScrollOffset\(value\?\.matepadToolArcScrollOffset\)/);
  assert.match(component, /matepadFixedArcScrollOffset: normalizeArcScrollOffset\(value\?\.matepadFixedArcScrollOffset\)/);
  assert.match(component, /scheduleMateArcScroll = \(arc: 'tool' \| 'fixed', delta: number\)/);
  assert.match(component, /flushAndSaveMateArcScroll = \(arc: 'tool' \| 'fixed'\)/);
  assert.match(component, /matepadToolArcScrollOffset: nextOffset/);
  assert.match(component, /matepadFixedArcScrollOffset: nextOffset/);
  assert.match(component, /radialScrollPersistTimerRef = useRef<\{ tool: number \| null; fixed: number \| null \}>/);
  assert.match(component, /radialSwipeRef\.current = \{[\s\S]*?arc,[\s\S]*?startX:/);
  assert.match(component, /mateArcAtPoint\(event\.clientX, event\.clientY, ringBounds \?\? null\)/);
  assert.match(component, /visibleMateToolEntries\.map\(\(\{ entry, index \}\) => renderRadialEntry\(entry, index, index, 'tool'\)\)/);
  assert.match(component, /visibleMateFixedEntries\.map\(\(\{ entry, index \}\) => renderRadialEntry\(entry, index, index, 'fixed'\)\)/);
  assert.match(component, /verticalDirection: start\.arc === 'tool' && mateArcLayout === 'opposed' \? 1 : -1/);
  assert.match(component, /MATEPAD_ARC_SHAPE_CATALOG/);
  assert.match(component, /radial-tool-motion-icon radial-quick-color-slot/);
  assert.match(component, /const iconTint = radialIconTint\(entry\.id, p\.presentation\.theme, true\)/);
  assert.match(itemSettings, /MATEPAD_ARC_SHAPE_CATALOG/);
  assert.match(itemSettings, /onToolArcItems/);
  assert.match(itemSettings, /onFixedArcItems/);
  assert.match(itemSettings, /matepad-\$\{arc\}-arc-order-up-\$\{id\}/);
  assert.match(itemSettings, /onChange\(moveItem\(items, index, -1\)\)/);
  assert.match(settings, /MatepadArcItemsSettings/);
  assert.match(geometry, /const minimumToolRadius = 40/);
  assert.match(geometry, /const fixedArcRadius = toolArcRadius \+ radialGap/);
  assert.match(component, /const closedMateRenderedCenterX = closedMateSurfaceOriginX \+ closedMateCenterX \* closedMateScale/);
  assert.match(component, /const closedMateRenderedCenterY = closedMateSurfaceOriginY \+ closedMateCenterY \* closedMateScale/);
  assert.match(component, /matepadRadialCenterAnchorOffset\(\{/);
  assert.match(component, /mateCenterScreenAnchor\.x - \(rect\.left \+ rect\.width \/ 2\)/);
  assert.match(component, /matepadRadialViewportDeltaToLocalOffset\(\{/);
  assert.match(component, /parentLayoutWidth: parent\?\.offsetWidth \?\? 0/);
  assert.match(component, /parentRectWidth: parentRect\?\.width \?\? 0/);
  assert.match(component, /setMateCenterCorrection\(\(current\) => \(\{ x: current\.x \+ localDelta\.x, y: current\.y \+ localDelta\.y \}\)\)/);
  assert.match(component, /if \(isMate && open\) captureMateCenterAnchor\(\)/);
  assert.match(component, /clearMateCenterAnchor\(\);\s*onGripDown/);
  assert.match(component, /radialDragMetrics: mateRadialDragMetrics/);
  assert.match(component, /if \(d\.radialDragMetrics\) \{[\s\S]*?if \(next\.dock === 'float'\)/);
  assert.match(component, /matepadArcSide\?: 'left' \| 'right'/);
  assert.match(component, /matepadArcSide: next\.dock === 'float' \? matepadArcSide : undefined/);
  assert.match(component, /p\.state\.matepadArcSide === 'right'/);
  assert.match(component, /const baseOrbitRadius = Math\.round\(openSize \* \(isMate \? 0\.31/);
  assert.match(component, /const minNeighbourChord = isMate \? MATEPAD_TOOL_BUTTON_SIZE \+ 8 : itemSize \+ 8/);
  assert.match(component, /const mateArcLayout = isMate && edgeTuckExpanded && !drag\s*\?\s*'stacked' as const : p\.presentation\.matepadArcLayout/);
  assert.match(component, /const mateIconSize = p\.presentation\.iconSizes\.matepad/);
  assert.match(component, /const floatAnchorX = isMate && radialGeometryOpen && !drag \? radialAnchorX : 0/);
  assert.match(component, /left: Math\.max\(floatMinX, Math\.min\(p\.state\.x, floatMaxX\)\)/);
  assert.match(component, /top: Math\.max\(floatMinY, Math\.min\(p\.state\.y, floatMaxY\)\)/);
  assert.match(component, /edgeRadialExpanded\s*\?\s*\{ left: p\.state\.x, top: p\.state\.y \}/);
  assert.match(component, /isMate \? MATEPAD_TOOL_HIT_SIZE : itemSize \+ 2/);
  assert.match(component, /p\.presentation\.iconSizes\.matepad/);
  assert.match(css, /\.radial-tool-motion-icon\.radial-quick-color-slot\s*\{\s*position:\s*relative;\s*width:\s*22px;\s*height:\s*22px/s);
  assert.match(css, /\.radial-c-tool-button::before\s*\{[^}]*inset:\s*4px/s);
  assert.match(css, /\.radial-matepad-c-ring\s*\{[^}]*touch-action:\s*none;/s);
  assert.match(css, /\.radial-mate-tool-half\[data-radial-layout="stacked"\]\s*\{[^}]*calc\(50% - 18px\)/s);
  assert.match(css, /\.radial-mate-tool-half\[data-radial-layout="stacked"\]\[data-radial-tool-side="right"\]\s*\{[^}]*calc\(50% - 18px\)/s);
});

test('Huawei radial applies at most one center correction per captured anchor', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /const mateCenterCorrectionAppliedRef = useRef\(false\)/);
  assert.match(component, /mateCenterCorrectionAppliedRef\.current = false;\s*setMateCenterScreenAnchor/);
  assert.match(component, /if \(!isMate \|\| !mateCenterScreenAnchor \|\| drag \|\| mateCenterCorrectionAppliedRef\.current\) return/);
  assert.match(component, /mateCenterCorrectionAppliedRef\.current = true;\s*setMateCenterCorrection\(\(current\) =>/);
});

test('Huawei radial center corrections use the local containing-block scale', () => {
  assert.deepEqual(matepadRadialViewportDeltaToLocalOffset({
    deltaX: 12,
    deltaY: -9,
    parentLayoutWidth: 800,
    parentLayoutHeight: 600,
    parentRectWidth: 1000,
    parentRectHeight: 900,
  }), { x: 9.6, y: -6 });
  assert.deepEqual(matepadRadialViewportDeltaToLocalOffset({
    deltaX: 12,
    deltaY: -9,
    parentLayoutWidth: 0,
    parentLayoutHeight: 0,
    parentRectWidth: 0,
    parentRectHeight: 0,
  }), { x: 12, y: -9 });
});

test('Huawei radial keeps one stable first-arc geometry while the concentric second arc is added', async () => {
  const [component, geometry, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/lib/matepad-radial-geometry.ts'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(component, /setOpen\(nextLevel > 0 && \(nextLevel === 2 \|\| !edgeTuckExpanded\)\)/);
  assert.match(component, /const mateSecondArcVisible = isMate && \(mateRadialLevel === 2/);
  assert.match(component, /radialVisualOpen && isMate && mateToolArcVisible/);
  assert.match(component, /radialVisualOpen && mateSecondArcVisible/);
  assert.match(component, /translate: radialRootTranslate/);
  assert.match(component, /const mateCenterAnchorTranslate = isMate && radialGeometryOpen/);
  assert.match(component, /const radialGeometryOpen = open \|\| \(isMate && mateArcsClosing\)/);
  assert.match(component, /const radialWidth = radialGeometryOpen \? radialCanvasSize/);
  assert.match(component, /width: radialGeometryOpen \? radialWidth : isMate \? closedMateBaseWidth/);
  assert.match(component, /height: radialGeometryOpen \? radialCanvasSize : isMate \? closedMateBaseHeight/);
  assert.match(component, /style=\{\{ left: radialCanvasSize \/ 2 - 24, top: radialCanvasSize \/ 2 - 24 \}\}/);
  assert.match(component, /transition: drag \|\| isMate \? 'none' : `width \$\{animationMs\}ms/);
  assert.match(component, /if \(open && edgeTuckGeom && !edgeRadialExpanded\) close\(\)/);
  assert.match(component, /visibleMateToolEntries\.map\(\(\{ entry, index \}\) => renderRadialEntry\(entry, index, index, 'tool'\)\)/);
  assert.match(component, /visibleMateFixedEntries\.map\(\(\{ entry, index \}\) => renderRadialEntry\(entry, index, index, 'fixed'\)\)/);
  assert.match(geometry, /const minimumToolRadius = 40/);
  assert.match(geometry, /const fixedArcRadius = toolArcRadius \+ radialGap/);
  assert.match(component, /resolveMatepadStackedArcGeometry\(\{[\s\S]*?toolOffset:[\s\S]*?fixedOffset:/);
  assert.match(component, /mateCanvasViewportLimit/);
  assert.match(component, /radialIconVisual\(entry\.id/);
  assert.match(component, /const centerToolArtwork = radialIconVisual\(centerToolIconId/);
  assert.match(css, /\.radial-modern-icon-frame\[data-image-failed="true"\] \.radial-modern-3d-icon/);
  assert.match(css, /\.radial-c-center-surface/);
});

test('Huawei center icon stays at one point while opening both arcs and closing', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /if \(isMate && open\) captureMateCenterAnchor\(\)/);
  assert.match(component, /const radialGeometryOpen = open \|\| \(isMate && mateArcsClosing\)/);
  assert.match(component, /mateClosingLevelRef\.current = mateLastOpenLevelRef\.current;\s*wasMateFullOpenRef\.current = false;\s*setMateArcsClosing\(true\)/);
  assert.match(component, /const mateSecondArcVisible = isMate && \(mateRadialLevel === 2\s*\|\|\s*\(mateArcsClosing && mateClosingLevelRef\.current === 2\)\)/);
  assert.match(component, /style=\{\{ left: radialCanvasSize \/ 2 - 24, top: radialCanvasSize \/ 2 - 24 \}\}/);
});

test('Huawei center keeps its 48px surface and fixed artwork frame in closed and open states', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const css = await readFile(resolve(appRoot, 'src/index.css'), 'utf8');
  assert.match(component, /transform: `scale\(\$\{1 \/ closedMateScale\}\)`,\s*transformOrigin: 'center'/);
  assert.match(component, /const centerToolArtwork = radialIconVisual\(centerToolIconId,[\s\S]*?isModern3D \? 13 : 16\);/);
  assert.equal((component.match(/\{centerToolArtwork\}/g) ?? []).length, 2);
  assert.match(component, /className=\{cn\('radial-closed-center radial-c-center-surface[^']*size-12/);
  assert.match(component, /className="grid size-7 place-items-center">\{centerToolArtwork\}/);
  assert.match(css, /\.radial-c-center-surface\s*\{[^}]*width:\s*48px;[^}]*height:\s*48px;/s);
});

test.skip('legacy Huawei radial keeps scrollable tools separate from fixed controls', async () => {
  const [component, settings, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/settings-center.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(component, /ref=\{radialToolHalfRef\}[^>]*data-testid="radial-mate-tool-half"/);
  assert.match(component, /onPointerDown=\{onMateRingPointerDown\} onClickCapture=\{onMateRingClickCapture\}/);
  assert.match(component, /shouldStartRadialSwipe\(\{[\s\S]*?pointerType: event\.pointerType,[\s\S]*?isIgnoredTarget,[\s\S]*?\}\)/);
  assert.match(component, /const isArcToolButton = Boolean\(target\?\.closest\('\[data-radial-entry\] button'\)\)/);
  assert.match(component, /const isInteractiveTarget = !isArcToolButton && Boolean\(target\?\.closest\('button, \[role="button"\], input, select, textarea'\)\)/);
  assert.match(component, /isInteractiveTarget,[\s\S]*?allowNonPrimaryPen: allowWindowsPenFallback,[\s\S]*?\}\)\) return/);
  assert.match(component, /Math\.hypot\(deltaX, deltaY\) >= 14/);
  assert.match(component, /start\.axis === 'horizontal' \? nativeEvent\.clientX : nativeEvent\.clientY/);
  assert.match(component, /const didDrag = start\.dragging/);
  assert.match(component, /window\.addEventListener\('pointermove', onMove, true\)/);
  assert.match(component, /window\.addEventListener\('pointerup', onFinish, true\)/);
  assert.match(component, /onPointerDown=\{onMateRingPointerDown\} onClickCapture=\{onMateRingClickCapture\}/);
  assert.match(component, /radialSuppressClickRef\.current = true/);
  assert.match(component, /data-radial-ignore-swipe/);
  assert.match(component, /toolHalf\.addEventListener\('wheel', onMateRingWheel, \{ passive: false \}\)/);
  assert.match(component, /radialToolDragDelta\(\{\s*delta: coordinate - previousCoordinate,\s*axis: start\.axis,\s*itemExtent: mateSwipeItemExtent,\s*verticalDirection: start\.arc === 'tool' && p\.presentation\.matepadArcLayout === 'opposed' \? 1 : -1,\s*\}\)/);
  assert.match(component, /radialToolScrollDelta\(\{ deltaX: -rawDelta \* unitScale, itemExtent: 80 \}\)/);
  assert.match(component, /const mateEntries = \[\s*\.\.\.mainEntriesWithSeparators,\s*\.\.\.shapeEntries,\s*\.\.\.utilityEntries,/);
  assert.match(component, /mateEntries\.slice\(mateFirstIndex, mateLastIndex\)/);
  assert.match(component, /const scheduleMateScroll = \(delta: number\) =>/);
  assert.match(component, /mateScrollFrame\.current = window\.requestAnimationFrame/);
  assert.match(component, /matePendingScroll\.current \+= delta/);
  assert.match(component, /setMateScrollOffset\(\(current\) => Math\.max\(\s*0, Math\.min\(mateMaxScrollStartRef\.current, current \+ pendingDelta\),?\s*\)\)/);
  assert.match(component, /scheduleMateScroll\(scrollDelta\)/);
  assert.doesNotMatch(component, /setMateScrollOffset\(\(current\) => Math\.max\(0, Math\.min\(mateMaxScrollStart,/);
  assert.match(component, /data-testid="radial-mate-tool-half"/);
  assert.match(component, /data-radial-fixed-side=\{isMate \? \(mateFixedArcOnRight \? 'right' : 'left'\) : undefined\}/);
  assert.match(component, /const mateFixedArcOnRight = radialCenterX <= viewport\.width \/ 2/);
  assert.match(component, /const mateToolArcAvailableRange = matepadToolArcAngleRange\(mateArcLayout\)/);
  assert.match(component, /const mateToolArcSvgTransform = `translate\(\$\{mateToolArcOffsetX \* 100 \/ openSize\}/);
  assert.match(component, /const mateFixedArcSvgTransform = `translate\(\$\{mateFixedArcOffsetX \* 100 \/ openSize\}/);
  assert.match(component, /style=\{\{ transform: `translate\(\$\{mateToolArcOffsetX\}px, \$\{mateToolArcOffsetY\}px\)` \}\}/);
  assert.match(component, /Math\.cos\(angle\) \* mateFixedArcOrbitRadius \* mateFixedArcXDirection \+ mateFixedArcOffsetX/);
  assert.match(component, /matepadToolArcOffsetForLayout\([\s\S]*?mateToolArcOrbitRadius/);
  assert.match(component, /matepadStackedArcRadii\(orbitRadius\)/);
  assert.match(component, /const mateToolArcPath = matepadArcPathForRange\(/);
  assert.match(component, /const mateFixedArcPath = matepadArcPathForRange\(/);
  assert.doesNotMatch(component, /mateToolArcVerticalOffset|mateStackedArcOffset/);
  assert.match(component, /data-matepad-arc-layout=\{isMate \? p\.presentation\.matepadArcLayout : undefined\}/);
  assert.match(component, /Math\.abs\(mateToolArcEnd - mateToolArcStart\)/);
  assert.match(component, /const toolSide = matepadToolArcSide\(p\.presentation\.matepadArcLayout, mateFixedArcOnRight\)/);
  assert.match(component, /data-radial-tool-side=\{matepadToolArcSide\(p\.presentation\.matepadArcLayout, mateFixedArcOnRight\)\}/);
  assert.match(component, /data-radial-layout=\{p\.presentation\.matepadArcLayout\}/);
  assert.match(component, /Math\.cos\(angle\) \* mateFixedArcOrbitRadius \* mateFixedArcXDirection/);
  assert.match(component, /matepadArcVisibleLayout\([\s\S]*?MATEPAD_TOOL_HIT_SIZE, 6/);
  assert.match(component, /data-testid=\{`radial-fixed-color-\$\{index \+ 1\}`\}/);
  assert.match(component, /data-testid=\{`radial-\$\{control\.id\}`\}/);
  assert.match(component, /data-radial-fixed-control/);
  assert.match(component, /id: 'tool-arc-toggle'/);
  assert.match(component, /fly === 'quickColors'/);
  assert.match(component, /const CenterToolIcon = isShape/);
  assert.match(component, /Math\.hypot\(event\.clientX - gesture\.startX, event\.clientY - gesture\.startY\) >= 7/);
  assert.match(component, /radialCenterSuppressClickRef\.current = true/);
  assert.doesNotMatch(component, /radial-closed-half-arc/);
  assert.match(component, /const closedMateCenterX = mateFixedArcOnRight \? 22 : closedMateBaseWidth - 22/);
  assert.match(component, /left: closedMateCenterX \+ Math\.cos\(angle\) \* closedMateOrbitRadius \* mateFixedArcXDirection/);
  assert.match(component, /data-testid=\{`radial-closed-color-\$\{colorIndex \+ 1\}`\}/);
  assert.match(component, /closedVisibleItems\.map/);
  assert.match(component, /data-testid=\{`radial-closed-tool-\$\{item\}`\}/);
  assert.match(component, /const closedRadialItems = normalizeClosedRadialItems\(value\?\.closedRadialItems\)/);
  assert.match(component, /closedRadialItemsRevision: 1/);
  assert.match(component, /data-testid="radial-closed-input-mode"/);
  assert.match(component, /const radialModeDragProps = \(id: string\) =>/);
  assert.match(component, /event\.currentTarget\.setPointerCapture\(event\.pointerId\)/);
  assert.match(component, /Math\.hypot\(event\.clientX - gesture\.startX, event\.clientY - gesture\.startY\) < dragThreshold/);
  assert.match(component, /gesture\.pointerType === .pen. \? 12 : 5/);
  assert.match(component, /control\.id === 'input-mode'[\s\S]*?radialModeDragProps\(`fixed-\$\{control\.id\}`\)/);
  assert.match(component, /radialModeDragProps\(`closed-\$\{item\}`\)/);
  assert.match(css, /\[data-radial-mode-drag="true"\]\s*\{\s*touch-action:\s*none/);
  assert.match(css, /\.radial-closed-mode\s*\{\s*touch-action:\s*none/);
  assert.match(component, /aria-pressed=\{p\.inputMode === 'write'\}/);
  assert.match(component, /data-testid=\{`radial-closed-width-\$\{widthIndex \+ 1\}`\}/);
  assert.match(component, /data-testid="radial-closed-width-settings"/);
  assert.match(component, /setLevelClose\(widthIndex\)/);
  assert.match(component, /id: 'utility-menu', angle: 90/);
  assert.match(component, /data-testid=\{`radial-\$\{control\.id\}`\}/);
  assert.match(component, /aria-expanded=\{control\.id === 'utility-menu' \? fly === 'utility' : undefined\}/);
  const closedMateStart = component.indexOf('{!radialVisualOpen && isMate && <>');
  const closedOtherStylesStart = component.indexOf('{!open && !isMate && <>', closedMateStart);
  assert.notEqual(closedMateStart, -1);
  assert.notEqual(closedOtherStylesStart, -1);
  const closedMate = component.slice(closedMateStart, closedOtherStylesStart);
  assert.doesNotMatch(closedMate, /button-radial-grip-closed|QuickColorRack/);
  assert.match(closedMate, /data-testid="button-radial-open"/);
  assert.match(component, /data-radial-level=\{isMate \? mateRadialLevel : undefined\}/);
  assert.match(component, /nextRadialOpenLevel\(mateRadialLevel\)/);
  assert.match(component, /mateRadialLevel === 1 && <>/);
  assert.match(component, /radialNearScreenEdge\(rect, viewport\)/);
  assert.doesNotMatch(component, /data-testid="radial-scroll-position"/);
  assert.match(component, /\{open && !isMate && <div className="radial-utility-rail/);
  assert.match(component, /id: 'utility-menu', angle: 90,[\s\S]*?toggleFly\('utility', event\)/);
  assert.match(component, /\{page === 2 && <>/);
  assert.match(component, /\{!isMate && <>\s*<button type="button" data-testid="radial-page-prev"/);
  assert.match(component, /<span data-testid="radial-page-indicator" dir="ltr"/);
  assert.match(component, /isMate \? p\.presentation\.matepadRadialSize/);
  assert.match(component, /matepadIconSpacing: number/);
  assert.match(component, /matepadArcLayout: normalizeMatepadArcLayout\(value\?\.matepadArcLayout, value != null\)/);
  assert.match(component, /matepadToolArcOffsetX: normalizeMatepadArcOffset\(value\?\.matepadToolArcOffsetX\)/);
  assert.match(component, /matepadToolArcOffsetY: normalizeMatepadArcOffset\(value\?\.matepadToolArcOffsetY\)/);
  assert.match(component, /matepadFixedArcOffsetX: normalizeMatepadArcOffset\(value\?\.matepadFixedArcOffsetX\)/);
  assert.match(component, /matepadFixedArcOffsetY: normalizeMatepadArcOffset\(value\?\.matepadFixedArcOffsetY\)/);
  assert.match(component, /matepadArcPinMode: normalizeMatepadArcPinMode\(value\?\.matepadArcPinMode\)/);
  assert.match(component, /const pinnedMateArcLevel = matepadPinnedArcLevel\(p\.presentation\.matepadArcPinMode\)/);
  assert.match(component, /if \(!p\.presentation\.autoClose\) return;[\s\S]*?setMateRadialLevel\(pinnedMateArcLevel\)/);
  assert.match(component, /matepadIconSpacing: Number\.isFinite\(value\?\.matepadIconSpacing\)/);
  assert.match(component, /const mateSpacingFactor = p\.presentation\.matepadIconSpacing \/ 100/);
  assert.match(component, /const closedMateOrbitRadius = closedRadialOrbitRadius\(closedSlotCount, mateSpacingFactor\)/);
  assert.match(component, /const closedMateFitScale = Math\.min\(\(viewport\.width - 24\) \/ closedMateBaseWidth, \(viewport\.height - 24\) \/ closedMateBaseHeight\)/);
  assert.match(component, /matepadArcVisibleLayout\(mateToolEntries\.length/);
  assert.match(component, /data-radial-spacing=\{isMate \? p\.presentation\.matepadIconSpacing : undefined\}/);
  assert.match(settings, /testId="range-matepad-radial-size" label="حجم Huawei Radial وهو مفتوح"/);
  assert.match(settings, /testId="range-matepad-radial-closed-size" label="حجم Huawei Radial وهو مطوي"/);
  assert.match(settings, /testId="range-matepad-icon-spacing" label="المسافة بين أيقونات Huawei Radial"/);
  assert.match(settings, /testId="select-matepad-arc-layout"/);
  assert.match(settings, /value=\{toolbarPresentation\.matepadArcLayout\}/);
  assert.match(settings, /testId="range-matepad-tool-arc-offset-x"/);
  assert.match(settings, /testId="range-matepad-tool-arc-offset-y"/);
  assert.match(settings, /testId="range-matepad-fixed-arc-offset-x"/);
  assert.match(settings, /testId="range-matepad-fixed-arc-offset-y"/);
  assert.match(settings, /data-testid="help-matepad-arc-position"/);
  assert.match(settings, /testId="select-matepad-arc-pin-mode"/);
  assert.match(settings, /value=\{toolbarPresentation\.matepadArcPinMode\}/);
  assert.match(settings, /id: 'matepad-icon-spacing', categoryId: 'radial'/);
  assert.match(settings, /id: 'closed-radial-items', categoryId: 'radial'/);
  assert.match(settings, /items=\{toolbarPresentation\.closedRadialItems\}/);
  assert.match(component, /matepadRadialClosedSize/);
  assert.match(component, /applyMateQuickColor\(color, p\.quickColorOpacities\[colorIndex\] \?\? undefined, event, colorIndex\)/);
  assert.match(component, /لوحة ألوان كاملة/);
  const utilityRailStart = component.indexOf('className="radial-utility-rail');
  assert.notEqual(utilityRailStart, -1);
  const utilityRail = component.slice(utilityRailStart, component.indexOf('</div>}', utilityRailStart));
  assert.doesNotMatch(utilityRail, /data-testid="radial-scroll-position"/);
  assert.match(utilityRail, /data-testid="radial-utility-menu"/);
  assert.match(css, /\.radial-fixed-control/);
  assert.match(css, /\.radial-matepad-c-ring\s*\{[^}]*touch-action:\s*none;/s);
  assert.match(css, /\.radial-mate-tool-half\s*\{[^}]*clip-path:\s*inset\(0 50% 0 0\)[^}]*touch-action:\s*none/s);
  assert.match(css, /\.radial-mate-tool-half\[data-radial-tool-side="right"\]\s*\{[^}]*clip-path:\s*inset\(0 0 0 50%\)/s);
  assert.match(css, /\.radial-mate-tool-half\[data-radial-layout="stacked"\]\s*\{[^}]*clip-path:\s*inset\(-72px 50% -72px 0\)/s);
  assert.match(css, /\.radial-mate-tool-half\s*\{[^}]*pointer-events:\s*none;/s);
  assert.match(css, /\.radial-mate-fixed-arc\s*\{[^}]*pointer-events:\s*none;/s);
  assert.match(css, /\.radial-mate-tool-half \[data-radial-entry\] button,[\s\S]*?\.radial-mate-fixed-arc \[data-radial-entry\] button\s*\{[^}]*pointer-events:\s*auto;/s,
    'only actual arc controls should catch touches; transparent layer boxes must let the other arc receive input');
  assert.doesNotMatch(css, /\.radial-scroll-track\s*\{/);
});

test('Huawei radial leaves touch space between the ellipsis and the second arc', () => {
  const utilityMenuAngle = 90;
  const firstToolAngle = 130;
  const minimumOrbitRadius = 68;
  const centerDistance = 2 * minimumOrbitRadius * Math.sin(
    (Math.abs(firstToolAngle - utilityMenuAngle) * Math.PI / 180) / 2,
  );
  const requiredHitAreaDistance = (28 + 36) / 2 + 8;

  assert.equal(firstToolAngle - utilityMenuAngle, 40);
  assert.ok(centerDistance > requiredHitAreaDistance,
    `first tool and ellipsis need separate hit areas, got ${centerDistance.toFixed(1)}px`);
});

test('stacked Huawei arcs compact their radius and keep the full button size', () => {
  for (const baseOrbitRadius of [52, 68, 92, 126]) {
    const radii = matepadStackedArcRadii(baseOrbitRadius, 36, 12);
    assert.equal(radii.toolArcRadius, Math.max(40, baseOrbitRadius),
      'the first arc uses the compact radius and keeps the button size');
    assert.equal(radii.fixedArcRadius - radii.toolArcRadius, 48,
      'the second arc is one 36px button plus 12px clearance farther out');
    assert.ok(radii.fixedArcRadius > radii.toolArcRadius);
    assert.equal(matepadRadialCanvasSize(radii.fixedArcRadius, 36), Math.ceil(
      2 * (radii.fixedArcRadius + 18 + 16),
    ), 'the canvas includes the outer arc and complete option hit-area reach');
  }
});

test('classic radial does not receive Huawei swipe or wheel handlers', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /ref=\{radialToolHalfRef\}[^>]*data-testid="radial-mate-tool-half"/);
  assert.match(component, /if \(!isMate \|\| !open \|\| !ring\) return/);
});

test('Huawei radial mirrors the tool arc on the right without reversing swipe direction', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /matepadToolArcOffsetForLayout\(/);

  for (const degrees of [130, 195, 260]) {
    const angle = degrees * Math.PI / 180;
    const leftArc = matepadToolArcOffset(angle, 96, false);
    const rightArc = matepadToolArcOffset(angle, 96, true);
    const layoutArc = matepadToolArcOffsetForLayout(angle, 96, true, 'opposed');
    assert.ok(leftArc.x < 0, `left-side radial tool at ${degrees}° should stay left`);
    assert.ok(rightArc.x > 0, `right-side radial tool at ${degrees}° should mirror right`);
    assert.ok(layoutArc.x < 0, `the legacy opposing layout should stay opposite the right fixed arc at ${degrees}°`);
    assert.ok(Math.abs(leftArc.x + rightArc.x) < 1e-9);
    assert.ok(Math.abs(leftArc.y - rightArc.y) < 1e-9,
      `vertical order should remain unchanged at ${degrees}°`);
  }

  assert.match(component, /window\.addEventListener\('pointermove', onMove, true\)/);
  assert.match(component, /scheduleMateArcScroll\(start\.arc, scrollDelta\)/);
});

test('Huawei radial keeps arc changes together and suppresses tooltips during gestures', async () => {
  const [component, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(component, /beginRadialSwipe\(\)/);
  assert.match(component, /endRadialSwipe\(\)/);
  assert.match(component, /const radialMotionSuppressed = radialSwipeActive \|\| Boolean\(drag\)/);
  assert.match(component, /data-radial-gesture-active=\{radialMotionSuppressed \? 'true' : undefined\}/);
  assert.match(component, /const radialVisualOpen = open \|\| \(isMate && mateArcsClosing\)/);
  assert.match(component, /wasMateFullOpenRef\.current = isMate/);
  assert.match(component, /}, animationMsRef\.current\)/);
  assert.match(component, /mateArcsClosing && 'pointer-events-none'/);
  assert.match(component, /if \(nextLevel > mateRadialLevel\) triggerRadialRipple\(nextLevel\)/);
  assert.match(component, /data-testid="radial-opening-ripple"/);
  assert.match(component, /\{showRadialTooltip && <TooltipContent/);
  assert.doesNotMatch(component, /data-radial-pop-in/);
  assert.doesNotMatch(css, /radial-icon-pop-in|data-radial-pop-in/);
  assert.match(css, /\[data-radial-gesture-active="true"\] \.radial-tool-motion-icon/);
  assert.match(css, /@keyframes radial-arc-open/);
  assert.match(css, /@keyframes radial-arc-close/);
  assert.match(css, /\.radial-mate-fixed-arc\[data-radial-visible="false"\][\s\S]*?pointer-events:\s*none/);
  assert.match(css, /\.radial-mate-tool-half\[data-radial-visible="false"\][\s\S]*?radial-tool-arc-close/);
  assert.match(css, /@keyframes radial-opening-ripple/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.radial-opening-ripple/);
  assert.match(css, /\[data-toolbar-theme="light"\] \.radial-opening-ripple/);
  assert.match(css, /\[data-toolbar-theme="dark"\] \.radial-opening-ripple/);
  assert.match(css, /\.radial-opening-ripple[\s\S]*?pointer-events:\s*none/);
});

test('Huawei radial swipes continuously across entries instead of stepping by whole icons', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /mateIndex! - mateScrollOffset/);
  assert.match(component, /closedScrollFraction = normalizedClosedScrollOffset - closedFirstIndex/);
  assert.match(component, /index - closedScrollFraction/);
});

test('touch taps on Huawei tool arcs and edge shortcuts keep a larger margin before swipe capture', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(component, /radialSwipeStartThreshold\(\{\s*pointerType:\s*nativeEvent\.pointerType,\s*startsOnButton:\s*isArcToolButton/s);
  assert.match(component, /startsOnButton:\s*st\.startsOnButton,\s*fallbackThreshold:\s*12/s);
  assert.match(component, /visibleMateToolEntries\.map\(\(\{ entry, index \}\) => renderRadialEntry\(entry, index, index, 'tool'\)\)/);
  assert.match(component, /visibleMateFixedEntries\.map\(\(\{ entry, index \}\) => renderRadialEntry\(entry, index, index, 'fixed'\)\)/);
  assert.match(component, /if \(entry\.option && entry\.active\) toggleFly\(entry\.option, event\)/);
  assert.match(component, /if \(entry\.option && active\) \{\s*toggleFly\(entry\.option, event\);/s,
    'the collapsed shortcuts retain their direct active-tool settings action');
});

test('MatePad arc animation choices are shared, persisted, and previewable', async () => {
  const [component, settings, picker, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/settings-center.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/components/matepad-arc-animation-picker.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);
  assert.match(component, /matepadArcOpenAnimation: 'ripple'/);
  assert.match(component, /matepadArcOpenAnimation: value\?\.matepadArcOpenAnimation === 'expand'[\s\S]*?value\.matepadArcOpenAnimation : 'ripple'/);
  assert.match(component, /data-radial-animation=\{isMate \? p\.presentation\.matepadArcOpenAnimation : undefined\}/);
  assert.match(settings, /MatepadArcAnimationPicker value=\{toolbarPresentation\.matepadArcOpenAnimation\}/);
  for (const animation of ['ripple', 'expand', 'accordion', 'slide', 'spring', 'fade', 'none']) {
    assert.match(picker, new RegExp(`id: '${animation}'`));
  }
  for (const animation of ['expand', 'accordion', 'slide', 'spring', 'fade', 'none']) {
    assert.match(css, new RegExp(`data-radial-animation="${animation}"`));
  }
  assert.match(css, /@keyframes radial-opening-ripple/);
  assert.match(picker, /One choice applies to both arcs/);
});

test('edge tap opens the first Huawei arc without changing drag and hides the center tool-name tooltip', async () => {
  const component = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  const clickStart = component.indexOf('const onRadialCenterClick =');
  const effectStart = component.indexOf('useLayoutEffect(() => {', clickStart);
  const clickHandler = component.slice(clickStart, effectStart);

  assert.match(clickHandler, /if \(edgeTucked\) \{[\s\S]*?setEdgeTuckExpanded\(true\);[\s\S]*?setMateRadialLevel\(1\);[\s\S]*?return;/);
  assert.match(component, /const edgeRadialExpanded = isEdgeRadialExpanded\(mateRadialLevel, edgeTuckExpanded\)/);
  assert.match(component, /mateRadialLevel === 0 \|\| drag \|\| edgeRadialExpanded/);
  assert.match(component, /onPointerDown=\{onRadialCenterPointerDown\} onPointerMove=\{onRadialCenterPointerMove\}/);
  assert.doesNotMatch(component, /radial-closed-half-arc/);

  const closedMateStart = component.indexOf('{!open && isMate && <>');
  const centerButtonStart = component.indexOf('<button type="button" data-testid="button-radial-open"', closedMateStart);
  const centerButtonEnd = component.indexOf('</button>', centerButtonStart) + '</button>'.length;
  const centerButtonMarkup = component.slice(centerButtonStart, centerButtonEnd);
  const afterCenterButton = component.slice(centerButtonEnd, centerButtonEnd + 160);
  assert.match(centerButtonMarkup, /aria-label/);
  assert.doesNotMatch(afterCenterButton, /TooltipContent|Current tool:|الأداة الحالية:/);
});
