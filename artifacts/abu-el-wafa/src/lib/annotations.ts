/**
 * Annotation model. Every coordinate is stored in page space (PDF points at
 * scale 1, origin top-left), so zoom only changes the SVG viewBox mapping.
 */
import { angleFromPolyline, angleMetrics } from './annotation-geometry';
import { curveHitTest } from './smart-curves.mjs';

export const CRYSTAL_CELL_MODELS = [
  'cubic-cell', 'tetragonal-cell', 'orthorhombic-cell',
  'monoclinic-cell', 'triclinic-cell', 'hexagonal-cell', 'trigonal-cell',
] as const;
export type CrystalCellModel = (typeof CRYSTAL_CELL_MODELS)[number];
export interface CrystalLatticeParameters {
  a: number; b: number; c: number;
  alpha: number; beta: number; gamma: number;
}

export type ShapeTool =
  | 'line' | 'arrow' | 'curved-arrow' | 'curve' | 'rect' | 'ellipse' | 'circle' | 'angle' | 'triangle' | 'polygon'
  | 'square' | 'pentagon' | 'hexagon' | 'octagon' | 'diamond' | 'star' | 'trapezoid' | 'parallelogram'
  | 'cube' | 'cuboid' | 'triangular-prism' | 'pyramid' | 'tetrahedron' | 'sphere' | 'cylinder' | 'cone'
  | CrystalCellModel;
export type Tool = 'pen' | 'pencil' | 'highlight' | 'eraser' | 'select' | 'text' | ShapeTool;
export type EraserMode = 'stroke' | 'area' | 'object';
export interface ShapeStyle {
  /** Overall alpha for a shape, including its line, fill, arrowhead, and labels. */
  opacity?: number;
  /** Keep converted highlighter shapes in the same ink layer as highlighter strokes. */
  highlightInk?: boolean;
  fillColor?: string | null;
  fillOpacity?: number;
  strokeOpacity?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
}
export function normalizeShapeOpacity(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 1;
}
export type ScientificDiagramLayer = 'drawing' | 'labels' | 'arrows' | 'explanations';
export interface AnnotationObjectMetadata {
  /** Optional editor-only layer metadata; absent on older annotations. */
  diagramLayer?: ScientificDiagramLayer;
  /** Hidden objects remain saved and can be restored from the layer panel. */
  hidden?: boolean;
  /** Objects sharing this ID move and select together in the diagram editor. */
  groupId?: string;
}
export interface CrystalCellSpace {
  model: CrystalCellModel;
  vertices: [number, number, number][];
  edges: [number, number][];
  frame: { x: number; y: number; width: number; height: number };
  rotationX: number;
  rotationY: number;
  /** Optional for compatibility with previously saved cells. */
  parameters?: CrystalLatticeParameters;
  /** Canvas units per lattice unit; absent on older saved cells. */
  projectionScale?: number;
  /** Optional labels for the lattice axes and angles; omitted means hidden. */
  showLatticeLabels?: boolean;
}

/** Distinct ink and graphite tips. Absent brush = classic pen (keeps old records valid). */
export type Brush = 'pen' | 'pencil' | 'pencil-2b' | 'marker' | 'fountain' | 'felt-tip' | 'brush';
export const PEN_BRUSHES = ['pen', 'fountain', 'felt-tip', 'brush'] as const satisfies readonly Brush[];
export const PENCIL_BRUSHES = ['pencil', 'pencil-2b'] as const satisfies readonly Brush[];
export function drawingToolForBrush(brush: Brush): 'pen' | 'pencil' {
  return PENCIL_BRUSHES.includes(brush as (typeof PENCIL_BRUSHES)[number]) ? 'pencil' : 'pen';
}
export interface StrokeObj {
  id: string; type: 'pen' | 'highlight'; color: string; width: number; points: number[];
  brush?: Brush; brushPresetId?: string; widths?: number[]; breaks?: number[];
  /** Optional per-sample device orientation; absent on older strokes and unsupported input. */
  nibRotations?: number[];
  /** Optional normalized tilt magnitude (0–1), only recorded when the device reports tilt. */
  tilts?: number[];
  opacity?: number; roundness?: number;
}
export interface ShapeObj extends ShapeStyle { id: string; type: 'line' | 'arrow' | 'rect' | 'ellipse'; color: string; width: number; x1: number; y1: number; x2: number; y2: number; rotation?: number; solutionCover?: boolean; revealed?: boolean;
  /** Recognised arrow: open chevron head with round caps instead of the filled triangle. */
  chevronHead?: boolean;
  /** Recognised arrow with a head at both ends. */
  doubleHead?: boolean }
export interface PolygonObj extends ShapeStyle {
  id: string; type: 'triangle' | 'polyline'; color: string; width: number; points: number[];
  closed?: boolean; breaks?: number[]; crystal?: CrystalCellSpace; arrowHead?: boolean; smooth?: boolean;
  /** Render each point as a real corner instead of smoothing through quadratic curves. */
  straightSegments?: boolean;
  /** Closed smart-shape cloud: drawn as a smooth scalloped outline, without per-vertex handles. */
  cloud?: boolean;
  /** Recognised heart (also drawn smooth, without per-vertex handles, via `cloud`). */
  heart?: boolean;
  /** Recognised arrow/curved arrow: open chevron head with round caps. */
  chevronHead?: boolean;
  /** Recognised curved arrow with a chevron head at both ends. */
  doubleHead?: boolean;
  /** Recognised template shape (plus, bubble, ...): drawn as a straight polygon, no per-vertex handles. */
  shapeKind?: string;
}
export interface AngleObj extends ShapeStyle {
  id: string; type: 'angle'; color: string; width: number;
  vertex: { x: number; y: number }; firstEnd: { x: number; y: number }; secondEnd: { x: number; y: number };
  showMeasurement?: boolean;
}
export interface CurveAnchor {
  x: number;
  y: number;
  handleIn: { x: number; y: number };
  handleOut: { x: number; y: number };
}
export interface CurveObj extends ShapeStyle {
  id: string;
  type: 'curve';
  color: string;
  width: number;
  anchors: CurveAnchor[];
  mode: 'freehand' | 'bezier' | 'custom';
}
export interface TextObj {
  id: string; type: 'text'; color: string; size: number; x: number; y: number; text: string; width: number;
  opacity?: number; fontWeight?: string;
  /** Hidden source strokes are kept in the same record so conversion can be undone or restored. */
  handwritingSourceIds?: string[];
}
export interface ImageObj {
  id: string; type: 'image'; color: string; x: number; y: number; width: number; height: number;
  src: string; assetId?: string; opacity?: number; placement?: 'behind' | 'front'; lockAspectRatio?: boolean;
  /** Non-destructive crop margins, each stored as a fraction of the source. */
  crop?: ImageCropInsets;
  /** Clockwise quarter-turns are stored as degrees. */
  rotation?: number;
}
export interface ImageCropInsets { left: number; top: number; right: number; bottom: number }

