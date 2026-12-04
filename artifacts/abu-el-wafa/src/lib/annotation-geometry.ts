import type { AngleObj, AnnObj, CurveObj, PolygonObj, ShapeObj } from './annotations';

export type EditableGeometry = ShapeObj | PolygonObj | AngleObj | CurveObj;
export type GeometryHandle = { id: string; x: number; y: number; kind: 'endpoint' | 'vertex' | 'resize' | 'control' };
export type GeometryPoint = { x: number; y: number };

const rad = (degrees: number) => degrees * Math.PI / 180;
const deg = (radians: number) => radians * 180 / Math.PI;
const rotatePoint = (point: GeometryPoint, center: GeometryPoint, angle: number): GeometryPoint => ({
  x: center.x + (point.x - center.x) * Math.cos(angle) - (point.y - center.y) * Math.sin(angle),
  y: center.y + (point.x - center.x) * Math.sin(angle) + (point.y - center.y) * Math.cos(angle),
});
export function isEditableGeometry(object: AnnObj | undefined): object is EditableGeometry {
  return !!object && (
    object.type === 'line' || object.type === 'arrow' || object.type === 'rect' || object.type === 'ellipse'
    || object.type === 'triangle' || object.type === 'polyline' || object.type === 'angle' || object.type === 'curve'
  );
}

export function angleFromPolyline(object: PolygonObj): AngleObj | null {
  if (object.type !== 'polyline' || object.closed || object.arrowHead || object.smooth || object.points.length !== 6) return null;
  const [x1, y1, vx, vy, x2, y2] = object.points;
  if (![x1, y1, vx, vy, x2, y2].every(Number.isFinite)
    || Math.hypot(x1! - vx!, y1! - vy!) < 1
    || Math.hypot(x2! - vx!, y2! - vy!) < 1) return null;
  return {
    id: object.id, type: 'angle', color: object.color, width: object.width,
    vertex: { x: vx!, y: vy! },
    firstEnd: { x: x1!, y: y1! },
    secondEnd: { x: x2!, y: y2! },
    showMeasurement: true,
  };
}

export function angleMetrics(angle: AngleObj) {
  const firstAngle = Math.atan2(angle.firstEnd.y - angle.vertex.y, angle.firstEnd.x - angle.vertex.x);
  const secondAngle = Math.atan2(angle.secondEnd.y - angle.vertex.y, angle.secondEnd.x - angle.vertex.x);
  const sweep = Math.atan2(Math.sin(secondAngle - firstAngle), Math.cos(secondAngle - firstAngle));
  const firstLength = Math.hypot(angle.firstEnd.x - angle.vertex.x, angle.firstEnd.y - angle.vertex.y);
  const secondLength = Math.hypot(angle.secondEnd.x - angle.vertex.x, angle.secondEnd.y - angle.vertex.y);
  const radius = Math.max(4, Math.min(36, firstLength * 0.25, secondLength * 0.25));
  const segments = Math.max(6, Math.ceil(Math.abs(sweep) * 10));
  const arcPoints = Array.from({ length: segments + 1 }, (_, index) => {
    const a = firstAngle + sweep * index / segments;
    return [angle.vertex.x + Math.cos(a) * radius, angle.vertex.y + Math.sin(a) * radius];
  }).flat();
  const labelAngle = firstAngle + sweep / 2;
  const shortestRay = Math.min(firstLength, secondLength);
  const text = `${Math.round(Math.abs(sweep) * 180 / Math.PI)}°`;
  const preferredWidth = Math.max(29, text.length * 7 + 8);
  const tangent = Math.max(0.04, Math.tan(Math.min(Math.PI / 2 - 0.001, Math.abs(sweep) / 2)));
  const maxLabelRadius = Math.max(8, shortestRay * 0.82);
  const labelRadius = Math.min(
    maxLabelRadius,
    Math.max(radius + 7, (preferredWidth / 2 + 3) / tangent),
  );
  const labelWidth = Math.max(20, Math.min(preferredWidth, 2 * labelRadius * tangent - 3));
  const labelHeight = 18;
  const fontSize = Math.max(8, Math.min(12, (labelWidth - 8) / (text.length * 0.65)));
  const labelPoint = {
    x: angle.vertex.x + Math.cos(labelAngle) * labelRadius,
    y: angle.vertex.y + Math.sin(labelAngle) * labelRadius,
  };
  return {
    firstAngle, secondAngle, sweep, degrees: Number.parseInt(text, 10), radius, arcPoints, labelPoint,
    label: { text, width: labelWidth, height: labelHeight, fontSize },
  };
}

