import assert from 'node:assert/strict';
import test from 'node:test';
import { eraseStrokePartially, isEraserTarget, sampleEraserSweep } from './eraser-geometry.mjs';

const makeStroke = (patch = {}) => ({
  id: 'stroke-1', type: 'pen', color: '#123456', width: 2, brush: 'pen',
  points: [0, 0, 100, 0], ...patch,
});

test('partial erase clips a line at the circle boundary and keeps both remaining runs', () => {
  let id = 0;
  const [left, right] = eraseStrokePartially(makeStroke(), [{ x: 50, y: 0, radius: 5 }], () => `split-${++id}`);
  assert.deepEqual(left.points, [0, 0, 44, 0]);
  assert.ok(Math.abs(right.points[0] - 56) < 1e-8);
  assert.deepEqual(right.points.slice(1), [0, 100, 0]);
  assert.equal(left.id, 'stroke-1');
  assert.equal(right.id, 'split-1');
  assert.equal(left.color, '#123456');
  assert.equal(right.width, 2);
});

test('partial erase interpolates pressure widths at cut boundaries', () => {
  const [left, right] = eraseStrokePartially(
    makeStroke({ width: 4, widths: [1, 2] }),
    [{ x: 50, y: 0, radius: 5 }],
    () => 'split-width',
  );
  assert.equal(left.points.at(-2), 42);
  assert.ok(Math.abs(right.points[0] - 58) < 1e-8);
  assert.ok(Math.abs(left.widths.at(-1) - 1.42) < 1e-8);
  assert.ok(Math.abs(right.widths[0] - 1.58) < 1e-8);
});

test('partial erase keeps nib orientation and tilt aligned with clipped points', () => {
  const [left, right] = eraseStrokePartially(
    makeStroke({ width: 4, widths: [1, 2], nibRotations: [10, 110], tilts: [0.2, 0.8] }),
    [{ x: 50, y: 0, radius: 5 }],
    () => 'split-sensors',
  );
  assert.equal(left.nibRotations.length, left.points.length / 2);
  assert.equal(left.tilts.length, left.points.length / 2);
  assert.equal(right.nibRotations.length, right.points.length / 2);
  assert.equal(right.tilts.length, right.points.length / 2);
  assert.ok(Math.abs(left.nibRotations.at(-1) - 52) < 1e-8);
  assert.ok(Math.abs(right.nibRotations[0] - 68) < 1e-8);
  assert.ok(Math.abs(left.tilts.at(-1) - 0.452) < 1e-8);
  assert.ok(Math.abs(right.tilts[0] - 0.548) < 1e-8);
});

test('partial erase interpolates nib rotation across the shortest angular path', () => {
  const [left, right] = eraseStrokePartially(
    makeStroke({ nibRotations: [350, 10] }),
    [{ x: 50, y: 0, radius: 5 }],
    () => 'split-rotation',
  );
  assert.ok(Math.abs(left.nibRotations.at(-1) - 358.8) < 1e-8);
  assert.ok(Math.abs(right.nibRotations[0] - 361.2) < 1e-8);
});

test('partial erase leaves distant and separate broken subpaths intact', () => {
  const stroke = makeStroke({ points: [0, 0, 100, 0, 0, 20, 100, 20], breaks: [2] });
  const untouched = eraseStrokePartially(stroke, [{ x: 50, y: 40, radius: 3 }], () => 'unused');
  assert.equal(untouched[0], stroke);

  const pieces = eraseStrokePartially(stroke, [{ x: 50, y: 0, radius: 5 }], () => 'new');
  assert.equal(pieces.length, 3);
  assert.equal(pieces[2].points[1], 20);
  assert.equal(pieces[2].points.at(-1), 20);
});

test('multiple eraser samples create one clipped opening without losing untouched endpoints', () => {
  const pieces = eraseStrokePartially(makeStroke(), [
    { x: 40, y: 0, radius: 4 },
    { x: 50, y: 0, radius: 4 },
    { x: 60, y: 0, radius: 4 },
  ], () => 'second');
  assert.equal(pieces.length, 2);
  assert.equal(pieces[0].points[0], 0);
  assert.equal(pieces[1].points.at(-2), 100);
});

test('eraser targeting honors stroke mode and highlighter-only mode', () => {
  assert.equal(isEraserTarget({ type: 'pen' }, 'stroke'), true);
  assert.equal(isEraserTarget({ type: 'rect' }, 'stroke'), true);
  assert.equal(isEraserTarget({ type: 'rect' }, 'area'), true);
  assert.equal(isEraserTarget({ type: 'rect', fillColor: '#f00' }, 'area'), false);
  assert.equal(isEraserTarget({ type: 'cloud' }, 'area'), false);
  assert.equal(isEraserTarget({ type: 'pen' }, 'object', true), false);
  assert.equal(isEraserTarget({ type: 'highlight' }, 'object', true), true);
});

test('eraser sensitivity changes only interpolation density, not radius', () => {
  const previous = { x: 0, y: 0, radius: 6 };
  const next = { x: 100, y: 0, radius: 6 };
  const low = sampleEraserSweep(previous, next, 50);
  const high = sampleEraserSweep(previous, next, 200);
  assert.ok(high.length > low.length);
  assert.ok(high.every((point) => point.radius === 6));
  assert.equal(high.at(-1).x, 100);
});