export function normalizeImageCrop(value: unknown): ImageCropInsets {
  const record = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const clamp = (item: unknown) => typeof item === 'number' && Number.isFinite(item)
    ? Math.max(0, Math.min(0.45, item))
    : 0;
  const limitPair = (first: number, second: number): [number, number] => {
    const total = first + second;
    return total > 0.9 ? [first * 0.9 / total, second * 0.9 / total] : [first, second];
  };
  const [left, right] = limitPair(clamp(record.left), clamp(record.right));
  const [top, bottom] = limitPair(clamp(record.top), clamp(record.bottom));
  return { left, top, right, bottom };
}

export function coverImageCrop(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): ImageCropInsets {
  if (![sourceWidth, sourceHeight, targetWidth, targetHeight].every(Number.isFinite)
    || sourceWidth <= 0 || sourceHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return { left: 0, top: 0, right: 0, bottom: 0 };
  }
  const sourceAspect = sourceWidth / sourceHeight;
  const targetAspect = targetWidth / targetHeight;
  if (sourceAspect > targetAspect) {
    const horizontalCrop = Math.max(0, Math.min(0.9, 1 - targetAspect / sourceAspect)) / 2;
    return normalizeImageCrop({ left: horizontalCrop, right: horizontalCrop });
  }
  const verticalCrop = Math.max(0, Math.min(0.9, 1 - sourceAspect / targetAspect)) / 2;
  return normalizeImageCrop({ top: verticalCrop, bottom: verticalCrop });
}

export function imageContentRect(image: ImageObj): Box {
  const crop = normalizeImageCrop(image.crop);
  const sourceWidth = Math.max(0.1, 1 - crop.left - crop.right);
  const sourceHeight = Math.max(0.1, 1 - crop.top - crop.bottom);
  const width = image.width / sourceWidth;
  const height = image.height / sourceHeight;
  return {
    x: image.x - width * crop.left,
    y: image.y - height * crop.top,
    w: width,
    h: height,
  };
}

function normalizedImageRotation(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return ((value % 360) + 360) % 360;
}

function imageRotatedBounds(image: ImageObj): Box {
  const radians = normalizedImageRotation(image.rotation) * Math.PI / 180;
  const width = Math.abs(image.width * Math.cos(radians)) + Math.abs(image.height * Math.sin(radians));
  const height = Math.abs(image.width * Math.sin(radians)) + Math.abs(image.height * Math.cos(radians));
  const centerX = image.x + image.width / 2;
  const centerY = image.y + image.height / 2;
  return { x: centerX - width / 2, y: centerY - height / 2, w: width, h: height };
}
export interface SolutionCoverObj {
  id: string; type: 'solution-cover'; color: string; width: number; points: number[];
  revealed: boolean; revealProgress?: number;
}
export interface ExamQuestionObj { id: string; type: 'exam-question'; color: string; x: number; y: number; width: number; height: number; question: string; options: string[]; correctIndex: number; revealed: boolean; selectedIndex: number | null }
export type AnnObj = (StrokeObj | ShapeObj | PolygonObj | AngleObj | CurveObj | TextObj | ImageObj | SolutionCoverObj | ExamQuestionObj) & AnnotationObjectMetadata;

/** Keeps highlighter strokes above source-page content but below other user ink. */
export function orderAnnotationsByInkLayer(objects: AnnObj[], highlightBehindInk = false): AnnObj[] {
  const visible = objects.filter((object) => !object.hidden);
  const behindImages = visible.filter((object) => object.type === 'image' && object.placement === 'behind');
  const frontImages = visible.filter((object) => object.type === 'image' && object.placement === 'front');
  const regular = visible.filter((object) => !(object.type === 'image' && (object.placement === 'behind' || object.placement === 'front')));
  const isHighlight = (object: AnnObj) => object.type === 'highlight' || ('highlightInk' in object && object.highlightInk === true);
  const ordered = highlightBehindInk
    ? [...regular.filter(isHighlight), ...regular.filter((object) => !isHighlight(object))]
    : regular;
  return [...behindImages, ...ordered, ...frontImages];
}

export const isStroke = (o: AnnObj): o is StrokeObj => o.type === 'pen' || o.type === 'highlight';

/** If a converted text object is removed, reveal its retained original strokes in the same commit. */
export function restoreHandwritingSourcesForDeletedText(current: AnnObj[], next: AnnObj[]): AnnObj[] {
  const nextIds = new Set(next.map((object) => object.id));
  const sourceIds = new Set<string>();
  for (const object of current) {
    if (object.type !== 'text' || nextIds.has(object.id)) continue;
    for (const sourceId of object.handwritingSourceIds ?? []) sourceIds.add(sourceId);
  }
  if (!sourceIds.size) return next;
  return next.map((object) => sourceIds.has(object.id) && object.hidden ? { ...object, hidden: false } : object);
}

export interface Box { x: number; y: number; w: number; h: number }

export const TEXT_FONT = "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif";
export const LINE_HEIGHT = 1.4;

let measureCtx: CanvasRenderingContext2D | null = null;
export function measureText(text: string, size: number) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  const lines = text.split('\n');
  if (!measureCtx) return { w: Math.max(...lines.map((l) => l.length)) * size * 0.55, lines };
  measureCtx.font = `${size}px ${TEXT_FONT}`;
  return { w: Math.max(8, ...lines.map((l) => measureCtx!.measureText(l).width)), lines };
}
export const isRtlText = (s: string) => /[\u0590-\u08FF]/.test(s);

