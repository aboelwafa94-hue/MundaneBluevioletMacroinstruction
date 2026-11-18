import { CRYSTAL_CELL_MODELS, type CrystalCellModel, type PolygonObj, type ShapeTool } from './annotations';

export const PARAMETRIC_SHAPES = [
  'square', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'trapezoid', 'parallelogram',
  'cube', 'cuboid', 'triangular-prism', 'pyramid', 'tetrahedron', 'sphere', 'cylinder', 'cone',
  ...CRYSTAL_CELL_MODELS,
] as const satisfies readonly ShapeTool[];

export type ParametricShape = (typeof PARAMETRIC_SHAPES)[number];
export type ShapePoint = { x: number; y: number };
export type ParametricGeometry = {
  points: number[];
  closed: boolean;
  breaks?: number[];
  crystal?: PolygonObj['crystal'];
};

export function isParametricShape(tool: string): tool is ParametricShape {
  return (PARAMETRIC_SHAPES as readonly string[]).includes(tool);
}

function isCrystalCellModel(shape: ParametricShape): shape is CrystalCellModel {
  return (CRYSTAL_CELL_MODELS as readonly string[]).includes(shape);
}

function rectanglePoints(left: number, top: number, right: number, bottom: number): ShapePoint[] {
  return [
    { x: left, y: top }, { x: right, y: top },
    { x: right, y: bottom }, { x: left, y: bottom },
  ];
}

function regularPolygon(center: ShapePoint, rx: number, ry: number, sides: number): ShapePoint[] {
  return Array.from({ length: sides }, (_, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / sides;
    return { x: center.x + Math.cos(angle) * rx, y: center.y + Math.sin(angle) * ry };
  });
}

function ellipseLoop(center: ShapePoint, rx: number, ry: number, sides = 24): ShapePoint[] {
  return Array.from({ length: sides + 1 }, (_, index) => {
    const angle = index * Math.PI * 2 / sides;
    return { x: center.x + Math.cos(angle) * rx, y: center.y + Math.sin(angle) * ry };
  });
}

function fromClosedPoints(points: ShapePoint[]): ParametricGeometry {
  return { points: points.flatMap(({ x, y }) => [x, y]), closed: true };
}

function fromPaths(paths: ShapePoint[][]): ParametricGeometry {
  const points: number[] = [];
  const breaks: number[] = [];
  for (const path of paths) {
    if (points.length) breaks.push(points.length / 2);
    points.push(...path.flatMap(({ x, y }) => [x, y]));
  }
  return { points, closed: false, ...(breaks.length ? { breaks } : {}) };
}

function edgesOf(points: ShapePoint[]): ShapePoint[][] {
  return points.map((point, index) => [point, points[(index + 1) % points.length]!]);
}

const CRYSTAL_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

type LatticeParameters = {
  a: number; b: number; c: number;
  alpha: number; beta: number; gamma: number;
};

const CRYSTAL_LATTICE_PARAMETERS: Record<CrystalCellModel, LatticeParameters> = {
  'cubic-cell': { a: 1, b: 1, c: 1, alpha: 90, beta: 90, gamma: 90 },
  'tetragonal-cell': { a: 1, b: 1, c: 1.28, alpha: 90, beta: 90, gamma: 90 },
  'orthorhombic-cell': { a: 1, b: 0.8, c: 1.18, alpha: 90, beta: 90, gamma: 90 },
  'monoclinic-cell': { a: 1, b: 0.82, c: 1.14, alpha: 90, beta: 108, gamma: 90 },
  'triclinic-cell': { a: 1, b: 0.88, c: 1.16, alpha: 78, beta: 109, gamma: 96 },
  'hexagonal-cell': { a: 1, b: 1, c: 1.24, alpha: 90, beta: 90, gamma: 120 },
  'trigonal-cell': { a: 1, b: 1, c: 1, alpha: 75, beta: 75, gamma: 75 },
};

