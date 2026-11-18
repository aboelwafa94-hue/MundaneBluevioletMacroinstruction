import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CRYSTAL_CELL_MODELS, hitTest, strokePath, translate, type CrystalCellModel, type PolygonObj } from './annotations';
import { createParametricGeometry, PARAMETRIC_SHAPES, rotateCrystalCell } from './parametric-shapes';

const start = { x: 20, y: 30 };
const end = { x: 180, y: 150 };
const twoDimensional = ['square', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'trapezoid', 'parallelogram'];
const threeDimensional = [
  'cube', 'cuboid', 'triangular-prism', 'pyramid', 'tetrahedron', 'sphere', 'cylinder', 'cone',
  ...CRYSTAL_CELL_MODELS,
];
const expectedLattice: Record<CrystalCellModel, { lengths: [number, number, number]; angles: [number, number, number] }> = {
  'cubic-cell': { lengths: [1, 1, 1], angles: [90, 90, 90] },
  'tetragonal-cell': { lengths: [1, 1, 1.28], angles: [90, 90, 90] },
  'orthorhombic-cell': { lengths: [1, 0.8, 1.18], angles: [90, 90, 90] },
  'monoclinic-cell': { lengths: [1, 0.82, 1.14], angles: [90, 108, 90] },
  'triclinic-cell': { lengths: [1, 0.88, 1.16], angles: [78, 109, 96] },
  'hexagonal-cell': { lengths: [1, 1, 1.24], angles: [90, 90, 120] },
  'trigonal-cell': { lengths: [1, 1, 1], angles: [75, 75, 75] },
};

