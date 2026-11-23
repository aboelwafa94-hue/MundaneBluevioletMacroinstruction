import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { positionImageToolbar } from './image-toolbar-position.ts';

const annotationLayer = await readFile(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');

test('selected image toolbar stays above the image when there is room', () => {
  const position = positionImageToolbar({
    box: { x: 200, y: 180, w: 260, h: 170 },
    pageWidth: 900,
    pageHeight: 700,
    toolbarWidth: 340,
    toolbarHeight: 48,
  });
  assert.deepEqual(position, { left: 200, top: 124, maxWidth: 340 });
});

test('selected image toolbar moves below a top-edge image and remains in the page bounds', () => {
  const position = positionImageToolbar({
    box: { x: 740, y: 0, w: 140, h: 100 },
    pageWidth: 900,
    pageHeight: 700,
    toolbarWidth: 480,
    toolbarHeight: 48,
  });
  assert.deepEqual(position, { left: 416, top: 108, maxWidth: 480 });
  assert.ok(position.left + position.maxWidth <= 896);
});

test('image toolbar exposes all existing operations as labeled, touch-sized icon controls', () => {
  for (const id of [
    'button-teacher-image-crop',
    'button-teacher-image-rotate',
    'button-teacher-image-ratio',
    'button-teacher-image-layers',
    'button-teacher-image-placement-behind',
    'button-teacher-image-placement-front',
    'button-teacher-image-layer-up',
    'button-teacher-image-layer-down',
    'button-teacher-image-copy',
    'button-teacher-image-paste',
    'button-teacher-image-duplicate',
    'button-teacher-object-delete',
  ]) assert.ok(annotationLayer.includes(id), `missing ${id}`);

  assert.match(annotationLayer, /selectedTeacher\?\.type !== 'image'/);
  assert.match(annotationLayer, /onCopySelection\(pageNumber, \[selectedTeacher\.id\]\)/);
  assert.match(annotationLayer, /onPasteSelection\(pageNumber\)/);
  assert.match(annotationLayer, /min-h-11 min-w-11 touch-manipulation/);
  assert.match(annotationLayer, /title=\{label\}/);
  assert.match(annotationLayer, /window\.setTimeout\(\(\) => \{[\s\S]{0,120}setLongPressLabelVisible\(true\);[\s\S]{0,80}\}, 550\)/);
  assert.match(annotationLayer, /suppressClick\.current[\s\S]*?onActivate\(\)/);
  assert.match(annotationLayer, /localStorage\.getItem\(IMAGE_TOOLBAR_LABELS_KEY\) === 'true'/);
});