function crystalVertices(model: CrystalCellModel): [number, number, number][] {
  const parameters = CRYSTAL_LATTICE_PARAMETERS[model];
  const alpha = parameters.alpha * Math.PI / 180;
  const beta = parameters.beta * Math.PI / 180;
  const gamma = parameters.gamma * Math.PI / 180;
  const a: [number, number, number] = [parameters.a, 0, 0];
  const b: [number, number, number] = [
    parameters.b * Math.cos(gamma),
    parameters.b * Math.sin(gamma),
    0,
  ];
  const cX = parameters.c * Math.cos(beta);
  const cY = parameters.c * (Math.cos(alpha) - Math.cos(beta) * Math.cos(gamma)) / Math.sin(gamma);
  const cZ = Math.sqrt(Math.max(0, parameters.c ** 2 - cX ** 2 - cY ** 2));
  const c: [number, number, number] = [cX, cY, cZ];
  const add = (...vectors: [number, number, number][]): [number, number, number] => vectors.reduce(
    (point, vector) => [point[0] + vector[0], point[1] + vector[1], point[2] + vector[2]],
    [0, 0, 0],
  );
  return [
    add(), add(a), add(a, b), add(b),
    add(c), add(a, c), add(a, b, c), add(b, c),
  ];
}

function projectCrystalCell(crystal: NonNullable<PolygonObj['crystal']>): ParametricGeometry {
  const { vertices, edges, frame, rotationX, rotationY } = crystal;
  const center3d = vertices.reduce(
    (center, point) => [center[0] + point[0] / vertices.length, center[1] + point[1] / vertices.length, center[2] + point[2] / vertices.length],
    [0, 0, 0] as [number, number, number],
  );
  const rx = (-24 + rotationX) * Math.PI / 180;
  const ry = (32 + rotationY) * Math.PI / 180;
  const projected = vertices.map(([x, y, z]) => {
    const px = x - center3d[0], py = y - center3d[1], pz = z - center3d[2];
    const x1 = px;
    const y1 = py * Math.cos(rx) - pz * Math.sin(rx);
    const z1 = py * Math.sin(rx) + pz * Math.cos(rx);
    return {
      x: x1 * Math.cos(ry) + z1 * Math.sin(ry),
      y: y1,
    };
  });
  const minX = Math.min(...projected.map((point) => point.x));
  const maxX = Math.max(...projected.map((point) => point.x));
  const minY = Math.min(...projected.map((point) => point.y));
  const maxY = Math.max(...projected.map((point) => point.y));
  const width = Math.max(maxX - minX, 0.001);
  const height = Math.max(maxY - minY, 0.001);
  const scale = Math.max(0, Math.min(frame.width / width, frame.height / height) * 0.86);
  const center = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
  const screenPoints = projected.map((point) => ({
    x: center.x + point.x * scale,
    y: center.y - point.y * scale,
  }));
  return {
    points: edges.flatMap(([from, to]) => [
      screenPoints[from]!.x, screenPoints[from]!.y,
      screenPoints[to]!.x, screenPoints[to]!.y,
    ]),
    breaks: edges.slice(1).map((_, index) => (index + 1) * 2),
    closed: false,
    crystal,
  };
}

