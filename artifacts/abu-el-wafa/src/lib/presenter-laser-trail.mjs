const MIN_POINT_DISTANCE = 1.5;
const MAX_TRAIL_POINTS = 700;
export const PRESENTER_LASER_TRAIL_DURATION_MS = 10_000;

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