export function bbox(o: AnnObj): Box {
  if (isStroke(o)) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < o.points.length; i += 2) {
      const x = o.points[i], y = o.points[i + 1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const p = o.width / 2;
    return { x: minX - p, y: minY - p, w: maxX - minX + o.width, h: maxY - minY + o.width };
  }
  if (o.type === 'text') {
    const lines = o.text.split('\n').length;
    return { x: o.x, y: o.y, w: o.width, h: lines * o.size * LINE_HEIGHT };
  }
  if (o.type === 'image') return imageRotatedBounds(o);
  if (o.type === 'exam-question') return { x: o.x, y: o.y, w: o.width, h: o.height };
  if (o.type === 'curve') {
    if (!o.anchors.length) return { x: 0, y: 0, w: 0, h: 0 };
    const points = o.anchors.flatMap((anchor) => [anchor, anchor.handleIn, anchor.handleOut]);
    const xs = points.map((point) => point.x), ys = points.map((point) => point.y);
    const pad = o.width / 2;
    return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 };
  }
  if (o.type === 'triangle' || o.type === 'polyline' || o.type === 'solution-cover') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < o.points.length; i += 2) {
      minX = Math.min(minX, o.points[i]); maxX = Math.max(maxX, o.points[i]);
      minY = Math.min(minY, o.points[i + 1]); maxY = Math.max(maxY, o.points[i + 1]);
    }
    const pad = o.width / 2 + (o.type === 'polyline' && o.arrowHead ? o.width * 2.5 : 0);
    const pathBox = { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
    const angle = o.type === 'polyline' ? angleFromPolyline(o) : null;
    if (!angle) return pathBox;
    const angleBox = bbox(angle);
    const x = Math.min(pathBox.x, angleBox.x), y = Math.min(pathBox.y, angleBox.y);
    const maxBoxX = Math.max(pathBox.x + pathBox.w, angleBox.x + angleBox.w);
    const maxBoxY = Math.max(pathBox.y + pathBox.h, angleBox.y + angleBox.h);
    return { x, y, w: maxBoxX - x, h: maxBoxY - y };
  }
  if (o.type === 'angle') {
    const { radius, labelPoint, label } = angleMetrics(o);
    const xs = [o.vertex.x, o.firstEnd.x, o.secondEnd.x, labelPoint.x - label.width / 2, labelPoint.x + label.width / 2];
    const ys = [o.vertex.y, o.firstEnd.y, o.secondEnd.y, labelPoint.y - label.height / 2, labelPoint.y + label.height / 2];
    return {
      x: Math.min(...xs) - radius - o.width,
      y: Math.min(...ys) - radius - o.width,
      w: Math.max(...xs) - Math.min(...xs) + radius * 2 + o.width * 2,
      h: Math.max(...ys) - Math.min(...ys) + radius * 2 + o.width * 2,
    };
  }
  if ('x1' in o) {
    const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2;
    const corners = [
      { x: o.x1, y: o.y1 }, { x: o.x2, y: o.y1 }, { x: o.x2, y: o.y2 }, { x: o.x1, y: o.y2 },
    ].map(({ x, y }) => {
      const a = ((o.rotation ?? 0) * Math.PI) / 180;
      return { x: cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), y: cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a) };
    });
    const x = Math.min(...corners.map((p) => p.x)), y = Math.min(...corners.map((p) => p.y));
    const maxX = Math.max(...corners.map((p) => p.x)), maxY = Math.max(...corners.map((p) => p.y));
    const p = o.width / 2 + (o.type === 'arrow' ? o.width * 3 : 0);
    return { x: x - p, y: y - p, w: maxX - x + p * 2, h: maxY - y + p * 2 };
  }
  return { x: 0, y: 0, w: 0, h: 0 };
}

