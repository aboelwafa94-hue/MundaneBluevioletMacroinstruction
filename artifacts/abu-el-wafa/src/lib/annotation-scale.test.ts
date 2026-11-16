import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AnnObj } from './annotations';
import { scaleInkStrokeForZoom } from './annotation-scale';

describe('annotation display scale', () => {
  it('keeps pen and highlighter strokes the same screen thickness while zooming', () => {
    for (const type of ['pen', 'highlight'] as const) {
      const stroke = {
        id: `${type}-stroke`,
        type,
        color: '#154c79',
        width: 6,
        points: [10, 15, 20, 25],
        ...(type === 'highlight' ? { opacity: 0.4 } : {}),
      } as AnnObj;

      const atOne = scaleInkStrokeForZoom(stroke, 1);
      const atTwo = scaleInkStrokeForZoom(stroke, 2);

      assert.equal(atOne.width * 1, 6);
      assert.equal(atTwo.width * 2, 6);
      assert.equal(stroke.width, 6, 'display scaling must not change saved annotation width');
    }
  });

  it('does not change the width of non-freehand annotation types', () => {
    const line = {
      id: 'shape-line',
      type: 'line',
      color: '#154c79',
      width: 6,
      x1: 10, y1: 15, x2: 20, y2: 25,
    } as AnnObj;
    assert.equal(scaleInkStrokeForZoom(line, 2), line);
  });
});