function createCrystalCell(model: CrystalCellModel, start: ShapePoint, end: ShapePoint): ParametricGeometry {
  const frame = {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
  return projectCrystalCell({
    model, vertices: crystalVertices(model), edges: CRYSTAL_EDGES,
    frame, rotationX: 0, rotationY: 0,
  });
}

export function rotateCrystalCell(object: PolygonObj, deltaX: number, deltaY: number): PolygonObj {
  if (object.type !== 'polyline' || !object.crystal) return object;
  const rotationX = Math.max(-85, Math.min(85, object.crystal.rotationX + deltaY));
  const rotationY = ((object.crystal.rotationY + deltaX + 180) % 360 + 360) % 360 - 180;
  const crystal = { ...object.crystal, rotationX, rotationY };
  return { ...object, ...projectCrystalCell(crystal), crystal };
}

export function createParametricGeometry(
  shape: ParametricShape,
  start: ShapePoint,
  end: ShapePoint,
): ParametricGeometry {
  const left = Math.min(start.x, end.x), right = Math.max(start.x, end.x);
  const top = Math.min(start.y, end.y), bottom = Math.max(start.y, end.y);
  const width = right - left, height = bottom - top;
  const center = { x: (left + right) / 2, y: (top + bottom) / 2 };

  if (shape === 'square') return fromClosedPoints(rectanglePoints(left, top, right, bottom));
  if (shape === 'pentagon') return fromClosedPoints(regularPolygon(center, width / 2, height / 2, 5));
  if (shape === 'hexagon') return fromClosedPoints(regularPolygon(center, width / 2, height / 2, 6));
  if (shape === 'octagon') return fromClosedPoints(regularPolygon(center, width / 2, height / 2, 8));
  if (shape === 'diamond') return fromClosedPoints([
    { x: center.x, y: top }, { x: right, y: center.y },
    { x: center.x, y: bottom }, { x: left, y: center.y },
  ]);
  if (shape === 'star') {
    const points = Array.from({ length: 10 }, (_, index) => {
      const angle = -Math.PI / 2 + index * Math.PI / 5;
      const radius = index % 2 === 0 ? 1 : 0.43;
      return { x: center.x + Math.cos(angle) * width / 2 * radius, y: center.y + Math.sin(angle) * height / 2 * radius };
    });
    return fromClosedPoints(points);
  }
  if (shape === 'trapezoid') return fromClosedPoints([
    { x: left + width * 0.24, y: top }, { x: right - width * 0.24, y: top },
    { x: right, y: bottom }, { x: left, y: bottom },
  ]);
  if (shape === 'parallelogram') return fromClosedPoints([
    { x: left + width * 0.24, y: top }, { x: right, y: top },
    { x: right - width * 0.24, y: bottom }, { x: left, y: bottom },
  ]);

  if (isCrystalCellModel(shape)) {
    return createCrystalCell(shape, start, end);
  }

  if (shape === 'cube' || shape === 'cuboid') {
    const depthX = width * 0.24, depthY = height * 0.24;
    const front = rectanglePoints(left, top + depthY, right - depthX, bottom);
    const back = rectanglePoints(left + depthX, top, right, bottom - depthY);
    return fromPaths([
      ...edgesOf(front), ...edgesOf(back),
      ...front.map((point, index) => [point, back[index]!]),
    ]);
  }

  if (shape === 'triangular-prism') {
    const front: ShapePoint[] = [
      { x: left, y: bottom }, { x: left + width * 0.42, y: top }, { x: left + width * 0.42, y: bottom },
    ];
    const back = front.map((point) => ({ x: point.x + width * 0.34, y: point.y + height * 0.12 }));
    return fromPaths([
      ...edgesOf(front), ...edgesOf(back),
      ...front.map((point, index) => [point, back[index]!]),
    ]);
  }

  if (shape === 'pyramid') {
    const base = rectanglePoints(left + width * 0.12, top + height * 0.38, right - width * 0.12, bottom);
    const apex = { x: center.x, y: top };
    return fromPaths([
      ...edgesOf(base),
      ...base.map((point) => [point, apex]),
    ]);
  }

  if (shape === 'tetrahedron') {
    const base: ShapePoint[] = [
      { x: left, y: bottom }, { x: right, y: bottom }, { x: center.x, y: top + height * 0.3 },
    ];
    const apex = { x: center.x, y: top };
    return fromPaths([...edgesOf(base), ...base.map((point) => [point, apex])]);
  }

  if (shape === 'sphere') {
    return fromPaths([
      ellipseLoop(center, width / 2, height / 2),
      ellipseLoop(center, width * 0.23, height / 2),
      ellipseLoop(center, width / 2, height * 0.23),
    ]);
  }

  if (shape === 'cylinder') {
    const rx = width / 2, ry = height * 0.17;
    const topCenter = { x: center.x, y: top + ry };
    const bottomCenter = { x: center.x, y: bottom - ry };
    return fromPaths([
      ellipseLoop(topCenter, rx, ry),
      ellipseLoop(bottomCenter, rx, ry),
      [{ x: left, y: topCenter.y }, { x: left, y: bottomCenter.y }],
      [{ x: right, y: topCenter.y }, { x: right, y: bottomCenter.y }],
    ]);
  }

  // Cone: an oval base with two sides meeting at the top point.
  const baseRy = height * 0.18;
  const baseCenter = { x: center.x, y: bottom - baseRy };
  const baseLeft = { x: left, y: baseCenter.y };
  const baseRight = { x: right, y: baseCenter.y };
  const apex = { x: center.x, y: top };
  return fromPaths([
    ellipseLoop(baseCenter, width / 2, baseRy),
    [apex, baseLeft],
    [apex, baseRight],
  ]);
}
