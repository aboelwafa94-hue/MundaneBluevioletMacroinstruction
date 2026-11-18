import test from 'node:test';
import assert from 'node:assert/strict';
import { hitTest, translate } from './annotations';
import { createParametricGeometry, PARAMETRIC_SHAPES, rotateCrystalCell } from './parametric-shapes';

const start = { x: 20, y: 30 };
const end = { x: 180, y: 150 };
const twoDimensional = ['square', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'trapezoid', 'parallelogram'];
const threeDimensional = [
  'cube', 'cuboid', 'triangular-prism', 'pyramid', 'tetrahedron', 'sphere', 'cylinder', 'cone',
  'tetragonal-cell', 'monoclinic-cell', 'triclinic-cell',
];

test('the shape library exposes all flat and wireframe shape options', () => {
  assert.deepEqual(PARAMETRIC_SHAPES, [...twoDimensional, ...threeDimensional]);
});

test('2D shapes produce closed vector outlines', () => {
  for (const name of twoDimensional) {
    const geometry = createParametricGeometry(name as (typeof PARAMETRIC_SHAPES)[number], start, end);
    assert.equal(geometry.closed, true, name);
    assert.ok(geometry.points.length >= 8, name);
    assert.ok(geometry.points.every(Number.isFinite), name);
  }
});

test('3D shapes produce separate wireframe paths with valid break points', () => {
  for (const name of threeDimensional) {
    const geometry = createParametricGeometry(name as (typeof PARAMETRIC_SHAPES)[number], start, end);
    assert.equal(geometry.closed, false, name);
    assert.ok(geometry.breaks && geometry.breaks.length >= 2, name);
    assert.ok(geometry.points.length >= 8, name);
    assert.ok(geometry.points.every(Number.isFinite), name);
    assert.ok(geometry.breaks!.every((index) => index > 0 && index < geometry.points.length / 2), name);
  }
});

test('crystal cells rotate on two axes and keep their projected wireframes inside the frame', () => {
  for (const model of ['tetragonal-cell', 'monoclinic-cell', 'triclinic-cell'] as const) {
    const geometry = createParametricGeometry(model, start, end);
    assert.ok(geometry.crystal, model);
    const shape = { id: model, type: 'polyline' as const, color: '#111827', width: 2, ...geometry };
    const rotated = rotateCrystalCell(shape, 34, -22);
    assert.deepEqual([rotated.crystal?.rotationX, rotated.crystal?.rotationY], [-22, 34], model);
    assert.notDeepEqual(rotated.points, shape.points, model);
    for (let index = 0; index < rotated.points.length; index += 2) {
      assert.ok(rotated.points[index]! >= start.x - 0.001 && rotated.points[index]! <= end.x + 0.001, model);
      assert.ok(rotated.points[index + 1]! >= start.y - 0.001 && rotated.points[index + 1]! <= end.y + 0.001, model);
    }
  }
});

test('moving a crystal cell keeps its 3D frame aligned with the saved points', () => {
  const geometry = createParametricGeometry('monoclinic-cell', start, end);
  const shape = { id: 'cell', type: 'polyline' as const, color: '#111827', width: 2, ...geometry };
  const moved = translate(shape, 15, -8);
  assert.ok(moved.type === 'polyline' && moved.crystal);
  assert.deepEqual([moved.crystal.frame.x, moved.crystal.frame.y], [start.x + 15, start.y - 8]);
  assert.equal(moved.points[0], shape.points[0]! + 15);
  assert.equal(moved.points[1], shape.points[1]! - 8);
});

test('wireframe hit testing does not invent lines between separate edges', () => {
  const geometry = createParametricGeometry('cube', start, end);
  assert.equal(hitTest({
    id: 'cube-test', type: 'polyline', color: '#111827', width: 2,
    ...geometry, fillColor: null,
  }, 100, 90, 0), false);
});