export function unionBox(objs: AnnObj[]): Box | null {
  if (!objs.length) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const o of objs) {
    const b = bbox(o);
    x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function translate(o: AnnObj, dx: number, dy: number): AnnObj {
  if (isStroke(o)) {
    return { ...o, points: o.points.map((v, i) => (i % 2 === 0 ? v + dx : v + dy)) };
  }
  if (o.type === 'text') return { ...o, x: o.x + dx, y: o.y + dy };
  if (o.type === 'image' || o.type === 'exam-question') return { ...o, x: o.x + dx, y: o.y + dy };
  if (o.type === 'angle') return {
    ...o,
    vertex: { x: o.vertex.x + dx, y: o.vertex.y + dy },
    firstEnd: { x: o.firstEnd.x + dx, y: o.firstEnd.y + dy },
    secondEnd: { x: o.secondEnd.x + dx, y: o.secondEnd.y + dy },
  };
  if (o.type === 'curve') return {
    ...o,
    anchors: o.anchors.map((anchor) => ({
      x: anchor.x + dx, y: anchor.y + dy,
      handleIn: { x: anchor.handleIn.x + dx, y: anchor.handleIn.y + dy },
      handleOut: { x: anchor.handleOut.x + dx, y: anchor.handleOut.y + dy },
    })),
  };
  if (o.type === 'triangle' || o.type === 'polyline' || o.type === 'solution-cover') {
    return {
      ...o,
      points: o.points.map((v, i) => (i % 2 === 0 ? v + dx : v + dy)),
      ...(o.type === 'polyline' && o.crystal ? {
        crystal: { ...o.crystal, frame: { ...o.crystal.frame, x: o.crystal.frame.x + dx, y: o.crystal.frame.y + dy } },
      } : {}),
    };
  }
  if ('x1' in o) return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
  return o;
}

/**
 * Repositions an annotation from one PDF page to another. The anchors refer
 * to the same visual point (normally the dragged cursor); the scales preserve
 * the object's on-screen size when source and destination pages differ.
 */
export function mapAnnotationBetweenPages(
  object: AnnObj,
  sourceAnchor: { x: number; y: number },
  destinationAnchor: { x: number; y: number },
  scaleX: number,
  scaleY: number,
): AnnObj {
  const sx = Number.isFinite(scaleX) && scaleX > 0 ? scaleX : 1;
  const sy = Number.isFinite(scaleY) && scaleY > 0 ? scaleY : 1;
  const averageScale = Math.sqrt(sx * sy);
  const x = (value: number) => destinationAnchor.x + (value - sourceAnchor.x) * sx;
  const y = (value: number) => destinationAnchor.y + (value - sourceAnchor.y) * sy;
  const mapPoints = (points: number[]) => points.map((value, index) => index % 2 === 0 ? x(value) : y(value));

  if (isStroke(object)) {
    return {
      ...object,
      points: mapPoints(object.points),
      width: object.width * averageScale,
      ...(object.widths ? { widths: object.widths.map((value) => value * averageScale) } : {}),
    };
  }
  if (object.type === 'text') {
    return { ...object, x: x(object.x), y: y(object.y), width: object.width * sx, size: object.size * averageScale };
  }
  if (object.type === 'image' || object.type === 'exam-question') {
    return {
      ...object,
      x: x(object.x),
      y: y(object.y),
      width: object.width * sx,
      height: object.height * sy,
    };
  }
  if (object.type === 'angle') {
    return {
      ...object,
      vertex: { x: x(object.vertex.x), y: y(object.vertex.y) },
      firstEnd: { x: x(object.firstEnd.x), y: y(object.firstEnd.y) },
      secondEnd: { x: x(object.secondEnd.x), y: y(object.secondEnd.y) },
      width: object.width * averageScale,
    };
  }
  if (object.type === 'curve') {
    return {
      ...object,
      anchors: object.anchors.map((anchor) => ({
        x: x(anchor.x), y: y(anchor.y),
        handleIn: { x: x(anchor.handleIn.x), y: y(anchor.handleIn.y) },
        handleOut: { x: x(anchor.handleOut.x), y: y(anchor.handleOut.y) },
      })),
      width: object.width * averageScale,
    };
  }
  if (object.type === 'triangle' || object.type === 'polyline' || object.type === 'solution-cover') {
    return {
      ...object,
      points: mapPoints(object.points),
      width: object.width * averageScale,
      ...(object.type === 'polyline' && object.crystal ? {
        crystal: {
          ...object.crystal,
          frame: {
            x: x(object.crystal.frame.x),
            y: y(object.crystal.frame.y),
            width: object.crystal.frame.width * sx,
            height: object.crystal.frame.height * sy,
          },
          ...(object.crystal.projectionScale === undefined
            ? {}
            : { projectionScale: object.crystal.projectionScale * averageScale }),
        },
      } : {}),
    };
  }
  if ('x1' in object) {
    return {
      ...object,
      x1: x(object.x1),
      y1: y(object.y1),
      x2: x(object.x2),
      y2: y(object.y2),
      width: object.width * averageScale,
    };
  }
  return object;
}

function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
const inBox = (x: number, y: number, b: Box, pad = 0) =>
  x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;

export function hitTest(o: AnnObj, x: number, y: number, tol: number): boolean {
  if (!inBox(x, y, bbox(o), tol)) return false;
  if (o.type === 'image') {
    const angle = -normalizedImageRotation(o.rotation) * Math.PI / 180;
    const centerX = o.x + o.width / 2, centerY = o.y + o.height / 2;
    const dx = x - centerX, dy = y - centerY;
    const localX = centerX + dx * Math.cos(angle) - dy * Math.sin(angle);
    const localY = centerY + dx * Math.sin(angle) + dy * Math.cos(angle);
    return inBox(localX, localY, { x: o.x, y: o.y, w: o.width, h: o.height }, tol);
  }
  if (o.type === 'text' || o.type === 'exam-question') return true;
  if (isStroke(o)) {
    const r = tol + o.width / 2;
    const p = o.points;
    if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= r;
    const breaks = new Set(o.breaks ?? []);
    for (let i = 0; i + 3 < p.length; i += 2) {
      if (breaks.has(i / 2 + 1)) continue;
      if (distSeg(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= r) return true;
    }
    return false;
  }
  if (o.type === 'curve') return curveHitTest(o.anchors, x, y, tol + o.width / 2);
  if (o.type === 'angle') {
    const { arcPoints, labelPoint, label } = angleMetrics(o);
    const r = tol + o.width / 2;
    const onRay = distSeg(x, y, o.vertex.x, o.vertex.y, o.firstEnd.x, o.firstEnd.y) <= r
      || distSeg(x, y, o.vertex.x, o.vertex.y, o.secondEnd.x, o.secondEnd.y) <= r;
    if (onRay) return true;
    for (let i = 0; i + 3 < arcPoints.length; i += 2) {
      if (distSeg(x, y, arcPoints[i]!, arcPoints[i + 1]!, arcPoints[i + 2]!, arcPoints[i + 3]!) <= r) return true;
    }
    return o.showMeasurement !== false
      && inBox(x, y, { x: labelPoint.x - label.width / 2, y: labelPoint.y - label.height / 2, w: label.width, h: label.height }, tol);
  }
  const r = tol + o.width / 2;
  if (o.type === 'triangle' || o.type === 'polyline' || o.type === 'solution-cover') {
    if (o.type === 'solution-cover' && !o.revealed && (o.revealProgress ?? 0) < 1 && pointInPoly(x, y, o.points)) return true;
    if (o.type !== 'solution-cover' && 'fillColor' in o && o.fillColor && (o.fillOpacity ?? 1) > 0 && pointInPoly(x, y, o.points)) return true;
    const count = Math.floor(o.points.length / 2);
    const edgeCount = o.type === 'triangle' || o.type === 'solution-cover' || ('closed' in o && o.closed) ? count : count - 1;
    for (let i = 0; i < edgeCount; i++) {
      if (o.type === 'polyline' && o.breaks?.includes(i + 1)) continue;
      const j = (i + 1) % count;
      if (distSeg(x, y, o.points[i * 2], o.points[i * 2 + 1], o.points[j * 2], o.points[j * 2 + 1]) <= r) return true;
    }
    return false;
  }
  if (!('x1' in o)) return false;
  if (o.type === 'line' || o.type === 'arrow') return distSeg(x, y, o.x1, o.y1, o.x2, o.y2) <= r;
  if (o.type === 'rect') {
    const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2;
    const a = -((o.rotation ?? 0) * Math.PI) / 180;
    const qx = cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a);
    const qy = cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
    const { x1, y1, x2, y2 } = o;
    if (o.fillColor && (o.fillOpacity ?? 1) > 0 && inBox(qx, qy, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) })) return true;
    return (
      distSeg(qx, qy, x1, y1, x2, y1) <= r || distSeg(qx, qy, x2, y1, x2, y2) <= r ||
      distSeg(qx, qy, x2, y2, x1, y2) <= r || distSeg(qx, qy, x1, y2, x1, y1) <= r
    );
  }
  const cx = (o.x1 + o.x2) / 2, cy = (o.y1 + o.y2) / 2;
  const a = -((o.rotation ?? 0) * Math.PI) / 180;
  const px = x - cx, py = y - cy;
  const localX = cx + px * Math.cos(a) - py * Math.sin(a);
  const localY = cy + px * Math.sin(a) + py * Math.cos(a);
  const rx = Math.max(1, Math.abs(o.x2 - o.x1) / 2), ry = Math.max(1, Math.abs(o.y2 - o.y1) / 2);
  const d = Math.hypot((localX - cx) / rx, (localY - cy) / ry);
  if (o.fillColor && (o.fillOpacity ?? 1) > 0 && d <= 1) return true;
  return Math.abs(d - 1) * Math.min(rx, ry) <= r;
}

