export function normalizeDegrees(angle: number): number;
export function snapDegrees(angle: number, step?: number): number;
export function projectToGuide(
  point: { x: number; y: number },
  origin: { x: number; y: number },
  angleRadians: number,
): { x: number; y: number };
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
