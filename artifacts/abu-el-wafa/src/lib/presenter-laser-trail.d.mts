export const PRESENTER_LASER_TRAIL_DURATION_MS: number;

export function appendLaserTrailPoint(
  points: Array<[number, number]>,
  x: number,
  y: number,
): Array<[number, number]>;

export function laserTrailPath(points: Array<[number, number]>): string;