export function pointInPoly(x: number, y: number, poly: number[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function lassoSelect(objs: AnnObj[], poly: number[]): string[] {
  if (poly.length < 6) return [];
  return objs
    .filter((o) => {
      if (isStroke(o)) {
        for (let i = 0; i < o.points.length; i += 2) if (pointInPoly(o.points[i], o.points[i + 1], poly)) return true;
        return false;
      }
      const b = bbox(o);
      return pointInPoly(b.x + b.w / 2, b.y + b.h / 2, poly);
    })
    .map((o) => o.id);
}

function strokeRanges(pointCount: number, breaks: number[] = []) {
  const starts = [...new Set(breaks.filter((n) => Number.isInteger(n) && n > 0 && n < pointCount))].sort((a, b) => a - b);
  const bounds = [0, ...starts, pointCount];
  return bounds.slice(0, -1).map((start, i) => [start, bounds[i + 1]] as const);
}

function strokePathSegment(p: number[]): string {
  if (p.length < 2) return '';
  if (p.length === 2) return `M${p[0]} ${p[1]}l0.01 0`;
  if (p.length === 4) return `M${p[0]} ${p[1]}L${p[2]} ${p[3]}`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i + 2 < p.length; i += 2) {
    const mx = (p[i] + p[i + 2]) / 2, my = (p[i + 1] + p[i + 3]) / 2;
    d += `Q${p[i]} ${p[i + 1]} ${mx} ${my}`;
  }
  const n = p.length;
  return `${d}L${p[n - 2]} ${p[n - 1]}`;
}

export function strokePath(p: number[], breaks: number[] = []): string {
  if (p.length < 2) return '';
  return strokeRanges(p.length / 2, breaks)
    .map(([start, end]) => strokePathSegment(p.slice(start * 2, end * 2)))
    .join('');
}

export function straightPolylinePath(points: number[]): string {
  if (points.length < 2) return '';
  let path = `M${points[0]} ${points[1]}`;
  for (let index = 2; index + 1 < points.length; index += 2) {
    path += `L${points[index]} ${points[index + 1]}`;
  }
  return path;
}

/** Closed smooth outline through the midpoints of a polygon's edges (each vertex is a quadratic control point). */
export function smoothClosedPath(points: number[]): string {
  const count = Math.floor(points.length / 2);
  if (count < 3) return strokePath(points);
  const px = (i: number) => points[((i + count) % count) * 2]!;
  const py = (i: number) => points[((i + count) % count) * 2 + 1]!;
  let path = `M${(px(0) + px(1)) / 2} ${(py(0) + py(1)) / 2}`;
  for (let i = 1; i <= count; i++) {
    path += `Q${px(i)} ${py(i)} ${(px(i) + px(i + 1)) / 2} ${(py(i) + py(i + 1)) / 2}`;
  }
  return `${path}Z`;
}

export function smoothStrokePath(points: number[]): string {
  const count = Math.floor(points.length / 2);
  if (count < 3) return strokePath(points);
  let path = `M${points[0]} ${points[1]}`;
  for (let i = 1; i < count - 1; i++) {
    const midX = (points[i * 2]! + points[(i + 1) * 2]!) / 2;
    const midY = (points[i * 2 + 1]! + points[(i + 1) * 2 + 1]!) / 2;
    path += `Q${points[i * 2]} ${points[i * 2 + 1]} ${midX} ${midY}`;
  }
  path += `L${points[(count - 1) * 2]} ${points[(count - 1) * 2 + 1]}`;
  return path;
}

export function arrowHead(o: ShapeObj): string {
  const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
  const len = Math.max(6, o.width * 2.8);
  const a1 = ang + Math.PI - 0.34, a2 = ang + Math.PI + 0.34;
  return `M${o.x2} ${o.y2}L${o.x2 + len * Math.cos(a1)} ${o.y2 + len * Math.sin(a1)}L${o.x2 + len * Math.cos(a2)} ${o.y2 + len * Math.sin(a2)}Z`;
}

/** Open chevron head (two wings, round caps) with the tip at (x, y) and the shaft arriving from direction `ang` (radians, tail to tip). */
export function chevronHeadPath(x: number, y: number, ang: number, width: number): string {
  const len = Math.max(12, width * 4.6);
  const a1 = ang + Math.PI - 0.52, a2 = ang + Math.PI + 0.52;
  return `M${x + len * Math.cos(a1)} ${y + len * Math.sin(a1)}L${x} ${y}L${x + len * Math.cos(a2)} ${y + len * Math.sin(a2)}`;
}

/** Chevron heads for a recognised arrow: at the tip, and at the tail when `doubleHead` is set. */
export function arrowChevronPath(o: ShapeObj): string {
  const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
  const head = chevronHeadPath(o.x2, o.y2, ang, o.width);
  return o.doubleHead ? head + chevronHeadPath(o.x1, o.y1, ang + Math.PI, o.width) : head;
}

/** Chevron head(s) at the end of a polyline arrow (and its start when `doubleHead`). */
export function polylineChevronPath(o: Pick<PolygonObj, 'points' | 'width' | 'doubleHead'>): string {
  const n = Math.floor(o.points.length / 2);
  if (n < 2) return '';
  const dir = (from: number, to: number, step: number) => {
    let k = from;
    while (k !== to && Math.hypot(o.points[to * 2]! - o.points[k * 2]!, o.points[to * 2 + 1]! - o.points[k * 2 + 1]!) < 0.01) k += step;
    return Math.atan2(o.points[to * 2 + 1]! - o.points[k * 2 + 1]!, o.points[to * 2]! - o.points[k * 2]!);
  };
  const end = chevronHeadPath(o.points[(n - 1) * 2]!, o.points[(n - 1) * 2 + 1]!, dir(n - 2, n - 1, -1), o.width);
  if (!o.doubleHead) return end;
  return end + chevronHeadPath(o.points[0]!, o.points[1]!, dir(1, 0, -1), o.width);
}

export function polylineArrowHead(o: Pick<PolygonObj, 'points' | 'width'>): string {
  const count = Math.floor(o.points.length / 2);
  if (count < 2) return '';
  const x2 = o.points[(count - 1) * 2]!, y2 = o.points[(count - 1) * 2 + 1]!;
  let previous = count - 2;
  while (previous > 0 && Math.hypot(x2 - o.points[previous * 2]!, y2 - o.points[previous * 2 + 1]!) < 0.01) previous--;
  const ang = Math.atan2(y2 - o.points[previous * 2 + 1]!, x2 - o.points[previous * 2]!);
  const len = Math.max(6, o.width * 2.8);
  const a1 = ang + Math.PI - 0.34, a2 = ang + Math.PI + 0.34;
  return `M${x2} ${y2}L${x2 + len * Math.cos(a1)} ${y2 + len * Math.sin(a1)}L${x2 + len * Math.cos(a2)} ${y2 + len * Math.sin(a2)}Z`;
}
/** Drop near-duplicate points to keep stored strokes small. */
export function simplify(points: number[], minDist = 0.6): number[] {
  if (points.length <= 4) return points;
  const out = [points[0], points[1]];
  for (let i = 2; i < points.length - 2; i += 2) {
    const lx = out[out.length - 2], ly = out[out.length - 1];
    if (Math.hypot(points[i] - lx, points[i + 1] - ly) >= minDist) out.push(points[i], points[i + 1]);
  }
  out.push(points[points.length - 2], points[points.length - 1]);
  return out.map((v) => Math.round(v * 100) / 100);
}

export const INK_COLORS = ['#13213a', '#0f6e73', '#b5462e', '#8a5b00', '#2a5aa8', '#3f7d3a', '#7a3f8f'];
/** Brighter inks for dark boards. Offered next to INK_COLORS; nothing is recolored automatically. */
export const BOARD_INK_COLORS = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#60a5fa', '#c084fc', '#ffffff'];
export const INK_PALETTE = [...INK_COLORS, ...BOARD_INK_COLORS];
export const HIGHLIGHT_COLORS = ['#f2d43b', '#7fd6c2', '#f5a3b8', '#9cc4ff', '#f7b267'];
export const SIZE_LEVELS: Record<'pen' | 'highlight' | 'shape' | 'text', number[]> = {
  pen: [1.2, 2.2, 3.6, 6],
  highlight: [8, 12, 18, 26],
  shape: [1.2, 2.2, 3.6, 6],
  text: [12, 16, 22, 30],
};

export const BRUSHES: Brush[] = ['pen', 'pencil', 'pencil-2b', 'marker', 'fountain', 'felt-tip', 'brush'];
export const BRUSH_WIDTHS: Record<Brush, number[]> = {
  pen: [1.2, 2.2, 3.6, 6],
  pencil: [0.8, 1.4, 2.2, 3.4],
  'pencil-2b': [1, 1.8, 2.8, 4.2],
  marker: [4, 6, 9, 13],
  fountain: [1.6, 2.8, 4.4, 7],
  'felt-tip': [1.2, 2.2, 3.6, 6],
  brush: [1.6, 2.8, 4.4, 7],
};
export const SHAPES = [
  'line', 'arrow', 'curved-arrow', 'curve', 'rect', 'ellipse', 'circle', 'angle', 'triangle', 'polygon',
  'square', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'trapezoid', 'parallelogram',
  'cube', 'cuboid', 'triangular-prism', 'pyramid', 'tetrahedron', 'sphere', 'cylinder', 'cone',
  ...CRYSTAL_CELL_MODELS,
] as const satisfies readonly ShapeTool[];

/** Variable-width outline (fountain pen) from centre points and per-point width factors. */
/** True for a dot or very short tick: total path length under 1.5x the pen width. */
export function isDotSegment(p: number[], w: number): boolean {
  let length = 0;
  for (let i = 2; i + 1 < p.length; i += 2) length += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
  return length < w * 1.5;
}

function fountainSegmentOutline(p: number[], ws: number[] | undefined, w: number, dotFloor = false): string {
  const n = p.length / 2;
  const dot = dotFloor && n >= 2 && isDotSegment(p, w);
  if (n < 2) {
    const r = Math.max(0.4, w / 2), x = p[0], y = p[1];
    return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  }
  const left: string[] = [], right: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = p[b * 2] - p[a * 2], ty = p[b * 2 + 1] - p[a * 2 + 1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const taper = dot ? 1 : Math.min(1, (i + 1) / 3, (n - i) / 3);
    const r = (w * (dot ? Math.max(1, ws?.[i] ?? 1) : (ws?.[i] ?? 1)) * (0.35 + 0.65 * taper)) / 2;
    const x = p[i * 2], y = p[i * 2 + 1];
    left.push(`${(x - ty * r).toFixed(2)} ${(y + tx * r).toFixed(2)}`);
    right.push(`${(x + ty * r).toFixed(2)} ${(y - tx * r).toFixed(2)}`);
  }
  return `M${left.join('L')}L${right.reverse().join('L')}Z`;
}

export function fountainOutline(p: number[], ws: number[] | undefined, w: number, breaks: number[] = [], dotFloor = false): string {
  if (!p.length) return '';
  return strokeRanges(p.length / 2, breaks)
    .map(([start, end]) => fountainSegmentOutline(p.slice(start * 2, end * 2), ws?.slice(start, end), w, dotFloor))
    .join('');
}

export type TipGeometryKind = 'round' | 'flat' | 'chisel';
export interface TipGeometrySpec {
  kind: Exclude<TipGeometryKind, 'round'>;
  /** Default page-space bearing, replaced by reported per-sample orientation when present. */
  angleDegrees: number;
  /** Minor-to-major face ratio for the flat edge. */
  aspectRatio?: number;
}

interface NibPoint { x: number; y: number }

function nibFaceCorners(width: number, geometry: TipGeometrySpec, rotationDegrees = 0, tilt = 0): NibPoint[] {
  const angle = (geometry.angleDegrees + rotationDegrees) * Math.PI / 180;
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const vx = -uy, vy = ux;
  const halfMajor = width / 2;
  const baseAspect = geometry.aspectRatio ?? (geometry.kind === 'chisel' ? 0.32 : 0.1);
  const aspect = baseAspect + Math.max(0, Math.min(1, tilt)) * (0.76 - baseAspect);
  const halfMinor = Math.max(0.15, width * aspect / 2);
  const shear = geometry.kind === 'chisel' ? width * (0.34 + Math.max(0, Math.min(1, tilt)) * 0.12) : 0;
  return [
    { x: -ux * halfMajor - vx * halfMinor, y: -uy * halfMajor - vy * halfMinor },
    { x: ux * halfMajor - vx * halfMinor, y: uy * halfMajor - vy * halfMinor },
    { x: ux * halfMajor + vx * halfMinor + ux * shear, y: uy * halfMajor + vy * halfMinor + uy * shear },
    { x: -ux * halfMajor + vx * halfMinor + ux * shear, y: -uy * halfMajor + vy * halfMinor + uy * shear },
  ];
}

function sweptNibSegmentOutline(
  points: number[],
  pressure: number[] | undefined,
  width: number,
  geometry: TipGeometrySpec,
  nibRotations?: number[],
  tilts?: number[],
): string {
  const count = Math.floor(points.length / 2);
  if (!count) return '';
  const factors = pressure && hasVariableWidthFactors(pressure) ? pressure : undefined;
  const faceAt = (index: number) => {
    const factor = Math.max(0.1, Math.min(2.5, factors?.[index] ?? 1));
    const corners = nibFaceCorners(
      width * factor,
      geometry,
      Number.isFinite(nibRotations?.[index]) ? nibRotations![index]! : 0,
      Number.isFinite(tilts?.[index]) ? tilts![index]! : 0,
    );
    const x = points[index * 2]!, y = points[index * 2 + 1]!;
    return corners.map((corner) => ({ x: x + corner.x, y: y + corner.y }));
  };
  if (count === 1) {
    const corners = faceAt(0);
    return `M${corners.map((point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join('L')}Z`;
  }
  const left: NibPoint[] = [];
  const right: NibPoint[] = [];
  const radians = geometry.angleDegrees * Math.PI / 180;
  const ux = Math.cos(radians), uy = Math.sin(radians);
  for (let index = 0; index < count; index++) {
    const before = Math.max(0, index - 1);
    const after = Math.min(count - 1, index + 1);
    let tx = points[after * 2]! - points[before * 2]!;
    let ty = points[after * 2 + 1]! - points[before * 2 + 1]!;
    let length = Math.hypot(tx, ty);
    if (length < 0.0001 && index + 1 < count) {
      tx = points[(index + 1) * 2]! - points[index * 2]!;
      ty = points[(index + 1) * 2 + 1]! - points[index * 2 + 1]!;
      length = Math.hypot(tx, ty);
    }
    if (length < 0.0001) { tx = ux; ty = uy; length = 1; }
    const nx = -ty / length, ny = tx / length;
    const face = faceAt(index);
    let maxProjection = Number.NEGATIVE_INFINITY, minProjection = Number.POSITIVE_INFINITY;
    for (const corner of face) {
      const projection = corner.x * nx + corner.y * ny;
      maxProjection = Math.max(maxProjection, projection);
      minProjection = Math.min(minProjection, projection);
    }
    let maxX = 0, maxY = 0, maxCount = 0, minX = 0, minY = 0, minCount = 0;
    for (const corner of face) {
      const projection = corner.x * nx + corner.y * ny;
      if (Math.abs(projection - maxProjection) < 0.001) { maxX += corner.x; maxY += corner.y; maxCount++; }
      if (Math.abs(projection - minProjection) < 0.001) { minX += corner.x; minY += corner.y; minCount++; }
    }
    const maximum = { x: maxX / maxCount, y: maxY / maxCount };
    const minimum = { x: minX / minCount, y: minY / minCount };
    left.push(maximum);
    right.push(minimum);
  }
  const outline = [...left, ...right.reverse()];
  return `M${outline.map((point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join('L')}Z`;
}

/** Sweep a fixed-orientation flat or chisel nib along a sampled path. */
export function sweptNibOutline(
  points: number[],
  pressure: number[] | undefined,
  width: number,
  geometry: TipGeometrySpec,
  breaks: number[] = [],
  nibRotations?: number[],
  tilts?: number[],
): string {
  if (!points.length || !Number.isFinite(width) || width <= 0) return '';
  return strokeRanges(Math.floor(points.length / 2), breaks)
    .map(([start, end]) => sweptNibSegmentOutline(
      points.slice(start * 2, end * 2), pressure?.slice(start, end), width, geometry,
      nibRotations?.slice(start, end), tilts?.slice(start, end),
    ))
    .filter(Boolean)
    .join('');
}

export function hasVariableWidthFactors(widths: number[] | undefined): widths is number[] {
  if (!widths || widths.length < 2) return false;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const width of widths) {
    if (!Number.isFinite(width) || width <= 0) continue;
    min = Math.min(min, width);
    max = Math.max(max, width);
  }
  return Number.isFinite(min) && max - min > 0.001;
}

