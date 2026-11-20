import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { arrowHead, polylineArrowHead, smoothStrokePath } from './annotations.ts';

const annotationLayer = await readFile(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
const toolbar = await readFile(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const settings = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');

test('shape recognition waits for a stationary pen contact and does not start after pen-up', () => {
  const move = annotationLayer.slice(annotationLayer.indexOf('const onPointerMove'), annotationLayer.indexOf('const onPointerUp'));
  const up = annotationLayer.slice(annotationLayer.indexOf('const onPointerUp'), annotationLayer.indexOf('const cancelPointer'));
  assert.match(move, /updateShapePreviewWhileInContact\(nd, e\.pointerId\)/);
  assert.match(annotationLayer, /setDraft\(makeRecognizedAnnotation\(completed, finalShape\)\)/);
  assert.match(up, /clearActiveShapeHoldTimer\(\)/);
  assert.match(up, /heldShapePreview\?\.stroke\.id === completed\.id/);
  assert.doesNotMatch(up, /recognizeSmartShape/);
  assert.match(settings, /رفع القلم أو الحركة قبل انتهائها يلغي التحويل/);
});

test('the shape gallery exposes a curved-arrow tool and dotted line styling', () => {
  assert.match(toolbar, /'curved-arrow': \{ icon: MoveUpRight, ar: 'سهم منحني'/);
  assert.match(toolbar, /tools: \[[^\]]*'curved-arrow'/);
  assert.match(annotationLayer, /lineStyle === 'dotted'/);
  assert.match(annotationLayer, /<option value="dotted">منقطة<\/option>/);
  assert.match(annotationLayer, /polylineArrowHead\(o\)/);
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
