import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { freeSideRoomPx, inkSvgFrame } from './free-side-room.ts';

const base = { enabled: true, viewportWidth: 1000, layer: 'page', kind: 'pdf', horizontal: false, rotation: 0 };

test('OFF, rotated, horizontal, board and non-pdf/pptx layouts get zero room (identical to the original)', () => {
  assert.equal(freeSideRoomPx({ ...base, enabled: false }), 0);
  assert.equal(freeSideRoomPx({ ...base, rotation: 90 }), 0);
  assert.equal(freeSideRoomPx({ ...base, horizontal: true }), 0);
  assert.equal(freeSideRoomPx({ ...base, layer: 'board' }), 0);
  assert.equal(freeSideRoomPx({ ...base, kind: 'note' }), 0);
  assert.equal(freeSideRoomPx({ ...base, viewportWidth: 0 }), 0);
  assert.equal(freeSideRoomPx(base), 500);
  assert.equal(freeSideRoomPx({ ...base, kind: 'pptx' }), 500);
});

test('room 0 keeps the original ink frame byte for byte, so old documents render the same', () => {
  const f = inkSvgFrame(612, 792, 0, 1.5);
  assert.equal(f.viewBox, '0 0 612 792');
  assert.equal(f.extended, false);
  assert.equal(f.style, undefined);
  assert.equal(inkSvgFrame(612, 792, 300, 0).viewBox, '0 0 612 792');
});

test('room > 0 widens the frame symmetrically; page coordinates are unchanged, side ink is negative or beyond page width', () => {
  const f = inkSvgFrame(600, 800, 300, 1.5);
  assert.equal(f.viewBox, '-200 0 1000 800');
  assert.deepEqual(f.style, { left: -300, width: 'calc(100% + 600px)' });
  // A point 100 units left of the page keeps the same page-space meaning: x = -100 lies inside the frame.
  const [minX, , w] = f.viewBox.split(' ').map(Number);
  assert.ok(-100 >= minX && -100 <= minX + w);
  assert.ok(700 >= minX && 700 <= minX + w);
});

test('the ink layer, static layer and workspace use the side-room frame; OFF path passes room 0', () => {
  const layer = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
  const ws = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(layer, /const inkFrame = inkSvgFrame\(pageW, pageH, sideRoom, scaleX \?\? scale\);/);
  assert.match(layer, /viewBox=\{inkFrame\.viewBox\}/);
  assert.match(layer, /: 'absolute inset-0 w-full h-full touch-none select-none'/);
  assert.match(ws, /freePaperMovement, viewportWidth: box\.w/);
  assert.match(ws, /layout\.horizontal \|\| activeTurnMode === 'spread' \|\| pageRotation !== 0 \? 0 : freeSideRoom/);
});
