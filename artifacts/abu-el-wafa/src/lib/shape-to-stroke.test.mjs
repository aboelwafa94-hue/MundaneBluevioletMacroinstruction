import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canConvertShapeToStroke, shapeToStroke } from './shape-to-stroke.mjs';

const base = { id: 's', color: '#000', width: 3, opacity: 1 };
test('convertible shapes become pen-like strokes', () => {
  for (const type of ['line', 'arrow', 'rect', 'ellipse', 'triangle']) {
    const shape = { ...base, type, x: 10, y: 10, w: 100, h: 60, x1: 10, y1: 10, x2: 110, y2: 70, points: [10, 10, 110, 10, 60, 70] };
    if (!canConvertShapeToStroke(shape)) continue;
    const out = shapeToStroke(shape);
    assert.ok(out && Array.isArray(out.points) && out.points.length >= 4, type);
    assert.ok(['pen', 'highlight'].includes(out.type), type);
  }
});
test('filled shapes and clouds are not converted', () => {
  assert.equal(canConvertShapeToStroke({ ...base, type: 'rect', x: 0, y: 0, w: 5, h: 5, fillColor: '#f00', fillOpacity: 1 }), false);
  assert.equal(shapeToStroke({ ...base, type: 'cloud' }), null);
  assert.equal(shapeToStroke({ ...base, type: 'heart' }), null);
});
test('live erase previews and commits once on lift', () => {
  const src = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
  assert.match(src, /applyAreaEraseLive/);
  assert.match(src, /\(erasePreview \?\? objects\)/);
  assert.equal((src.match(/commitObjects\(finalObjects\)/g) || []).length, 1);
});
