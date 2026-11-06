import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clientPointToWhiteboard,
  moveBoardImage,
  resizeBoardImage,
  updateBoardImageFromGesture,
} from './whiteboard-image-geometry.ts';

const image = { id: 'image-a', assetId: 'asset-a', x: 100, y: 80, width: 200, height: 100 };
const page = { width: 1000, height: 800 };

test('pointer deltas convert once from displayed pixels to page space, including scrolled viewport offsets', () => {
  const bounds = { left: 120, top: 70, width: 800, height: 640 };
  const start = clientPointToWhiteboard({ x: 220, y: 150 }, bounds, page.width, page.height);
  const moved = clientPointToWhiteboard({ x: 300, y: 214 }, bounds, page.width, page.height);
  const next = moveBoardImage(image, start, moved, page.width, page.height);
  assert.equal(next.x, 200);
  assert.equal(next.y, 160);
  assert.equal((next.x - image.x) * bounds.width / page.width, 80);
  assert.equal((next.y - image.y) * bounds.height / page.height, 64);
});

test('dragging remains one-to-one at multiple zoom levels and after the paper scrolls under the pointer', () => {
  for (const scale of [0.35, 0.75, 1.5, 2.25]) {
    const rect = { left: 210, top: 90, width: page.width * scale, height: page.height * scale };
    const start = clientPointToWhiteboard({ x: rect.left + 120 * scale, y: rect.top + 100 * scale }, rect, page.width, page.height);
    const current = clientPointToWhiteboard({ x: rect.left + 160 * scale, y: rect.top + 125 * scale }, rect, page.width, page.height);
    const moved = moveBoardImage(image, start, current, page.width, page.height);
    assert.equal((moved.x - image.x) * scale, 40 * scale);
    assert.equal((moved.y - image.y) * scale, 25 * scale);
  }

  const initialRect = { left: 100, top: 80, width: 1000, height: 800 };
  const start = clientPointToWhiteboard({ x: 300, y: 180 }, initialRect, page.width, page.height);
  const afterScrollRect = { ...initialRect, left: 60, top: 50 };
  const afterScroll = clientPointToWhiteboard({ x: 300, y: 180 }, afterScrollRect, page.width, page.height);
  const moved = moveBoardImage(image, start, afterScroll, page.width, page.height);
  assert.deepEqual([moved.x, moved.y], [140, 110]);
});

test('successive pointer frames use the gesture start image instead of accumulating the full delta', () => {
  const start = { x: 300, y: 180 };
  updateBoardImageFromGesture(image, start, { x: 320, y: 200 }, 'move', page.width, page.height, true);
  const moved = updateBoardImageFromGesture(image, start, { x: 340, y: 205 }, 'move', page.width, page.height, true);
  assert.deepEqual([moved.x, moved.y], [140, 105]);

  updateBoardImageFromGesture(image, start, { x: 320, y: 200 }, 'bottom-right', page.width, page.height, false);
  const resized = updateBoardImageFromGesture(image, start, { x: 350, y: 220 }, 'bottom-right', page.width, page.height, false);
  assert.deepEqual([resized.x, resized.y, resized.width, resized.height], [100, 80, 250, 140]);
});

test('left and right edge handles change width only and keep the opposite edge anchored', () => {
  const right = resizeBoardImage(image, { x: 300, y: 130 }, { x: 340, y: 180 }, 'right', page.width, page.height, true);
  assert.deepEqual([right.x, right.y, right.width, right.height], [100, 80, 240, 100]);

  const left = resizeBoardImage(image, { x: 100, y: 130 }, { x: 60, y: 90 }, 'left', page.width, page.height, true);
  assert.deepEqual([left.x, left.y, left.width, left.height], [60, 80, 240, 100]);
  assert.equal(left.x + left.width, image.x + image.width);
});

test('top and bottom edge handles change height only and keep the opposite edge anchored', () => {
  const bottom = resizeBoardImage(image, { x: 200, y: 180 }, { x: 250, y: 220 }, 'bottom', page.width, page.height, true);
  assert.deepEqual([bottom.x, bottom.y, bottom.width, bottom.height], [100, 80, 200, 140]);

  const top = resizeBoardImage(image, { x: 200, y: 80 }, { x: 170, y: 40 }, 'top', page.width, page.height, true);
  assert.deepEqual([top.x, top.y, top.width, top.height], [100, 40, 200, 140]);
  assert.equal(top.y + top.height, image.y + image.height);
});

test('corner handles resize both dimensions and optionally preserve the original aspect ratio', () => {
  const free = resizeBoardImage(image, { x: 300, y: 180 }, { x: 350, y: 220 }, 'bottom-right', page.width, page.height, false);
  assert.deepEqual([free.x, free.y, free.width, free.height], [100, 80, 250, 140]);

  const locked = resizeBoardImage(image, { x: 300, y: 180 }, { x: 350, y: 220 }, 'bottom-right', page.width, page.height, true);
  assert.equal(locked.width / locked.height, image.width / image.height);
  assert.deepEqual([locked.x, locked.y], [image.x, image.y]);
});

test('corner resizing holds the opposite corner fixed and clamps to the page', () => {
  const topLeft = resizeBoardImage(image, { x: 100, y: 80 }, { x: 0, y: 0 }, 'top-left', page.width, page.height, false);
  assert.deepEqual([topLeft.x + topLeft.width, topLeft.y + topLeft.height], [image.x + image.width, image.y + image.height]);

  const atEdge = resizeBoardImage(image, { x: 300, y: 180 }, { x: 5000, y: 5000 }, 'bottom-right', page.width, page.height, false);
  assert.ok(atEdge.x + atEdge.width <= page.width);
  assert.ok(atEdge.y + atEdge.height <= page.height);
});

test('all four corner handles resize two dimensions and keep the opposite corner fixed', () => {
  const cases = [
    { handle: 'top-left', start: { x: 100, y: 80 }, current: { x: 60, y: 50 }, fixed: [300, 180] },
    { handle: 'top-right', start: { x: 300, y: 80 }, current: { x: 340, y: 50 }, fixed: [100, 180] },
    { handle: 'bottom-left', start: { x: 100, y: 180 }, current: { x: 60, y: 210 }, fixed: [300, 80] },
    { handle: 'bottom-right', start: { x: 300, y: 180 }, current: { x: 340, y: 210 }, fixed: [100, 80] },
  ];

  for (const { handle, start, current, fixed } of cases) {
    const resized = resizeBoardImage(image, start, current, handle, page.width, page.height, false);
    assert.notEqual(resized.width, image.width, `${handle} should change width`);
    assert.notEqual(resized.height, image.height, `${handle} should change height`);
    const oppositeX = handle.endsWith('left') ? resized.x + resized.width : resized.x;
    const oppositeY = handle.startsWith('top') ? resized.y + resized.height : resized.y;
    assert.deepEqual([oppositeX, oppositeY], fixed, `${handle} should keep its opposite corner fixed`);
  }
});

test('image movement stays inside the logical page', () => {
  const moved = moveBoardImage(image, { x: 150, y: 100 }, { x: -3000, y: 4000 }, page.width, page.height);
  assert.equal(moved.x, 0);
  assert.equal(moved.y, page.height - image.height);
});
