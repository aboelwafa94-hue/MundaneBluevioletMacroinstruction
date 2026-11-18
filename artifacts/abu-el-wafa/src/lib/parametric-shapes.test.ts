import test from 'node:test';
import assert from 'node:assert/strict';
import { hitTest } from './annotations';
import { createParametricGeometry, PARAMETRIC_SHAPES } from './parametric-shapes';

const start = { x: 20, y: 30 };
const end = { x: 180, y: 150 };
const twoDimensional = ['square', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'trapezoid', 'parallelogram'];
const threeDimensional = ['cube', 'cuboid', 'triangular-prism', 'pyramid', 'tetrahedron', 'sphere', 'cylinder', 'cone'];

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

test('wireframe hit testing does not invent lines between separate edges', () => {
  const geometry = createParametricGeometry('cube', start, end);
  assert.equal(hitTest({
    id: 'cube-test', type: 'polyline', color: '#111827', width: 2,
    ...geometry, fillColor: null,
  }, 100, 90, 0), false);
});
