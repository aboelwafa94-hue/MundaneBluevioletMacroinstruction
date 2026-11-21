import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CRYSTAL_CELL_MODELS, hitTest, strokePath, translate, type CrystalCellModel, type PolygonObj } from './annotations';
import { geometryHandlePositions } from './annotation-geometry';
import {
  createParametricGeometry, crystalLatticeGuideLabels, crystalParameterControls, crystalParametersForCell, crystalVertices, normalizeCrystalParameters,
  PARAMETRIC_SHAPES, rotateCrystalCell, updateCrystalCellParameters,
} from './parametric-shapes';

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
    assert.ok(toolbar.includes(`'${model}': { icon: Cuboid, ar: '${arabic}', en: '${english}', key: '', constraint:`), model);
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

test('crystal parameter controls expose only independent lattice values', () => {
  assert.deepEqual(crystalParameterControls('cubic-cell').map(({ key }) => key), ['a']);
  assert.deepEqual(crystalParameterControls('tetragonal-cell').map(({ key }) => key), ['a', 'c']);
  assert.deepEqual(crystalParameterControls('orthorhombic-cell').map(({ key }) => key), ['a', 'b', 'c']);
  assert.deepEqual(crystalParameterControls('monoclinic-cell').map(({ key }) => key), ['a', 'b', 'c', 'beta']);
  assert.deepEqual(crystalParameterControls('triclinic-cell').map(({ key }) => key), ['a', 'b', 'c', 'alpha', 'beta', 'gamma']);
  assert.deepEqual(crystalParameterControls('hexagonal-cell').map(({ key }) => key), ['a', 'c']);
  assert.deepEqual(crystalParameterControls('trigonal-cell').map(({ key }) => key), ['a', 'alpha']);
});

test('adjusting crystal lengths and angles enforces each system symmetry', () => {
  const updates: Array<[CrystalCellModel, Record<string, number>, (values: ReturnType<typeof crystalParametersForCell>) => void]> = [
    ['cubic-cell', { a: 1.4 }, (values) => {
      assert.deepEqual([values.a, values.b, values.c], [1.4, 1.4, 1.4]);
      assert.deepEqual([values.alpha, values.beta, values.gamma], [90, 90, 90]);
    }],
    ['tetragonal-cell', { a: 1.35 }, (values) => assert.deepEqual([values.a, values.b], [1.35, 1.35])],
    ['orthorhombic-cell', { b: 1.25 }, (values) => assert.deepEqual([values.alpha, values.beta, values.gamma], [90, 90, 90])],
    ['monoclinic-cell', { beta: 118 }, (values) => assert.deepEqual([values.alpha, values.beta, values.gamma], [90, 118, 90])],
    ['hexagonal-cell', { c: 1.6 }, (values) => assert.deepEqual([values.a, values.b, values.gamma], [1, 1, 120])],
    ['trigonal-cell', { alpha: 83 }, (values) => assert.deepEqual([values.alpha, values.beta, values.gamma], [83, 83, 83])],
  ];
  for (const [model, changes, check] of updates) {
    const original = createParametricGeometry(model, start, end).crystal!;
    check(normalizeCrystalParameters(model, crystalParametersForCell(original), changes));
  }
  const triclinic = createParametricGeometry('triclinic-cell', start, end).crystal!;
  const valid = normalizeCrystalParameters('triclinic-cell', crystalParametersForCell(triclinic), {
    alpha: 150, beta: 150, gamma: 150,
  });
  const vertices = crystalVertices('triclinic-cell', valid);
  const [a, b, c] = [
    [vertices[1]![0] - vertices[0]![0], vertices[1]![1] - vertices[0]![1], vertices[1]![2] - vertices[0]![2]],
    [vertices[3]![0] - vertices[0]![0], vertices[3]![1] - vertices[0]![1], vertices[3]![2] - vertices[0]![2]],
    [vertices[4]![0] - vertices[0]![0], vertices[4]![1] - vertices[0]![1], vertices[4]![2] - vertices[0]![2]],
  ];
  const cos = (angle: number) => Math.cos(angle * Math.PI / 180);
  const volumeFactor = 1 + 2 * cos(valid.alpha) * cos(valid.beta) * cos(valid.gamma)
    - cos(valid.alpha) ** 2 - cos(valid.beta) ** 2 - cos(valid.gamma) ** 2;
  assert.ok(volumeFactor > 0);
  assert.ok([a, b, c].flat().every(Number.isFinite));
  assert.ok(Math.abs(vectorAngleDegrees(b, c) - valid.alpha) < 1e-7);
  assert.ok(Math.abs(vectorAngleDegrees(a, c) - valid.beta) < 1e-7);
  assert.ok(Math.abs(vectorAngleDegrees(a, b) - valid.gamma) < 1e-7);
});

