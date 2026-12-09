import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { arrowHead, hasVariableWidthFactors, inkNibWidthFactors, normalizeShapeOpacity, offsetStrokePoints, polylineArrowHead, simplifyStroke, smoothStrokePath, sweptNibOutline } from './annotations.ts';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';
import { fitStrokeToCurve } from './smart-curves.mjs';

const annotationLayer = await readFile(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
const penSettingsDialog = await readFile(new URL('../components/pen-settings-dialog.tsx', import.meta.url), 'utf8');
const toolbar = await readFile(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const settings = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
globalThis.React = React;
const { AnnShape, StaticAnnotations } = await import('../components/annotation-layer.tsx');
const { PenStroke } = await import('../components/annotation-pen-stroke.tsx');

test('shape recognition waits for a stationary pen contact and does not start after pen-up', () => {
  const move = annotationLayer.slice(annotationLayer.indexOf('const onPointerMove'), annotationLayer.indexOf('const onPointerUp'));
  const up = annotationLayer.slice(annotationLayer.indexOf('const onPointerUp'), annotationLayer.indexOf('const cancelPointer'));
  assert.match(move, /updateShapePreviewWhileInContact\(nd, e\.pointerId\)/);
  assert.match(annotationLayer, /setDraft\(makeRecognizedAnnotation\(completed, finalShape, pressureWidthFactor\)\)/);
  assert.match(up, /clearActiveShapeHoldTimer\(\)/);
  assert.match(up, /heldShapePreview\?\.stroke\.id === completed\.id/);
  assert.doesNotMatch(up, /recognizeSmartShape/);
  assert.match(settings, /رفع القلم أو الحركة قبل انتهائها يلغي التحويل/);
});

test('recognized right angles render as two straight SVG segments instead of a smoothed curve', () => {
  const firstArm = Array.from({ length: 16 }, (_, index) => {
    const t = index / 15;
    return { x: 12 * Math.sin(Math.PI * t) * t, y: 230 * (1 - t) };
  });
  const secondArm = Array.from({ length: 20 }, (_, index) => ({ x: 240 * index / 19, y: 0 })).slice(1);
  const recognized = recognizeSmartShape([...firstArm, ...secondArm].flatMap(({ x, y }) => [x, y]));
  assert.equal(recognized?.type, 'axes');
  const render = (extra = {}) => renderToStaticMarkup(React.createElement(AnnShape, {
    o: { id: 'right-angle', type: 'polyline', color: '#167b7e', width: 3, points: recognized.points, ...extra },
  }));
  const svg = render({ straightSegments: true });
  const path = svg.match(/<path d="([^"]+)"/)?.[1];
  assert.ok(path);
  assert.ok(path.startsWith('M'));
  assert.equal((path.match(/L/g) ?? []).length, 2);
  assert.doesNotMatch(path, /Q|C/);
  assert.doesNotMatch(render(), /Q|C/);
  assert.match(render({ points: [0, 0, 20, 5, 40, 30] }), /Q/);
});

test('pen settings test workspace renders strokes with the annotation SVG renderer', () => {
  assert.match(penSettingsDialog, /import \{ PenStroke \} from '@\/components\/annotation-pen-stroke'/);
  assert.match(penSettingsDialog, /<PenStroke key=\{stroke\.id\} o=\{stroke\} \/>/);
  assert.match(penSettingsDialog, /<PenStroke o=\{draftStroke\} \/>/);
  assert.match(annotationLayer, /case 'pen':\s+return <PenStroke o=\{\{ \.\.\.o, color \}\} \/>/);
  assert.match(penSettingsDialog, /data-testid="pen-test-surface"/);
  assert.doesNotMatch(penSettingsDialog, /ctx\.lineTo\(filtered\.x, filtered\.y\)/);
});

test('the test workspace stroke body matches the exact renderer used by annotation shapes', () => {
  const stroke = { id: 'test-pen', type: 'pen', brush: 'fountain', color: '#0f6e73', width: 5, points: [0, 0, 12, 4, 24, 14] };
  assert.equal(
    renderToStaticMarkup(React.createElement(PenStroke, { o: stroke })),
    renderToStaticMarkup(React.createElement(AnnShape, { o: stroke })),
  );
});

test('the shape gallery exposes a curved-arrow tool and dotted line styling', () => {
  assert.match(toolbar, /'curved-arrow': \{ icon: MoveUpRight, ar: 'سهم منحني'/);
  assert.match(toolbar, /tools: \[[^\]]*'curved-arrow'/);
  assert.match(annotationLayer, /lineStyle === 'dotted'/);
  assert.match(annotationLayer, /<option value="dotted">منقطة<\/option>/);
  assert.match(annotationLayer, /polylineArrowHead\(o\)/);
});

test('the new curve tool exposes three modes and renders saved geometry as a cubic vector path', () => {
  assert.match(toolbar, /curve: \{ icon: Spline, ar: 'منحنى'/);
  assert.match(toolbar, /value=\{style\.curveMode \?\? 'freehand'\}/);
  assert.match(toolbar, /value="freehand"/);
  assert.match(toolbar, /value="bezier"/);
  assert.match(toolbar, /value="custom"/);
  const curve = {
    id: 'curve-test', type: 'curve', mode: 'custom', color: '#0f6e73', width: 4, opacity: 0.8,
    strokeOpacity: 0.7, anchors: fitStrokeToCurve([0, 0, 12, 35, 30, 52, 55, 45, 78, 20], 'custom'),
  };
  const markup = renderToStaticMarkup(React.createElement(AnnShape, { o: curve }));
  assert.match(markup, /data-testid="editable-curve"/);
  assert.match(markup, /d="M[^"]+C/);
  assert.match(markup, /stroke="#0f6e73"/);
  assert.match(markup, /stroke-width="4"/);
  const exportedSvg = renderToStaticMarkup(React.createElement(StaticAnnotations, { objects: [curve], w: 320, h: 220 }));
  assert.match(exportedSvg, /<svg[^>]*viewBox="0 0 320 220"/);
  assert.match(exportedSvg, /<path[^>]*d="M[^"]+C/);
  const pointerMove = annotationLayer.slice(annotationLayer.indexOf('const onPointerMove'), annotationLayer.indexOf('const onPointerUp'));
  const pointerUp = annotationLayer.slice(annotationLayer.indexOf('const onPointerUp'), annotationLayer.indexOf('const cancelPointer'));
  assert.match(pointerMove, /g\.kind === 'pen' \|\| g\.kind === 'pencil' \|\| g\.kind === 'highlight' \|\| g\.kind === 'curve'/);
  assert.match(pointerMove, /g\.kind !== 'curve' &&/);
  assert.match(pointerUp, /fitStrokeToCurve\(completed\.points, g\.curveMode \?\? 'freehand'\)/);
  assert.match(pointerUp, /hasVariablePressure\(g\)/);
  assert.match(annotationLayer, /دبل كليك على الخط لإضافة نقطة/);
});

test('the regular pen stays separate while highlighter settings switch between marker and highlighter', () => {
  assert.match(toolbar, /data-testid="highlight-mode-switcher"/);
  assert.match(toolbar, /p\.onDrawingProfileChange\('highlight', \{ highlightVariant: 'marker' \}\)/);
  assert.match(toolbar, /p\.onDrawingProfileChange\('highlight', \{ highlightVariant: 'highlighter' \}\)/);
  assert.match(toolbar, /highlightVariant === 'marker' \? 'marker' : 'highlight'/);
  assert.match(toolbar, /isPencil \? PENCIL_BRUSHES : PEN_BRUSHES/);
  assert.doesNotMatch(toolbar, /p\.onBrush\('marker'\);\s*p\.onTool\('pen'\)/);
  assert.match(annotationLayer, /const highlightMarkerMode = pointerTool === 'highlight' && drawingProfile\.highlightVariant === 'marker'/);
  assert.match(annotationLayer, /brush: 'marker', brushPresetId: brushPresetId \?\? undefined, opacity: Math\.max\(0, Math\.min\(1, drawingProfile\.opacity \/ 100\)\)/);
  assert.match(toolbar, /اختر الشكل ثم اسحب بالماوس أو القلم لرسمه/);
  assert.match(workspace, /const setTool = useCallback\(\(tool: Tool(?:,\s*temporarySelection = false)?\) => \{[\s\S]*?switchInputMode\('write'\)/);
  assert.match(annotationLayer, /const pointerTool = penEraser \? 'eraser' : movingSelectedObjectInScroll \? 'select' : tool/);
  assert.match(annotationLayer, /g\.kind === 'triangle' && draftRef\.current\?\.type === 'triangle'/);
  assert.match(annotationLayer, /\['line', 'arrow', 'rect', 'ellipse', 'circle', 'angle-first', 'angle-second'\]\.includes\(g\.kind\)/);
});

test('ink, fountain, felt-tip, brush, and graphite tools render with distinct stroke behavior', () => {
  const renderBrush = (brush, widths) => renderToStaticMarkup(React.createElement(AnnShape, {
    o: { id: brush, type: 'pen', brush, color: '#154f82', width: 4, points: [0, 0, 15, 8, 30, 0], ...(widths ? { widths } : {}) },
  }));
  const ballpoint = renderBrush('pen');
  const fountain = renderBrush('fountain');
  const feltTip = renderBrush('felt-tip');
  const brushWithoutPressure = renderBrush('brush');
  const brush = renderBrush('brush', [0.6, 1, 0.7]);
  const pencil = renderBrush('pencil');
  const pencil2b = renderBrush('pencil-2b');
  const marker = renderBrush('marker');
  const pressureBallpoint = renderBrush('pen', [0.6, 1, 0.7]);
  const pressureFountain = renderBrush('fountain', [0.6, 1, 0.7]);
  const pressureBrush = renderBrush('brush', [0.6, 1, 0.7]);
  const pressureMarker = renderBrush('marker', [0.6, 1, 0.7]);
  const pressurePencil = renderBrush('pencil', [0.6, 1, 0.7]);
  const pressureFeltTip = renderBrush('felt-tip', [0.6, 1, 0.7]);
  const highlighter = renderToStaticMarkup(React.createElement(AnnShape, {
    o: { id: 'highlighter', type: 'highlight', color: '#154f82', width: 4, opacity: 0.88, points: [0, 0, 15, 8, 30, 0] },
  }));
  const constantPressure = [0.9, 0.9, 0.9];
  assert.match(ballpoint, /stroke-width="4"/);
  assert.match(fountain, /fill-opacity="1"/);
  assert.match(feltTip, /stroke-width="5\.92"/);
  assert.match(brush, /stroke="#fff" stroke-opacity="0\.2"/);
  assert.doesNotMatch(brush, /stroke-dasharray=/);
  assert.notEqual(ballpoint, fountain);
  assert.notEqual(fountain, feltTip);
  assert.notEqual(fountain, brush);
  assert.notEqual(ballpoint, marker);
  assert.notEqual(pressureBallpoint, pressureFountain);
  assert.notEqual(pressureFountain, pressureFeltTip);
  assert.notEqual(pressureFountain, pressureBrush);
  assert.notEqual(pressureMarker, pressureBallpoint);
  assert.equal(renderBrush('fountain', constantPressure), fountain);
  assert.equal(renderBrush('felt-tip', constantPressure), feltTip);
  assert.equal(renderBrush('brush', constantPressure), brushWithoutPressure);
  assert.notEqual(pencil, pencil2b);
  assert.match(marker, /fill="#154f82" fill-opacity="0\.94"/);
  assert.match(pressurePencil, /stroke-dasharray=/);
  assert.match(pressureFeltTip, /fill-opacity="0\.26"/);
  assert.notEqual(highlighter, ballpoint);
  assert.notEqual(highlighter, marker);
  assert.equal(new Set([ballpoint, fountain, feltTip, brushWithoutPressure, pencil, pencil2b, marker, highlighter]).size, 8);
});

test('fountain, brush, and chisel marker vary across the same stroke body without pressure', () => {
  const points = [0, 0, 10, 0, 20, 0, 25, 5, 25, 15, 20, 20, 10, 20, 0, 20];
  const fountain = inkNibWidthFactors(points, undefined, 'fountain');
  const brush = inkNibWidthFactors(points, undefined, 'brush');
  const marker = inkNibWidthFactors(points, undefined, 'marker');
  const pressure = [0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3];
  const pressuredFountain = inkNibWidthFactors(points, pressure, 'fountain');
  const pressuredBrush = inkNibWidthFactors(points, pressure, 'brush');
  const rotatedFountain = inkNibWidthFactors(points, pressure, 'fountain', [], 42, new Array(8).fill(70));
  const tiltedBrush = inkNibWidthFactors(points, pressure, 'brush', [], undefined, undefined, [0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1]);
  const range = (values) => Math.max(...values) - Math.min(...values);
  assert.ok(range(fountain) > 0.4, `fountain body width range: ${range(fountain)}`);
  assert.ok(range(brush) > 0.4, `brush body width range: ${range(brush)}`);
  assert.ok(range(marker) > 0.3, `marker body width range: ${range(marker)}`);
  assert.notDeepEqual(fountain, brush);
  assert.notDeepEqual(fountain, marker);
  assert.notDeepEqual(brush, marker);
  assert.notDeepEqual(pressuredFountain, fountain);
  assert.notDeepEqual(pressuredBrush, brush);
  assert.notDeepEqual(rotatedFountain, pressuredFountain, 'reported nib rotation changes the body profile');
  assert.notDeepEqual(tiltedBrush, pressuredBrush, 'reported tilt adds width variation without replacing pressure');
  assert.equal(hasVariableWidthFactors([0.9, 0.9, 0.9]), false);
  assert.equal(hasVariableWidthFactors([0.6, 1, 0.7]), true);
  assert.equal(offsetStrokePoints(points, 0.7).length, points.length);
  assert.notDeepEqual(offsetStrokePoints(points, 0.7), points);
});

test('Round, Flat, and Chisel render distinct geometry and flat width follows nib bearing', () => {
  const points = [0, 0, 12, 2, 24, 7, 36, 14, 48, 20, 60, 21, 72, 17, 84, 8];
  const widths = [0.62, 0.68, 0.74, 0.82, 0.9, 0.82, 0.74, 0.66];
  const render = (brush) => renderToStaticMarkup(React.createElement(AnnShape, {
    o: { id: `tip-${brush}`, type: 'pen', brush, color: '#154f82', width: 18, points, widths },
  }));
  const round = render('pen');
  const flat = render('fountain');
  const chisel = render('marker');
  assert.notEqual(round, flat);
  assert.notEqual(flat, chisel);
  assert.match(flat, /<path d="M[^"]+" fill="#154f82"/);
  assert.match(chisel, /<path d="M[^"]+" fill="#154f82" fill-opacity="0\.94"/);

  const bounds = (outline) => {
    const numbers = (outline.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    const xs = numbers.filter((_, index) => index % 2 === 0);
    const ys = numbers.filter((_, index) => index % 2 === 1);
    return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  };
  const horizontal = sweptNibOutline([0, 0, 100, 0], undefined, 20, { kind: 'flat', angleDegrees: 0 });
  const vertical = sweptNibOutline([0, 0, 0, 100], undefined, 20, { kind: 'flat', angleDegrees: 0 });
  assert.ok(Math.abs(bounds(horizontal).height - 2) < 0.1, `horizontal flat width: ${bounds(horizontal).height}`);
  assert.ok(Math.abs(bounds(vertical).width - 20) < 0.1, `vertical flat width: ${bounds(vertical).width}`);
  assert.notEqual(horizontal, vertical, 'rotating the movement relative to the flat nib must alter the footprint');
  const chiselHorizontal = sweptNibOutline([0, 0, 100, 0], undefined, 20, { kind: 'chisel', angleDegrees: 20 });
  const chiselVertical = sweptNibOutline([0, 0, 0, 100], undefined, 20, { kind: 'chisel', angleDegrees: 20 });
  assert.ok(bounds(chiselVertical).width > bounds(chiselHorizontal).height + 7,
    "the chisel's projected width must follow its fixed face orientation");
  const pressureOutline = sweptNibOutline([0, 0, 100, 0], [0.5, 1], 20, { kind: 'flat', angleDegrees: 0 });
  assert.notEqual(pressureOutline, horizontal, 'reported pressure must scale the same geometric tip');
  const rotatedNib = sweptNibOutline([0, 0, 100, 0], undefined, 20, { kind: 'flat', angleDegrees: 0 }, [], [90, 90], [0, 0]);
  const tiltedNib = sweptNibOutline([0, 0, 100, 0], undefined, 20, { kind: 'flat', angleDegrees: 0 }, [], [0, 0], [0.8, 0.8]);
  assert.notEqual(rotatedNib, horizontal, 'reported nib rotation must rotate its actual footprint');
  assert.notEqual(tiltedNib, horizontal, 'reported tilt must alter the actual nib face geometry');
  const separated = sweptNibOutline([0, 0, 10, 0, 90, 0, 100, 0], undefined, 20,
    { kind: 'chisel', angleDegrees: 30 }, [2]);
  assert.equal((separated.match(/M/g) ?? []).length, 2, 'discontinuous samples must remain separate subpaths');
  const exported = renderToStaticMarkup(React.createElement(StaticAnnotations, {
    objects: [{ id: 'flat-export', type: 'pen', brush: 'fountain', color: '#154f82', width: 18, points }],
    w: 320, h: 160,
  }));
  assert.match(exported, /<path d="M[^"]+" fill="#154f82"/);
});

test('stroke simplification keeps pressure, nib rotation, tilt, and breaks aligned', () => {
  const simplified = simplifyStroke(
    [0, 0, 0.2, 0.2, 10, 0, 10.2, 0.2, 20, 0],
    [0.7, 0.8, 0.9, 1, 1.1],
    1,
    [2],
    { nibRotations: [5, 15, 25, 35, 45], tilts: [0.1, 0.2, 0.3, 0.4, 0.5] },
  );
  assert.deepEqual(simplified.points, [0, 0, 0.2, 0.2, 10, 0, 20, 0]);
  assert.deepEqual(simplified.breaks, [2]);
  assert.deepEqual(simplified.widths, [0.7, 0.8, 0.9, 1.1]);
  assert.deepEqual(simplified.nibRotations, [5, 15, 25, 45]);
  assert.deepEqual(simplified.tilts, [0.1, 0.2, 0.3, 0.5]);
});

test('curved arrows use a smooth path and small arrowheads', () => {
  const path = smoothStrokePath([0, 0, 10, 12, 20, 0]);
  assert.match(path, /Q/);
  assert.match(path, /L20 0$/);
  assert.match(polylineArrowHead({ points: [0, 0, 20, 10], width: 2 }), /^M20 10L/);
  const coordinates = arrowHead({ x1: 0, y1: 0, x2: 20, y2: 0, width: 2, color: '#000', type: 'arrow', id: 'test' })
    .match(/^M20 0L([-\d.]+) ([-\d.]+)/);
  assert.ok(coordinates);
  assert.ok(Math.hypot(Number(coordinates[1]) - 20, Number(coordinates[2])) < 7);
});

test('shape opacity defaults old annotations to opaque and safely clamps new values', () => {
  assert.equal(normalizeShapeOpacity(undefined), 1);
  assert.equal(normalizeShapeOpacity(Number.NaN), 1);
  assert.equal(normalizeShapeOpacity(0.42), 0.42);
  assert.equal(normalizeShapeOpacity(2), 1);
  assert.equal(normalizeShapeOpacity(-1), 0);
});

test('quick opacity is stored on created and recognized shapes and applied by the SVG renderer', () => {
  assert.match(annotationLayer, /shapeAnnotationStyle\(shapeToolSettings, shape, activeShapeOpacity\)/);
  assert.match(annotationLayer, /opacity: stroke\.opacity \?\? 1/);
  assert.match(annotationLayer, /normalizeShapeOpacity\('opacity' in o \? o\.opacity : undefined\)/);
  assert.match(annotationLayer, /opacity=\{objectOpacity\}/);
  assert.match(annotationLayer, /opacity=\{objectOpacity \* strokeOpacity\}/);
  assert.match(annotationLayer, /opacity: d\.opacity \?\? activeShapeOpacity/);
  assert.match(annotationLayer, /id: uid\(\), type: 'angle', \.\.\.construction/);
  assert.match(toolbar, /supportsOpacity=\{p\.tool === 'pen' \|\| p\.tool === 'pencil' \|\| p\.tool === 'highlight' \|\| p\.tool === 'text' \|\| SHAPES\.includes\(p\.tool as ShapeTool\)\}/);
  assert.match(toolbar, /activeOpacity=\{SHAPES\.includes\(p\.tool as ShapeTool\) \? p\.shapeOpacity : p\.tool === 'text' \? p\.textOpacity : p\.drawingProfile\.opacity\}/);
});

test('new shape alpha and existing fill/stroke alpha compose in rendered SVG without changing old records', () => {
  const markup = (o) => renderToStaticMarkup(React.createElement(AnnShape, { o }));
  assert.match(markup({ id: 'old-line', type: 'line', color: '#112233', width: 2, x1: 1, y1: 2, x2: 20, y2: 30 }), /opacity="1"/);
  assert.match(markup({
    id: 'arrow', type: 'arrow', color: '#112233', width: 2, x1: 1, y1: 2, x2: 20, y2: 30, opacity: 0.4, strokeOpacity: 0.5,
  }), /<g opacity="0\.2">/);
  assert.match(markup({
    id: 'rect', type: 'rect', color: '#112233', width: 2, x1: 1, y1: 2, x2: 20, y2: 30, opacity: 0.35, fillOpacity: 0.6, strokeOpacity: 0.7,
  }), /<g opacity="0\.35"[^>]*>[\s\S]*fill-opacity="0\.6" stroke="#112233" stroke-opacity="0\.7"/);
  assert.match(markup({
    id: 'angle', type: 'angle', color: '#112233', width: 2, opacity: 0.25,
    vertex: { x: 0, y: 0 }, firstEnd: { x: 20, y: 0 }, secondEnd: { x: 0, y: 20 },
  }), /<g data-testid="editable-angle" opacity="0\.25">/);
  const saved = JSON.parse(JSON.stringify({
    id: 'saved-rect', type: 'rect', color: '#112233', width: 2, x1: 1, y1: 2, x2: 20, y2: 30, opacity: 0.35,
  }));
  const exportOverlay = renderToStaticMarkup(React.createElement(StaticAnnotations, { objects: [saved], w: 100, h: 100 }));
  assert.match(exportOverlay, /<svg[^>]*viewBox="0 0 100 100"[\s\S]*<g opacity="0\.35"/);
});

test('quick-color opacity is saved on new text, keeps old text opaque, and survives SVG export', () => {
  const markup = (o) => renderToStaticMarkup(React.createElement(AnnShape, { o }));
  const legacyText = { id: 'legacy-text', type: 'text', color: '#112233', size: 20, x: 2, y: 4, text: 'Old note', width: 70 };
  const translucentText = { ...legacyText, id: 'translucent-text', text: 'New note', opacity: 0.42 };
  assert.match(markup(legacyText), /<text[^>]*opacity="1"/);
  assert.match(markup(translucentText), /<text[^>]*opacity="0\.42"/);

  const exportObjects = [legacyText, translucentText];
  const beforeExport = structuredClone(exportObjects);
  const exportOverlay = renderToStaticMarkup(React.createElement(StaticAnnotations, { objects: exportObjects, w: 100, h: 100 }));
  assert.match(exportOverlay, /<text[^>]*opacity="1"/);
  assert.match(exportOverlay, /<text[^>]*opacity="0\.42"/);
  assert.deepEqual(exportObjects, beforeExport);

  assert.match(annotationLayer, /opacity: normalizeShapeOpacity\(ed\.opacity\)/);
  assert.match(annotationLayer, /normalizeShapeOpacity\(o\.opacity\)/);
  assert.match(workspace, /textOpacity: opacity \?\? 100/);
  assert.match(toolbar, /p\.tool === 'text' \? p\.textOpacity/);
  assert.match(toolbar, /p\.tool === 'text' \|\| SHAPES\.includes/);
});
