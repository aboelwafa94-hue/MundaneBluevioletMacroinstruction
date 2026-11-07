export function normalizeDegrees(angle: number): number;
export function snapDegrees(angle: number, step?: number): number;
export function projectToGuide(
  point: { x: number; y: number },
  origin: { x: number; y: number },
  angleRadians: number,
): { x: number; y: number };
export function rulerLengthFromPoint(
  point: { x: number; y: number },
  origin: { x: number; y: number },
  angleRadians: number,
  minimumLength: number,
): number;
export function createRulerStroke(options: {
  id: string;
  points: number[];
  color: string;
  width: number;
  brush?: 'pen' | 'pencil' | 'marker' | 'fountain';
  highlight?: boolean;
  opacity?: number;
  roundness?: number;
}): {
  id: string;
  type: 'pen' | 'highlight';
  points: number[];
  color: string;
  width: number;
  brush?: 'pen' | 'pencil' | 'marker' | 'fountain';
  opacity: number;
  roundness: number;
};
export function clientToPagePoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  pageWidth: number,
  pageHeight: number,
): { x: number; y: number };
export function pointOnCircle(center: { x: number; y: number }, radius: number, angleRadians: number): { x: number; y: number };
export function compassPoints(center: { x: number; y: number }, radius: number, startAngle: number, sweep: number, segments?: number): number[];
export function shortestAngleDelta(from: number, to: number): number;
export function canStartGeometryPointer(pointerType: string, button: number, activePointerId: number | null): boolean;
export function isGeometryDrawEnabled(state: { locked?: boolean; mode?: string } | null | undefined): boolean;
export function geometryLockChange(locked: boolean, canLock: boolean): {
  locked: boolean;
  mode: 'adjust' | 'draw';
  placement: null;
} | null;
