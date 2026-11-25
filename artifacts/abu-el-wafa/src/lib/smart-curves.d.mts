export type CurveMode = 'freehand' | 'bezier' | 'custom';
export interface CurveAnchor {
  x: number;
  y: number;
  handleIn: { x: number; y: number };
  handleOut: { x: number; y: number };
}

export function fitStrokeToCurve(points: number[], mode?: CurveMode): CurveAnchor[];
export function curvePath(anchors: CurveAnchor[]): string;
export function sampleCurve(anchors: CurveAnchor[], stepsPerSegment?: number): { x: number; y: number }[];
export function insertCurveAnchorAtPoint(anchors: CurveAnchor[], target: { x: number; y: number }): CurveAnchor[];
export function removeCurveAnchor(anchors: CurveAnchor[], index: number): CurveAnchor[];
export function curveHitTest(anchors: CurveAnchor[], x: number, y: number, tolerance: number): boolean;
