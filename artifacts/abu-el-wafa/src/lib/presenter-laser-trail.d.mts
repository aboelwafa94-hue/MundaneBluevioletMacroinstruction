export const PRESENTER_LASER_TRAIL_DURATION_MS: number;
export const MIN_PRESENTER_LASER_TRAIL_DURATION_SECONDS: number;
export const MAX_PRESENTER_LASER_TRAIL_DURATION_SECONDS: number;
export const DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS: number;

export function normalizeLaserTrailDurationSeconds(value: unknown): number;
export function laserTrailDurationMs(seconds: number): number;

export function appendLaserTrailPoint(
  points: Array<[number, number]>,
  x: number,
  y: number,
): Array<[number, number]>;

export function laserTrailPath(points: Array<[number, number]>): string;
