import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const source = await readFile(resolve(import.meta.dirname, '../components/annotation-layer.tsx'), 'utf8');
const overlaySource = await readFile(resolve(import.meta.dirname, '../components/desktop-drawing-overlay-window.tsx'), 'utf8');
const workspaceSource = await readFile(resolve(import.meta.dirname, '../pages/workspace.tsx'), 'utf8');
const annotationsSource = await readFile(resolve(import.meta.dirname, './annotations.ts'), 'utf8');

test('recognition covers pen, pencil, marker, and highlighter strokes after a stationary hold', () => {
  const hold = source.slice(source.indexOf('const updateShapePreviewWhileInContact'), source.indexOf('const selSet'));
  const pointerMove = source.slice(source.indexOf('const onPointerMove'), source.indexOf('const onPointerUp'));
  const pointerUp = source.slice(source.indexOf('const onPointerUp'), source.indexOf('const cancelPointer'));
  assert.match(hold, /window\.setTimeout/);
  assert.doesNotMatch(hold, /stroke\.type !== 'pen'/);
  assert.match(hold, /currentStroke\.type !== 'pen' && currentStroke\.type !== 'highlight'/);
  assert.match(hold, /isSmartShapeHoldStable\(\{/);
  assert.match(hold, /activePointerId: active\?\.id/);
  assert.match(hold, /setDraft\(makeRecognizedAnnotation\(completed, finalShape, pressureWidthFactor\)\)/);
  assert.match(pointerMove, /nd\.type === 'pen' \|\| nd\.type === 'highlight'\)\s*&& updateShapePreviewWhileInContact\(nd, e\.pointerId\)/);
  assert.match(pointerUp, /clearActiveShapeHoldTimer\(\)/);
  assert.match(pointerUp, /heldShapePreview\?\.stroke\.id === completed\.id/);
  assert.match(pointerUp, /commitRecognizedShape\(heldShapePreview\.stroke, heldShapePreview\.shape/);
  assert.doesNotMatch(pointerUp, /recognizeSmartShape/);
  assert.match(source, /clearActiveShapeHoldTimer\(\);\s*recognizedShapePreview\.current = null/);
  assert.match(source, /stroke\.type === 'highlight' \? \{ highlightInk: true \} : \{\}/);
  assert.match(source, /setRestoreStroke\(\{ ids: \[converted\.id\], stroke \}\)/);
  assert.match(source, /onSelect\(\[converted\.id\]\);[\s\S]*?onToolChange\('select'\)/);
});

test('PDF and whiteboard pages share the same configured annotation layer', () => {
  assert.match(workspaceSource, /layer=\{layer\}/);
  assert.match(workspaceSource, /kind=\{meta!\.kind\}/);
  assert.match(workspaceSource, /smartShapeSettings=\{smartShapeSettings\}/);
  assert.match(workspaceSource, /smartShapeSettings=\{p\.smartShapeSettings\}/);
  assert.match(workspaceSource, /androidAutoInputRouting=\{p\.androidAutoInputRouting/);
});

test('pointer drawing orders coalesced samples and preserves fast but bounded movement gaps', () => {
  const pointerMove = source.slice(source.indexOf('const onPointerMove'), source.indexOf('const onPointerUp'));
  assert.match(pointerMove, /orderAndDedupePointerSamples\(events, e\.nativeEvent\)/);
  assert.match(pointerMove, /const elapsedMs = ev\.timeStamp - \(g\.lt/);
  assert.match(pointerMove, /shouldStartNewPenSegment\(/);
  assert.match(pointerMove, /g\.lt = ev\.timeStamp/);
});

test('recognized strokes resume their ink family; other temporary selections safely fall back to pen', () => {
  assert.match(source, /commitObjects\(\[\.\.\.objectsRef\.current, d\]\);\s*onSelect\(\[d\.id\]\);\s*onToolChange\('select'\)/);
  assert.match(source, /function inkToolForTemporarySelection\(style\?: TemporarySelectionReturnStyle \| null\): Tool \{\s*if \(!style\) return 'pen'/);
  assert.match(source, /if \(style\.type === 'highlight' \|\| style\.brush === 'marker'\) return 'highlight'/);
  assert.match(source, /return drawingToolForBrush\(style\.brush \?\? 'pen'\)/);
  assert.match(source, /onSelect\(hit \? \[hit\.id\] : \[\]\);[\s\S]*?onToolChange\(inkToolForTemporarySelection\(style\)\)/);
});

test('first blank contact after shape recognition exits selection without drawing', () => {
  const selection = source.slice(
    source.indexOf("} else if (pointerTool === 'select')"),
    source.indexOf("} else if (pointerTool === 'text')"),
  );
  assert.match(source, /const returnStyle: TemporarySelectionReturnStyle = \{[\s\S]*?type: stroke\.type,[\s\S]*?pressureSensitivity: profile\.pressureSensitivity/);
  assert.match(source, /onTemporarySelectionReturnStyleChange\?\.\(returnStyle\)/);
  assert.match(selection, /const resumeStyle = temporarySelectionReturnStyle \?\? temporarySelectionReturnStyleRef\.current/);
  assert.match(selection, /const resumeTool = inkToolForTemporarySelection\(resumeStyle\)/);
  assert.match(selection, /onToolChange\(resumeTool\);\s*if \(resumeStyle\) \{/);
  const dismissStart = selection.indexOf('if (resumeStyle) {');
  const dismissEnd = selection.indexOf('return;', dismissStart);
  const nextStroke = selection.indexOf('const stroke: StrokeObj', dismissStart);
  assert.ok(dismissStart >= 0 && dismissEnd > dismissStart && nextStroke > dismissEnd);
  assert.doesNotMatch(selection.slice(dismissStart, dismissEnd), /draftRef\.current = stroke|setDraft\(stroke\)/);
  assert.match(selection, /activePointer\.current = null;\s*gesture\.current = null/);
  assert.match(selection, /releasePointerCapture\(e\.pointerId\)/);
  assert.match(selection, /gesture\.current\.kind = resumeTool === 'highlight'/);
  assert.match(selection, /color,\s*width,/);
  assert.match(selection, /draftRef\.current = stroke;\s*setDraft\(stroke\)/);
  assert.match(selection, /if \(e\.shiftKey \|\| persistentSelectionMode\)\s*\{[\s\S]*?gesture\.current\.kind = 'lasso'/);
  assert.match(selection, /selectedObjects\.some\(\(object\) => hitTest\(object, p\.x, p\.y, tol\)\)/);
});

test('manual select stays active and supports lasso and additive multi-selection', () => {
  const selection = source.slice(
    source.indexOf("} else if (pointerTool === 'select')"),
    source.indexOf("} else if (pointerTool === 'text')"),
  );
  assert.match(source, /persistentSelectionMode\?: boolean/);
  assert.match(selection, /const additive = persistentSelectionMode && e\.shiftKey/);
  assert.match(selection, /gesture\.current\.additive = additive/);
  const pointerUp = source.slice(source.indexOf('const onPointerUp'), source.indexOf('const cancelPointer'));
  assert.match(pointerUp, /if \(persistentSelectionMode\) onSelect\(\[\]\)/);
  assert.match(pointerUp, /else clearSelectionAndReturnToInkTool\(hit\)/);
  assert.match(pointerUp, /onSelect\(g\.additive \? \[\.\.\.new Set\(\[\.\.\.selected, \.\.\.lassoIds\]\)\] : lassoIds\)/);
  assert.match(workspaceSource, /persistentSelectionMode=\{persistentSelectionMode\}/);
  assert.match(workspaceSource, /temporarySelectionReturnStyle=\{temporarySelectionReturnStyle\}/);
  assert.match(workspaceSource, /onTemporarySelectionReturnStyleChange=\{setTemporarySelectionReturnStyle\}/);
  assert.match(workspaceSource, /const setAnnotationTool = useCallback\([\s\S]*?setTool\(tool, tool === 'select'\)/);
  assert.match(overlaySource, /temporarySelectionReturnStyle=\{temporarySelectionReturnStyle\}/);
  assert.match(overlaySource, /onTemporarySelectionReturnStyleChange=\{setTemporarySelectionReturnStyle\}/);
});

test('selecting another object keeps selection active', () => {
  const selection = source.slice(
    source.indexOf("} else if (pointerTool === 'select')"),
    source.indexOf("} else if (pointerTool === 'text')"),
  );
  const hitBranchStart = selection.indexOf('const hit = topHit');
  const hitBranchEnd = selection.indexOf('\n        } else {', hitBranchStart);
  const hitBranch = selection.slice(hitBranchStart, hitBranchEnd);
  assert.match(hitBranch, /if \(hit\) \{\s*selectHit\(hit, e\.shiftKey\);\s*gesture\.current\.kind = 'move';/);
  assert.doesNotMatch(hitBranch, /onToolChange/);
});

test('new angle annotations stay linked so rays, arc, and measurement update together', () => {
  assert.match(source, /id: uid\(\), type: 'angle', \.\.\.construction/);
  assert.match(source, /geometryHandlePositions\(displaySelectedGeometry\)/);
  assert.match(source, /setAngleDegrees\(next, angleDegrees\)/);
  assert.match(source, /data-testid="editable-angle"/);
  assert.match(source, /data-testid="angle-measurement-label"/);
  assert.match(source, /fontSize={Math\.max\(7, metrics\.label\.fontSize \* 0\.78\)}/);
  assert.match(source, /fontFamily={TEXT_FONT} fill={color} fillOpacity={strokeOpacity}/);
  assert.match(source, /fill={angleConstruction\.color} fontSize={Math\.max\(7, anglePreviewMetrics\.label\.fontSize \* 0\.78\)}/);
  assert.doesNotMatch(source, /angle-live-measurement-bg|fill="#17212b" stroke="#fff"/);
  assert.match(source, /data-testid="angle-live-measurement"/);
});

test('recognized axes are square and show a non-arc measurement only while selected', () => {
  const polylineRenderer = source.slice(source.indexOf("case 'polyline':"), source.indexOf("case 'angle':"));
  assert.doesNotMatch(polylineRenderer, /AngleMeasurement/);
  assert.match(source, /const selectedPolylineAngle = displaySelectedGeometry\?\.type === 'polyline' \? angleFromPolyline\(displaySelectedGeometry\) : null/);
  assert.match(source, /selectedPolylineAngle && displaySelectedGeometry\?\.type === 'polyline'[\s\S]*?showArc=\{false\}[\s\S]*?showRightAngleMarker/);
  assert.match(source, /rightAngleMarkerPoints\(angle\)/);
  assert.doesNotMatch(annotationsSource, /if \(angle && hitTest\(angle, x, y, tol\)\)/);
});

test('recognized axes are saved, selected, and restored from the same normalized geometry', () => {
  const conversion = source.slice(source.indexOf('const makeRecognizedAnnotation'), source.indexOf('const updateShapePreviewWhileInContact'));
  const commit = source.slice(source.indexOf('const commitRecognizedShape'), source.indexOf('const updateShapePreviewWhileInContact'));
  assert.match(conversion, /type: shape\.type === 'triangle' \? 'triangle' : 'polyline'/);
  assert.match(conversion, /points: shape\.points \?\? \[\]/);
  assert.doesNotMatch(conversion, /smooth:\s*true/);
  assert.match(commit, /commitObjects\(\[\.\.\.objectsRef\.current, converted\]\)/);
  assert.match(commit, /onSelect\(\[converted\.id\]\)/);
  assert.match(commit, /setRestoreStroke\(\{ ids: \[converted\.id\], stroke \}\)/);
  assert.doesNotMatch(commit, /commitObjects\(\[\.\.\.objectsRef\.current, stroke\]\)/);
});

test('selected geometry exposes rotation, fill, border, and angle controls', () => {
  assert.match(source, /data-testid=\{displaySelectedGeometry\.type === 'polyline' && displaySelectedGeometry\.crystal\s+\? 'geometry-3d-rotation-handle' : 'geometry-rotation-handle'\}/);
  assert.match(source, /data-testid="geometry-properties"/);
  assert.match(source, /aria-label="شفافية التعبئة"/);
  assert.match(source, /aria-label="نمط الحدود"/);
});