export function rightAngleMarkerPoints(angle: AngleObj): number[] | null {
  const metrics = angleMetrics(angle);
  if (Math.abs(Math.abs(metrics.sweep) - Math.PI / 2) > Math.PI / 180) return null;
  const firstLength = Math.hypot(angle.firstEnd.x - angle.vertex.x, angle.firstEnd.y - angle.vertex.y);
  const secondLength = Math.hypot(angle.secondEnd.x - angle.vertex.x, angle.secondEnd.y - angle.vertex.y);
  if (Math.min(firstLength, secondLength) < 1) return null;
  const first = {
    x: (angle.firstEnd.x - angle.vertex.x) / firstLength,
    y: (angle.firstEnd.y - angle.vertex.y) / firstLength,
  };
  const second = {
    x: (angle.secondEnd.x - angle.vertex.x) / secondLength,
    y: (angle.secondEnd.y - angle.vertex.y) / secondLength,
  };
  const size = Math.min(12, Math.min(firstLength, secondLength) * 0.18);
  return [
    angle.vertex.x + first.x * size, angle.vertex.y + first.y * size,
    angle.vertex.x + (first.x + second.x) * size, angle.vertex.y + (first.y + second.y) * size,
    angle.vertex.x + second.x * size, angle.vertex.y + second.y * size,
  ];
}

function localCorners(object: ShapeObj) {
  const minX = Math.min(object.x1, object.x2), maxX = Math.max(object.x1, object.x2);
  const minY = Math.min(object.y1, object.y2), maxY = Math.max(object.y1, object.y2);
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  const points = {
    nw: { x: minX, y: minY }, n: { x: center.x, y: minY }, ne: { x: maxX, y: minY },
    e: { x: maxX, y: center.y }, se: { x: maxX, y: maxY }, s: { x: center.x, y: maxY },
    sw: { x: minX, y: maxY }, w: { x: minX, y: center.y },
  };
  return Object.fromEntries(Object.entries(points).map(([key, point]) => [key, rotatePoint(point, center, rad(object.rotation ?? 0))]));
}

function geometryBounds(object: EditableGeometry) {
  let points: GeometryPoint[];
  if (object.type === 'angle') points = [object.vertex, object.firstEnd, object.secondEnd];
  else if (object.type === 'curve') points = object.anchors.flatMap((anchor) => [
    { x: anchor.x, y: anchor.y }, anchor.handleIn, anchor.handleOut,
  ]);
  else if ('x1' in object) {
    const corners = localCorners(object);
    points = Object.values(corners);
  } else {
    points = Array.from({ length: Math.floor(object.points.length / 2) }, (_, index) => ({
      x: object.points[index * 2]!, y: object.points[index * 2 + 1]!,
    }));
  }
  const xs = points.map((point) => point.x), ys = points.map((point) => point.y);
  return {
    x: Math.min(...xs), y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys),
  };
}

export function geometryCenter(object: EditableGeometry): GeometryPoint {
  if (object.type === 'angle') {
    return {
      x: (object.vertex.x + object.firstEnd.x + object.secondEnd.x) / 3,
      y: (object.vertex.y + object.firstEnd.y + object.secondEnd.y) / 3,
    };
  }
  if ('x1' in object) return { x: (object.x1 + object.x2) / 2, y: (object.y1 + object.y2) / 2 };
  const bounds = geometryBounds(object);
  return { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 };
}

export function geometryRotationHandle(object: EditableGeometry, scale: number): GeometryPoint {
  const bounds = geometryBounds(object);
  return { x: bounds.x + bounds.w / 2, y: bounds.y - 28 / Math.max(scale, 0.25) };
}

