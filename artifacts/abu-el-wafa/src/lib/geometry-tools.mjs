export function normalizeDegrees(angle) {
  const value = Number.isFinite(angle) ? angle : 0;
  return ((value % 360) + 360) % 360;
}

export function snapDegrees(angle, step = 15) {
  const increment = Number.isFinite(step) && step > 0 ? step : 15;
  return normalizeDegrees(Math.round(angle / increment) * increment);
}

export function projectToGuide(point, origin, angleRadians) {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const distance = dx * Math.cos(angleRadians) + dy * Math.sin(angleRadians);
  return {
    x: origin.x + distance * Math.cos(angleRadians),
    y: origin.y + distance * Math.sin(angleRadians),
  };
}

export function rulerLengthFromPoint(point, origin, angleRadians, minimumLength) {
  const projection = (point.x - origin.x) * Math.cos(angleRadians)
    + (point.y - origin.y) * Math.sin(angleRadians);
  return Math.max(minimumLength, projection * 2);
}

export function createRulerStroke({ id, points, color, width, brush = 'pen', highlight = false, opacity = 100, roundness = 100 }) {
  const stroke = {
    id,
    type: highlight ? 'highlight' : 'pen',
    color,
    width,
    points,
    brush: highlight ? undefined : brush,
    roundness,
    opacity: Math.max(0, Math.min(100, opacity)) / 100,
  };
  if (stroke.brush === undefined) delete stroke.brush;
  return stroke;
}

export function clientToPagePoint(clientX, clientY, rect, pageWidth, pageHeight) {
  const left = Number.isFinite(rect?.left) ? rect.left : 0;
  const top = Number.isFinite(rect?.top) ? rect.top : 0;
  const width = Number.isFinite(rect?.width) ? Math.max(1, rect.width) : 1;
  const height = Number.isFinite(rect?.height) ? Math.max(1, rect.height) : 1;
  return {
    x: ((clientX - left) / width) * pageWidth,
    y: ((clientY - top) / height) * pageHeight,
  };
}

export function pointOnCircle(center, radius, angleRadians) {
  return {
    x: center.x + radius * Math.cos(angleRadians),
    y: center.y + radius * Math.sin(angleRadians),
  };
}

export function compassPoints(center, radius, startAngle, sweep, segments = 48) {
  const count = Math.max(2, Math.min(240, Math.floor(segments)));
  return Array.from({ length: count + 1 }, (_, index) => {
    const angle = startAngle + (sweep * index) / count;
    const point = pointOnCircle(center, radius, angle);
    return [point.x, point.y];
  }).flat();
}

export function shortestAngleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function canStartGeometryPointer(pointerType, button, activePointerId) {
  return pointerType !== 'touch' && button === 0 && activePointerId == null;
}

export function isGeometryDrawEnabled(state) {
  return state?.locked === true && state?.mode === 'draw';
}

export function geometryLockChange(locked, canLock) {
  if (!locked && !canLock) return null;
  return {
    locked: !locked,
    mode: locked ? 'adjust' : 'draw',
    placement: null,
  };
}