test('editing a crystal previews new proportions while preserving frame, rotation, and annotation identity', () => {
  const geometry = createParametricGeometry('tetragonal-cell', start, end);
  const shape: PolygonObj = {
    id: 'selected-crystal', type: 'polyline', color: '#0f6e73', width: 2, ...geometry,
  };
  const rotated = rotateCrystalCell(shape, 24, -16);
  const updated = updateCrystalCellParameters(rotated, { c: 1.8 });
  assert.equal(updated.id, shape.id);
  assert.ok(updated.crystal);
  assert.deepEqual(updated.crystal.frame, rotated.crystal!.frame);
  assert.deepEqual([updated.crystal.rotationX, updated.crystal.rotationY], [rotated.crystal!.rotationX, rotated.crystal!.rotationY]);
  assert.equal(updated.crystal.parameters?.c, 1.8);
  assert.equal(updated.crystal.parameters?.a, updated.crystal.parameters?.b);
  assert.deepEqual(updated.crystal.projectionScale, rotated.crystal!.projectionScale);
  assert.notDeepEqual(updated.points, rotated.points);
  assertInsideFrame(updated.points, updated.crystal.frame, 'edited tetragonal');
  assert.deepEqual(geometryHandlePositions(updated).length, 0, 'crystal lattice vertices are controlled through parameters');
});

test('crystal axis and angle labels stay hidden by default and follow both rotations inside the frame', () => {
  for (const model of CRYSTAL_CELL_MODELS) {
    const geometry = createParametricGeometry(model, start, end);
    const base: PolygonObj = { id: model, type: 'polyline', color: '#0f6e73', width: 2, ...geometry };
    assert.deepEqual(crystalLatticeGuideLabels(base), [], `${model} remains a plain wireframe by default`);
    const labeled: PolygonObj = {
      ...base,
      crystal: { ...base.crystal!, showLatticeLabels: true },
    };
    const restored = JSON.parse(JSON.stringify(labeled)) as PolygonObj;
    assert.equal(restored.crystal?.showLatticeLabels, true, `${model} retains the label preference`);
    const labels = crystalLatticeGuideLabels(labeled);
    assert.equal(labels.length, 6, model);
    for (const label of labels) {
      assert.ok(label.x - label.width / 2 >= labeled.crystal!.frame.x - 1e-6, `${model} ${label.key} left`);
      assert.ok(label.x + label.width / 2 <= labeled.crystal!.frame.x + labeled.crystal!.frame.width + 1e-6, `${model} ${label.key} right`);
      assert.ok(label.y - label.height / 2 >= labeled.crystal!.frame.y - 1e-6, `${model} ${label.key} top`);
      assert.ok(label.y + label.height / 2 <= labeled.crystal!.frame.y + labeled.crystal!.frame.height + 1e-6, `${model} ${label.key} bottom`);
    }
    const positions = (shape: PolygonObj) => crystalLatticeGuideLabels(shape).map(({ x, y }) => [x, y]);
    assert.notDeepEqual(positions(rotateCrystalCell(labeled, 0, 18)), positions(labeled), `${model} follows X rotation`);
    assert.notDeepEqual(positions(rotateCrystalCell(labeled, 24, 0)), positions(labeled), `${model} follows Y rotation`);
    const updated = updateCrystalCellParameters(labeled, { a: 1.3 });
    assert.equal(updated.crystal?.showLatticeLabels, true, `${model} keeps the guide enabled after dimension edits`);
  }
});

test('older cells derive lattice values for editing without changing their saved state first', () => {
  const geometry = createParametricGeometry('monoclinic-cell', start, end);
  const vertices: [number, number, number][] = [
    [0, 0, 0], [1, 0, 0], [1, 0.82, 0], [0, 0.82, 0],
    [0.34, 0, 1.12], [1.34, 0, 1.12], [1.34, 0.82, 1.12], [0.34, 0.82, 1.12],
  ];
  const legacy: PolygonObj = {
    id: 'legacy-mono', type: 'polyline', color: '#111827', width: 2, ...geometry,
    crystal: { ...geometry.crystal!, vertices, rotationX: 8, rotationY: -17, projectionScale: undefined, parameters: undefined },
  };
  const derived = crystalParametersForCell(legacy.crystal!);
  assert.ok(Math.abs(derived.a - 1) < 1e-8);
  assert.ok(Math.abs(derived.b - 0.82) < 1e-8);
  const edited = updateCrystalCellParameters(legacy, { beta: 115 });
  assert.equal(edited.crystal?.parameters?.beta, 115);
  assert.deepEqual([edited.crystal?.rotationX, edited.crystal?.rotationY], [8, -17]);
  assert.deepEqual(edited.crystal?.frame, legacy.crystal?.frame);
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
    assert.deepEqual(restored.crystal.parameters, shape.crystal!.parameters, model);
    assert.equal(restored.crystal.projectionScale, shape.crystal!.projectionScale, model);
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