export function geometryHandlePositions(object: EditableGeometry): GeometryHandle[] {
  if (object.type === 'line' || object.type === 'arrow') return [
    { id: 'start', x: object.x1, y: object.y1, kind: 'endpoint' },
    { id: 'end', x: object.x2, y: object.y2, kind: 'endpoint' },
  ];
  // Crystal vertices are derived from their lattice parameters. Moving a
  // single wireframe point would break the crystal-system symmetry.
  if (object.type === 'polyline' && object.crystal) return [];
  // A recognised cloud has many traced vertices; per-vertex handles would look like a ring of beads.
  if (object.type === 'polyline' && object.cloud) return [];
  // Recognised template shapes and arcs are regular outlines: dragging single vertices would only break them.
  if (object.type === 'polyline' && object.shapeKind) return [];
  if (object.type === 'angle') return [
    { id: 'vertex', x: object.vertex.x, y: object.vertex.y, kind: 'vertex' },
    { id: 'firstEnd', x: object.firstEnd.x, y: object.firstEnd.y, kind: 'endpoint' },
    { id: 'secondEnd', x: object.secondEnd.x, y: object.secondEnd.y, kind: 'endpoint' },
  ];
  if (object.type === 'curve') return object.anchors.flatMap((anchor, index) => [
    { id: `curve-anchor-${index}`, x: anchor.x, y: anchor.y, kind: 'vertex' as const },
    { id: `curve-in-${index}`, x: anchor.handleIn.x, y: anchor.handleIn.y, kind: 'control' as const },
    { id: `curve-out-${index}`, x: anchor.handleOut.x, y: anchor.handleOut.y, kind: 'control' as const },
  ]);
  if ('x1' in object) return Object.entries(localCorners(object)).map(([id, point]) => ({ id, ...point, kind: 'resize' }));
  return Array.from({ length: Math.floor(object.points.length / 2) }, (_, index) => ({
    id: `vertex-${index}`,
    x: object.points[index * 2]!,
    y: object.points[index * 2 + 1]!,
    kind: 'vertex' as const,
  }));
}

export function resizeGeometryFromHandle<T extends EditableGeometry>(
  start: T, handle: string, point: GeometryPoint, keepAspectRatio = false,
): T {
  if (start.type === 'line' || start.type === 'arrow') {
    return {
      ...start,
      ...(handle === 'start' ? { x1: point.x, y1: point.y } : { x2: point.x, y2: point.y }),
    } as T;
  }
  if (start.type === 'angle') {
    if (handle === 'vertex') {
      const dx = point.x - start.vertex.x, dy = point.y - start.vertex.y;
      return { ...start, vertex: point, firstEnd: { x: start.firstEnd.x + dx, y: start.firstEnd.y + dy }, secondEnd: { x: start.secondEnd.x + dx, y: start.secondEnd.y + dy } } as T;
    }
    return { ...start, [handle]: point } as T;
  }
  if (start.type === 'curve') {
    const match = /^curve-(anchor|in|out)-(\d+)$/.exec(handle);
    if (!match) return start;
    const index = Number(match[2]);
    if (!Number.isInteger(index) || index < 0 || index >= start.anchors.length) return start;
    const anchors = start.anchors.map((anchor) => ({
      ...anchor, handleIn: { ...anchor.handleIn }, handleOut: { ...anchor.handleOut },
    }));
    const anchor = anchors[index];
    if (match[1] === 'anchor') {
      const dx = point.x - anchor.x, dy = point.y - anchor.y;
      anchor.x = point.x; anchor.y = point.y;
      anchor.handleIn = { x: anchor.handleIn.x + dx, y: anchor.handleIn.y + dy };
      anchor.handleOut = { x: anchor.handleOut.x + dx, y: anchor.handleOut.y + dy };
    } else if (match[1] === 'in') anchor.handleIn = point;
    else anchor.handleOut = point;
    return { ...start, anchors } as T;
  }
  if (start.type === 'triangle' || start.type === 'polyline') {
    const index = Number(handle.replace('vertex-', ''));
    if (!Number.isInteger(index) || index < 0 || index >= start.points.length / 2) return start;
    const points = [...start.points];
    points[index * 2] = point.x;
    points[index * 2 + 1] = point.y;
    const { crystal: _crystal, ...editablePolygon } = start;
    return { ...editablePolygon, points } as T;
  }
  if (!('x1' in start)) return start;
  const center = { x: (start.x1 + start.x2) / 2, y: (start.y1 + start.y2) / 2 };
  const localPoint = rotatePoint(point, center, -rad(start.rotation ?? 0));
  const minX = Math.min(start.x1, start.x2), maxX = Math.max(start.x1, start.x2);
  const minY = Math.min(start.y1, start.y2), maxY = Math.max(start.y1, start.y2);
  let left = minX, right = maxX, top = minY, bottom = maxY;
  if (handle.includes('w')) left = localPoint.x;
  if (handle.includes('e')) right = localPoint.x;
  if (handle.includes('n')) top = localPoint.y;
  if (handle.includes('s')) bottom = localPoint.y;
  if (keepAspectRatio && handle.length === 2) {
    const anchorX = handle.includes('w') ? maxX : minX;
    const anchorY = handle.includes('n') ? maxY : minY;
    const ratio = Math.max(0.001, (maxX - minX) / Math.max(0.001, maxY - minY));
    const dx = Math.abs(localPoint.x - anchorX), dy = Math.abs(localPoint.y - anchorY);
    const width = Math.max(dx, dy * ratio), height = width / ratio;
    left = handle.includes('w') ? anchorX - width : anchorX;
    right = handle.includes('e') ? anchorX + width : anchorX;
    top = handle.includes('n') ? anchorY - height : anchorY;
    bottom = handle.includes('s') ? anchorY + height : anchorY;
  }
  if (right - left < 2) right = left + 2;
  if (bottom - top < 2) bottom = top + 2;
  return { ...start, x1: left, y1: top, x2: right, y2: bottom } as T;
}