/**
 * Derive nib shape from the path itself, then multiply by reported pressure
 * factors when present. No movement-speed or device-specific pressure guess.
 */
export function inkNibWidthFactors(
  points: number[],
  pressureFactors: number[] | undefined,
  style: 'fountain' | 'brush' | 'marker',
  breaks: number[] = [],
  nibAngleDegrees?: number,
  nibRotations?: number[],
  tilts?: number[],
): number[] {
  const pointCount = Math.floor(points.length / 2);
  const widths = new Array<number>(pointCount).fill(1);
  const variablePressure = hasVariableWidthFactors(pressureFactors) ? pressureFactors : undefined;
  for (const [start, end] of strokeRanges(pointCount, breaks)) {
    for (let i = start; i < end; i++) {
      const before = Math.max(start, i - 1);
      const after = Math.min(end - 1, i + 1);
      let dx = points[after * 2]! - points[before * 2]!;
      let dy = points[after * 2 + 1]! - points[before * 2 + 1]!;
      let length = Math.hypot(dx, dy);
      if (length < 0.0001 && i + 1 < end) {
        dx = points[(i + 1) * 2]! - points[i * 2]!;
        dy = points[(i + 1) * 2 + 1]! - points[i * 2 + 1]!;
        length = Math.hypot(dx, dy);
      }
      const angle = length > 0.0001 ? Math.atan2(dy, dx) : Math.PI / 4;
      const rotation = Number.isFinite(nibRotations?.[i]) ? nibRotations![i]! : 0;
      const baseNibAngle = Number.isFinite(nibAngleDegrees) ? nibAngleDegrees! : style === 'marker' ? 30 : 45;
      const nibAngle = (baseNibAngle + rotation) * Math.PI / 180;
      const orientation = Math.abs(Math.sin(angle - nibAngle));
      let geometryFactor: number;
      if (style === 'fountain') {
        // A broad, fixed-angle nib has a fine cross-stroke and a wide downstroke.
        geometryFactor = 0.08 + orientation * 2.3;
      } else if (style === 'marker') {
        // A chisel tip has its own 30° edge orientation, separate from the fountain nib.
        const chiselOrientation = Math.abs(Math.sin(angle - nibAngle));
        geometryFactor = 0.22 + chiselOrientation * 1.45;
      } else {
        const hasIncoming = i > start;
        const hasOutgoing = i + 1 < end;
        let turnFactor = 0;
        if (hasIncoming && hasOutgoing) {
          const inX = points[i * 2]! - points[(i - 1) * 2]!;
          const inY = points[i * 2 + 1]! - points[(i - 1) * 2 + 1]!;
          const outX = points[(i + 1) * 2]! - points[i * 2]!;
          const outY = points[(i + 1) * 2 + 1]! - points[i * 2 + 1]!;
          const inLength = Math.hypot(inX, inY);
          const outLength = Math.hypot(outX, outY);
          if (inLength > 0.0001 && outLength > 0.0001) {
            const cosine = Math.max(-1, Math.min(1, (inX * outX + inY * outY) / (inLength * outLength)));
            turnFactor = Math.min(1, Math.acos(cosine) / (Math.PI / 2));
          }
        }
        // Brush pressure from bends is visible through the body, even without stylus pressure.
        geometryFactor = 0.25 + turnFactor * 1.7 + orientation * 0.95;
      }
      const reportedPressure = variablePressure?.[i];
      const pressureFactor = Number.isFinite(reportedPressure)
        ? Math.max(0.1, Math.min(2.5, reportedPressure!))
        : 1;
      const tilt = Number.isFinite(tilts?.[i]) ? Math.max(0, Math.min(1, tilts![i]!)) : 0;
      const tiltSpread = style === 'brush' ? 0.55 : style === 'marker' ? 0.24 : 0.12;
      widths[i] = geometryFactor * pressureFactor * (1 + tilt * tiltSpread);
    }
  }
  return widths;
}

