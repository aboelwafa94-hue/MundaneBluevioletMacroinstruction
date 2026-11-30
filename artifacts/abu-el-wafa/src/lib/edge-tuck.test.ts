import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { edgeTuckSide, tuckedLeft } from './edge-tuck.ts';

test('buttons near a side edge tuck, mid-screen ones do not', () => {
  assert.equal(edgeTuckSide(8, 1000, 56, 8), 'left');
  assert.equal(edgeTuckSide(30, 1000, 56, 8), 'left');
  assert.equal(edgeTuckSide(1000 - 56 - 8, 1000, 56, 8), 'right');
  assert.equal(edgeTuckSide(500, 1000, 56, 8), null);
});
test('tucked position hides half the button', () => {
  assert.equal(tuckedLeft('left', 1000, 56), -28);
  assert.equal(tuckedLeft('right', 1000, 56), 972);
});
test('inspiration button tucks, expands on tap, and keeps its drag handlers', () => {
  const src = readFileSync(new URL('../components/inspiration-floating-button.tsx', import.meta.url), 'utf8');
  assert.match(src, /data-edge-tucked/);
  assert.match(src, /if \(tucked\) \{[\s\S]*setExpanded\(true\)/);
  for (const h of ['onPointerDown={startDrag}', 'onPointerMove={moveDrag}', 'onPointerUp={finishDrag}', 'onPointerCancel={cancelDrag}']) assert.ok(src.includes(h), h);
  assert.match(src, /floatingButtonPosition/);
});
