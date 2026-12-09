const MIN_POINT_DISTANCE = 1.5;
const MAX_TRAIL_POINTS = 700;
export const MIN_PRESENTER_LASER_TRAIL_DURATION_SECONDS = 1;
export const MAX_PRESENTER_LASER_TRAIL_DURATION_SECONDS = 30;
export const DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS = 10;
export const PRESENTER_LASER_TRAIL_DURATION_MS = DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS * 1_000;

export function normalizeLaserTrailDurationSeconds(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return DEFAULT_PRESENTER_LASER_TRAIL_DURATION_SECONDS;
  return Math.min(
    MAX_PRESENTER_LASER_TRAIL_DURATION_SECONDS,
    Math.max(MIN_PRESENTER_LASER_TRAIL_DURATION_SECONDS, Math.round(seconds)),
  );
}

export function laserTrailDurationMs(seconds) {
  return normalizeLaserTrailDurationSeconds(seconds) * 1_000;
}

export function appendLaserTrailPoint(points, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return points;
  const previous = points.at(-1);
  if (previous && Math.hypot(x - previous[0], y - previous[1]) < MIN_POINT_DISTANCE) return points;

  const next = [...points, [x, y]];
  return next.length > MAX_TRAIL_POINTS
    ? [next[0], ...next.slice(-(MAX_TRAIL_POINTS - 1))]
    : next;
}

export function laserTrailPath(points) {
  if (!points.length) return '';
  const coordinate = (value) => Math.round(value * 10) / 10;
  return points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'} ${coordinate(x)} ${coordinate(y)}`).join(' ');
}