function subtractVector(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vectorLength(vector: [number, number, number]): number {
  return Math.hypot(...vector);
}

function vectorAngleDegrees(a: [number, number, number], b: [number, number, number]): number {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cosine = Math.max(-1, Math.min(1, dot / (vectorLength(a) * vectorLength(b))));
  return Math.acos(cosine) * 180 / Math.PI;
}

function assertInsideFrame(points: number[], frame: { x: number; y: number; width: number; height: number }, model: string) {
  for (let index = 0; index < points.length; index += 2) {
    assert.ok(points[index]! >= frame.x - 0.001 && points[index]! <= frame.x + frame.width + 0.001, `${model} x`);
    assert.ok(points[index + 1]! >= frame.y - 0.001 && points[index + 1]! <= frame.y + frame.height + 0.001, `${model} y`);
  }
}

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

test('the picker lists all seven crystal systems with the requested Arabic and English names', async () => {
  const toolbar = await readFile(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  const labels: Array<[CrystalCellModel, string, string]> = [
    ['cubic-cell', 'المكعبي', 'Cubic'],
    ['tetragonal-cell', 'الرباعي', 'Tetragonal'],
    ['orthorhombic-cell', 'المعيني القائم', 'Orthorhombic'],
    ['monoclinic-cell', 'أحادي الميل', 'Monoclinic'],
    ['triclinic-cell', 'ثلاثي الميل', 'Triclinic'],
    ['hexagonal-cell', 'السداسي', 'Hexagonal'],
    ['trigonal-cell', 'الثلاثي', 'Trigonal'],
  ];
  for (const [model, arabic, english] of labels) {
    assert.ok(toolbar.includes(`'${model}': { icon: Cuboid, ar: '${arabic}', en: '${english}', key: '' }`), model);
  }
  const pickerModels = `tools: [${CRYSTAL_CELL_MODELS.map((model) => `'${model}'`).join(', ')}]`;
  assert.ok(toolbar.includes(pickerModels));
});

test('all seven crystal models use their defining lattice lengths and angles', () => {
  for (const model of CRYSTAL_CELL_MODELS) {
    const crystal = createParametricGeometry(model, start, end).crystal;
    assert.ok(crystal, model);
    assert.equal(crystal.model, model);
    const a = subtractVector(crystal.vertices[1]!, crystal.vertices[0]!);
    const b = subtractVector(crystal.vertices[3]!, crystal.vertices[0]!);
    const c = subtractVector(crystal.vertices[4]!, crystal.vertices[0]!);
    const lengths = [a, b, c].map(vectorLength);
    const angles = [vectorAngleDegrees(b, c), vectorAngleDegrees(a, c), vectorAngleDegrees(a, b)];
    expectedLattice[model].lengths.forEach((expected, index) => {
      assert.ok(Math.abs(lengths[index]! - expected) < 1e-8, `${model} lattice length ${index}`);
    });
    expectedLattice[model].angles.forEach((expected, index) => {
      assert.ok(Math.abs(angles[index]! - expected) < 1e-7, `${model} lattice angle ${index}`);
    });
  }
});

test('every crystal cell rotates on both axes and keeps its wireframe inside the frame', () => {
  for (const model of CRYSTAL_CELL_MODELS) {
    const geometry = createParametricGeometry(model, start, end);
    assert.ok(geometry.crystal, model);
    const shape = { id: model, type: 'polyline' as const, color: '#111827', width: 2, ...geometry };
    const rotatedX = rotateCrystalCell(shape, 0, -22);
    const rotatedY = rotateCrystalCell(shape, 34, 0);
    const rotated = rotateCrystalCell(shape, 34, -22);
    assert.deepEqual([rotated.crystal?.rotationX, rotated.crystal?.rotationY], [-22, 34], model);
    assert.notDeepEqual(rotatedX.points, shape.points, `${model} X rotation`);
    assert.notDeepEqual(rotatedY.points, shape.points, `${model} Y rotation`);
    assert.notDeepEqual(rotated.points, shape.points, model);
    assertInsideFrame(rotated.points, rotated.crystal!.frame, model);
  }
});

test('moving and serializing each crystal preserves its frame, edges, and editable 3D geometry', () => {
  for (const model of CRYSTAL_CELL_MODELS) {
    const geometry = createParametricGeometry(model, start, end);
    const shape: PolygonObj = { id: model, type: 'polyline', color: '#111827', width: 2, ...geometry };
    const moved = translate(shape, 15, -8);
    assert.ok(moved.type === 'polyline' && moved.crystal);
    assert.deepEqual([moved.crystal.frame.x, moved.crystal.frame.y], [start.x + 15, start.y - 8], model);
    const restored = JSON.parse(JSON.stringify(moved)) as PolygonObj;
    assert.ok(restored.type === 'polyline' && restored.crystal, model);
    assert.deepEqual(restored.crystal.vertices, shape.crystal!.vertices, model);
    assert.deepEqual(restored.breaks, shape.breaks, model);
    assert.equal((strokePath(restored.points, restored.breaks).match(/M/g) ?? []).length, 12, `${model} keeps separate edges`);
    const rotated = rotateCrystalCell(restored, 20, 12);
    assert.equal(rotated.crystal?.model, model);
    assertInsideFrame(rotated.points, rotated.crystal!.frame, model);
  }
});

test('older saved tetragonal, monoclinic, and triclinic cells remain readable and rotatable', () => {
  const legacyBases: Array<{
    model: 'tetragonal-cell' | 'monoclinic-cell' | 'triclinic-cell';
    a: [number, number, number];
    b: [number, number, number];
    c: [number, number, number];
  }> = [
    { model: 'tetragonal-cell', a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1.28] },
    { model: 'monoclinic-cell', a: [1, 0, 0], b: [0, 1, 0], c: [0.34, 0, 1.12] },
    { model: 'triclinic-cell', a: [1, 0, 0], b: [0.2, 1, 0], c: [0.28, 0.24, 1.06] },
  ];
  const add = (...vectors: [number, number, number][]): [number, number, number] =>
    vectors.reduce((point, vector) => [
      point[0] + vector[0], point[1] + vector[1], point[2] + vector[2],
    ], [0, 0, 0] as [number, number, number]);

  for (const basis of legacyBases) {
    const geometry = createParametricGeometry(basis.model, start, end);
    assert.ok(geometry.crystal, basis.model);
    const vertices: [number, number, number][] = [
      add(), add(basis.a), add(basis.a, basis.b), add(basis.b),
      add(basis.c), add(basis.a, basis.c), add(basis.a, basis.b, basis.c), add(basis.b, basis.c),
    ];
    const legacy: PolygonObj = {
      id: `legacy-${basis.model}`, type: 'polyline', color: '#111827', width: 2, ...geometry,
      crystal: { ...geometry.crystal, vertices },
    };
    const restored = JSON.parse(JSON.stringify(legacy)) as PolygonObj;
    const rotated = rotateCrystalCell(restored, 18, -12);
    assert.equal(rotated.crystal?.model, basis.model);
    assert.deepEqual(rotated.crystal?.vertices, vertices, basis.model);
    assert.notDeepEqual(rotated.points, restored.points, basis.model);
  }
});

test('wireframe hit testing does not invent lines between separate edges', () => {
  const geometry = createParametricGeometry('cube', start, end);
  assert.equal(hitTest({
    id: 'cube-test', type: 'polyline', color: '#111827', width: 2,
    ...geometry, fillColor: null,
  }, 100, 90, 0), false);
});