export function rotateGeometry<T extends EditableGeometry>(start: T, deltaDegrees: number): T {
  const center = geometryCenter(start);
  const angle = rad(deltaDegrees);
  if (start.type === 'angle') return {
    ...start,
    vertex: rotatePoint(start.vertex, center, angle),
    firstEnd: rotatePoint(start.firstEnd, center, angle),
    secondEnd: rotatePoint(start.secondEnd, center, angle),
  } as T;
  if (start.type === 'curve') return {
    ...start,
    anchors: start.anchors.map((anchor) => ({
      x: rotatePoint(anchor, center, angle).x,
      y: rotatePoint(anchor, center, angle).y,
      handleIn: rotatePoint(anchor.handleIn, center, angle),
      handleOut: rotatePoint(anchor.handleOut, center, angle),
    })),
  } as T;
  if ('x1' in start) {
    if (start.type === 'rect' || start.type === 'ellipse') return { ...start, rotation: ((start.rotation ?? 0) + deltaDegrees + 360) % 360 } as T;
    return { ...start, x1: rotatePoint({ x: start.x1, y: start.y1 }, center, angle).x, y1: rotatePoint({ x: start.x1, y: start.y1 }, center, angle).y,
      x2: rotatePoint({ x: start.x2, y: start.y2 }, center, angle).x, y2: rotatePoint({ x: start.x2, y: start.y2 }, center, angle).y } as T;
  }
  const points: number[] = [];
  for (let i = 0; i + 1 < start.points.length; i += 2) {
    const rotated = rotatePoint({ x: start.points[i]!, y: start.points[i + 1]! }, center, angle);
    points.push(rotated.x, rotated.y);
  }
  return { ...start, points } as T;
}

export function setAngleDegrees<T extends AngleObj>(start: T, degrees: number): T {
  const { firstAngle, sweep } = angleMetrics(start);
  const nextSweep = Math.max(0, Math.min(180, degrees)) * Math.PI / 180 * (sweep < 0 ? -1 : 1);
  const length = Math.max(1, Math.hypot(start.secondEnd.x - start.vertex.x, start.secondEnd.y - start.vertex.y));
  const angle = firstAngle + nextSweep;
  return { ...start, secondEnd: { x: start.vertex.x + Math.cos(angle) * length, y: start.vertex.y + Math.sin(angle) * length } };
}