/** Offset a sampled path along its local normal for subtle brush bristle tracks. */
export function offsetStrokePoints(points: number[], distance: number, breaks: number[] = []): number[] {
  const offset = points.slice();
  for (const [start, end] of strokeRanges(Math.floor(points.length / 2), breaks)) {
    for (let i = start; i < end; i++) {
      const before = Math.max(start, i - 1);
      const after = Math.min(end - 1, i + 1);
      const dx = points[after * 2]! - points[before * 2]!;
      const dy = points[after * 2 + 1]! - points[before * 2 + 1]!;
      const length = Math.hypot(dx, dy);
      if (length < 0.0001) continue;
      offset[i * 2] = points[i * 2]! - dy / length * distance;
      offset[i * 2 + 1] = points[i * 2 + 1]! + dx / length * distance;
    }
  }
  return offset;
}

/** Simplify a stroke while keeping optional per-sample attributes aligned. */
export function simplifyStroke(
  points: number[],
  widths: number[] | undefined,
  minDist = 0.6,
  breaks: number[] = [],
  samples: { nibRotations?: number[]; tilts?: number[] } = {},
): { points: number[]; widths?: number[]; breaks?: number[]; nibRotations?: number[]; tilts?: number[] } {
  const count = Math.floor(points.length / 2);
  const ranges = strokeRanges(count, breaks);
  const outPoints: number[] = [];
  const outWidths: number[] = [];
  const outNibRotations: number[] = [];
  const outTilts: number[] = [];
  const outBreaks: number[] = [];
  for (const [start, end] of ranges) {
    if (outPoints.length) outBreaks.push(outPoints.length / 2);
    const kept = [start];
    for (let index = start + 1; index < end - 1; index++) {
      const previous = kept[kept.length - 1]!;
      if (Math.hypot(points[index * 2]! - points[previous * 2]!, points[index * 2 + 1]! - points[previous * 2 + 1]!) >= minDist) {
        kept.push(index);
      }
    }
    if (end - start > 1) kept.push(end - 1);
    for (const index of kept) {
      outPoints.push(points[index * 2]!, points[index * 2 + 1]!);
      if (widths) outWidths.push(widths[index] ?? 1);
      if (samples.nibRotations) outNibRotations.push(samples.nibRotations[index] ?? 0);
      if (samples.tilts) outTilts.push(samples.tilts[index] ?? 0);
    }
  }
  return {
    points: outPoints.map((value) => Math.round(value * 100) / 100),
    ...(widths ? { widths: outWidths.map((value) => Math.round(value * 100) / 100) } : {}),
    ...(outBreaks.length ? { breaks: outBreaks } : {}),
    ...(samples.nibRotations ? { nibRotations: outNibRotations } : {}),
    ...(samples.tilts ? { tilts: outTilts } : {}),
  };
}

/** True for very dark ink (render-only helper: the stroke colour itself is never changed or saved). */
export function isDarkInkColor(color: unknown): boolean {
  if (typeof color !== 'string') return false;
  let hex = color.trim().toLowerCase();
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(hex)) return false;
  if (hex.length === 4) hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) < 0.06;
}
