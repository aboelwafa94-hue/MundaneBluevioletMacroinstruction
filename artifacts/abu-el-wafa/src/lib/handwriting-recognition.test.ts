import assert from 'node:assert/strict';
import test from 'node:test';
import { selectedVisibleHandwritingStrokes } from './handwriting-recognition';
import type { AnnObj } from './annotations';

const stroke = (id: string, type: 'pen' | 'highlight' = 'pen', hidden = false): AnnObj => ({
  id,
  type,
  points: [1, 2, 3, 4],
  width: 2,
  color: '#111111',
  ...(hidden ? { hidden: true } : {}),
});

test('only converts selected visible pen and highlighter strokes', () => {
  const objects: AnnObj[] = [
    stroke('pen'),
    stroke('highlighter', 'highlight'),
    stroke('hidden', 'pen', true),
    { id: 'text', type: 'text', x: 0, y: 0, width: 30, size: 12, color: '#111111', text: 'note' },
  ];

  assert.deepEqual(
    selectedVisibleHandwritingStrokes(objects, ['highlighter', 'hidden', 'text']),
    [objects[1]],
  );
  assert.deepEqual(selectedVisibleHandwritingStrokes(objects, ['missing']), []);
});
