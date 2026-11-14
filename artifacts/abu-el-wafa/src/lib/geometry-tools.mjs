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

export function constrainCircleEndpoint(origin, point) {
  const size = Math.max(Math.abs(point.x - origin.x), Math.abs(point.y - origin.y));
  return {
    x: origin.x + Math.sign(point.x - origin.x || 1) * size,
    y: origin.y + Math.sign(point.y - origin.y || 1) * size,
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

export function createMeasuredAngleObjects({ vertex, firstEnd, secondEnd, color, width, idFactory = () => crypto.randomUUID(), labelSize = 14 }) {
  const firstAngle = Math.atan2(firstEnd.y - vertex.y, firstEnd.x - vertex.x);
  const secondAngle = Math.atan2(secondEnd.y - vertex.y, secondEnd.x - vertex.x);
  const sweep = Math.atan2(Math.sin(secondAngle - firstAngle), Math.cos(secondAngle - firstAngle));
  const degrees = Math.round(Math.abs(sweep) * 180 / Math.PI);
  const firstLength = Math.hypot(firstEnd.x - vertex.x, firstEnd.y - vertex.y);
  const secondLength = Math.hypot(secondEnd.x - vertex.x, secondEnd.y - vertex.y);
  const radius = Math.max(3, Math.min(36, firstLength * 0.25, secondLength * 0.25));
  const segments = Math.max(6, Math.ceil(Math.abs(sweep) * 10));
  const arcPoints = Array.from({ length: segments + 1 }, (_, index) => {
    const angle = firstAngle + sweep * index / segments;
    const point = pointOnCircle(vertex, radius, angle);
    return [point.x, point.y];
  }).flat();
  const labelRadius = radius + labelSize * 0.8;
  const labelAngle = firstAngle + sweep / 2;
  const labelX = vertex.x + Math.cos(labelAngle) * labelRadius;
  const labelY = vertex.y + Math.sin(labelAngle) * labelRadius;
  const label = `${degrees}°`;
  const textWidth = Math.max(labelSize, label.length * labelSize * 0.62);

  return [
    { id: idFactory(), type: 'line', color, width, x1: vertex.x, y1: vertex.y, x2: firstEnd.x, y2: firstEnd.y },
    { id: idFactory(), type: 'line', color, width, x1: vertex.x, y1: vertex.y, x2: secondEnd.x, y2: secondEnd.y },
    { id: idFactory(), type: 'polyline', color, width, points: arcPoints },
    { id: idFactory(), type: 'text', color, size: labelSize, x: labelX - textWidth / 2, y: labelY - labelSize / 2, text: label, width: textWidth },
  ];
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

export function canStartGeometryPointer(pointerType, button, activePointerId, allowTouch = false, isPrimary = true) {
  if (button !== 0 || activePointerId != null || !isPrimary) return false;
  return pointerType !== 'touch' || allowTouch;
}

export function isGeometryDrawEnabled(state) {
  return state?.locked === true && state?.mode === 'draw';
}

export function canLockGeometryTool(state) {
  if (state?.tool === 'ruler') return true;
  if (state?.tool === 'protractor') return state.protractor.vertexReady === true;
  if (state?.tool === 'compass') return state.compass.centerReady === true && state.compass.radiusReady === true;
  return false;
}

export function geometryLockChange(locked, canLock) {
  if (!locked && !canLock) return null;
  return {
    locked: !locked,
    mode: locked ? 'adjust' : 'draw',
    placement: null,
  };
}
