import type { ShapeTool } from './annotations';

export const PARAMETRIC_SHAPES = [
  'square', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'trapezoid', 'parallelogram',
  'cube', 'cuboid', 'triangular-prism', 'pyramid', 'tetrahedron', 'sphere', 'cylinder', 'cone',
] as const satisfies readonly ShapeTool[];

export type ParametricShape = (typeof PARAMETRIC_SHAPES)[number];
export type ShapePoint = { x: number; y: number };
export type ParametricGeometry = { points: number[]; closed: boolean; breaks?: number[] };

export function isParametricShape(tool: string): tool is ParametricShape {
  return (PARAMETRIC_SHAPES as readonly string[]).includes(tool);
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
