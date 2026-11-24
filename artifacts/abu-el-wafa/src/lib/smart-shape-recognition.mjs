const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const SMART_SHAPE_SENSITIVITY_PROFILES = Object.freeze({
  conservative: Object.freeze({ minConfidence: 0.96, closureRatio: 0.06, circleClosureRatio: 0.14, circleCoverage: Math.PI * 1.85 }),
  balanced: Object.freeze({ minConfidence: 0.92, closureRatio: 0.16, circleClosureRatio: 0.22, circleCoverage: Math.PI * 1.7 }),
  sensitive: Object.freeze({ minConfidence: 0.88, closureRatio: 0.2, circleClosureRatio: 0.25, circleCoverage: Math.PI * 1.62 }),
});

function toPoints(flat) {
  if (!Array.isArray(flat) || flat.length < 4 || flat.length % 2 !== 0) return [];
  const points = [];
  for (let i = 0; i < flat.length; i += 2) {
    const x = Number(flat[i]), y = Number(flat[i + 1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
    const next = { x, y };
    if (!points.length || distance(points[points.length - 1], next) > 0.01) points.push(next);
  }
  return points;
}

function bounds(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

function pathLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1], points[i]);
  return total;
}

function pointSegmentDistance(point, start, end) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / length2, 0, 1) : 0;
  return Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy);
}

function rdp(points, epsilon) {
  if (points.length <= 2) return points;
  let maxDistance = 0, split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = pointSegmentDistance(points[i], points[0], points[points.length - 1]);
    if (d > maxDistance) { maxDistance = d; split = i; }
  }
  if (maxDistance <= epsilon) return [points[0], points[points.length - 1]];
  return [...rdp(points.slice(0, split + 1), epsilon).slice(0, -1), ...rdp(points.slice(split), epsilon)];
}

function simplifyClosed(points, epsilon) {
  if (points.length < 5) return [];
  let farthest = 1, farthestDistance = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distance(points[0], points[i]);
    if (d > farthestDistance) { farthestDistance = d; farthest = i; }
  }
  const firstArc = rdp(points.slice(0, farthest + 1), epsilon);
  const secondArc = rdp([...points.slice(farthest), points[0]], epsilon);
  const vertices = [...firstArc.slice(0, -1), ...secondArc.slice(0, -1)];
  while (vertices.length > 3 && distance(vertices[0], vertices[vertices.length - 1]) < epsilon * 1.5) vertices.pop();
  return vertices;
}

function percentile(values, fraction) {
  if (!values.length) return Infinity;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
}

function closedPath(points, diagonal, profile) {
  const closure = distance(points[0], points[points.length - 1]);
  return closure <= Math.max(4, diagonal * profile.closureRatio);
}

function nearlyClosedCircle(points, diagonal, profile) {
  const closure = distance(points[0], points[points.length - 1]);
  if (closure > Math.max(6, diagonal * profile.circleClosureRatio)) return false;
  const box = bounds(points);
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  const angles = points
    .map((point) => Math.atan2(point.y - cy, point.x - cx))
    .sort((a, b) => a - b);
  let largestGap = 0;
  for (let i = 0; i < angles.length; i++) {
    const next = angles[(i + 1) % angles.length] + (i === angles.length - 1 ? Math.PI * 2 : 0);
    largestGap = Math.max(largestGap, next - angles[i]);
  }
  return Math.PI * 2 - largestGap >= profile.circleCoverage;
}

function ellipseCandidate(points, box, diagonal) {
  const rx = box.width / 2, ry = box.height / 2;
  if (Math.min(rx, ry) < 6 || Math.max(rx, ry) / Math.min(rx, ry) > 5) return null;
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  const errors = points.map((point) => Math.abs(Math.hypot((point.x - cx) / rx, (point.y - cy) / ry) - 1));
  const avg = errors.reduce((sum, value) => sum + value, 0) / errors.length;
  const p90 = percentile(errors, 0.9);
  if (avg > 0.09 || p90 > 0.18) return null;
  if (Math.max(rx, ry) / Math.min(rx, ry) < 1.18) {
    const radius = (rx + ry) / 2;
    return {
      type: 'circle', x1: cx - radius, y1: cy - radius, x2: cx + radius, y2: cy + radius,
      confidence: Math.min(0.99, 0.97 - avg * 0.5 - p90 * 0.2),
    };
  }
  return { type: 'ellipse', x1: box.minX, y1: box.minY, x2: box.maxX, y2: box.maxY, confidence: Math.min(0.99, 0.97 - avg * 0.5 - p90 * 0.2) };
}

function polygonResidual(points, vertices) {
  const errors = points.map((point) => {
    let min = Infinity;
    for (let i = 0; i < vertices.length; i++) {
      min = Math.min(min, pointSegmentDistance(point, vertices[i], vertices[(i + 1) % vertices.length]));
    }
    return min;
  });
  return percentile(errors, 0.9);
}

function rectangleCandidate(points, box, diagonal) {
  if (box.width < 8 || box.height < 8) return null;
  const corners = [
    { x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY },
  ];
  const residual = polygonResidual(points, corners) / diagonal;
  if (residual > 0.035) return null;
  return {
    type: 'rect', x1: box.minX, y1: box.minY, x2: box.maxX, y2: box.maxY,
    confidence: Math.min(0.99, 0.98 - residual * 1.2),
  };
}

function triangleCandidate(points, vertices, diagonal) {
  if (vertices.length !== 3) return null;
  const sideLengths = vertices.map((point, i) => distance(point, vertices[(i + 1) % 3]));
  if (sideLengths.some((length) => length < diagonal * 0.16)) return null;
  const residual = polygonResidual(points, vertices) / diagonal;
  if (residual > 0.045) return null;
  return {
    type: 'triangle', points: vertices.flatMap(({ x, y }) => [x, y]),
    confidence: Math.min(0.99, 0.97 - residual),
  };
}

function segmentsCross(a, b, c, d) {
  const orient = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const abC = orient(a, b, c), abD = orient(a, b, d);
  const cdA = orient(c, d, a), cdB = orient(c, d, b);
  return abC * abD < 0 && cdA * cdB < 0;
}

function starCandidate(vertices, diagonal) {
  const center = vertices.reduce((sum, point) => ({ x: sum.x + point.x / vertices.length, y: sum.y + point.y / vertices.length }), { x: 0, y: 0 });
  if (vertices.length === 5) {
    const radii = vertices.map((point) => distance(point, center));
    let crossings = 0;
    for (let i = 0; i < vertices.length; i++) {
      for (let j = i + 1; j < vertices.length; j++) {
        if (j === i + 1 || (i === 0 && j === vertices.length - 1)) continue;
        if (segmentsCross(vertices[i], vertices[(i + 1) % 5], vertices[j], vertices[(j + 1) % 5])) crossings++;
      }
    }
    if (crossings !== 5 || Math.max(...radii) / Math.max(1, Math.min(...radii)) > 1.45) return null;
    return {
      type: 'star',
      points: [...vertices.flatMap(({ x, y }) => [x, y]), vertices[0].x, vertices[0].y],
      confidence: 0.95,
    };
  }
  if (vertices.length !== 10) return null;
  const ordered = vertices
    .map((point) => ({ point, angle: Math.atan2(point.y - center.y, point.x - center.x), radius: distance(point, center) }))
    .sort((a, b) => a.angle - b.angle);
  const radii = ordered.map((entry) => entry.radius);
  const gaps = ordered.map((entry, index) => {
    const next = ordered[(index + 1) % ordered.length];
    return (next.angle - entry.angle + Math.PI * 2) % (Math.PI * 2);
  });
  if (gaps.some((gap) => gap < 0.30 || gap > 0.96)) return null;
  let bestRatio = 0;
  for (const parity of [0, 1]) {
    const outer = radii.filter((_, index) => index % 2 === parity);
    const inner = radii.filter((_, index) => index % 2 !== parity);
    const minimumOuter = Math.min(...outer);
    const maximumInner = Math.max(...inner);
    bestRatio = Math.max(bestRatio, minimumOuter / Math.max(1, maximumInner));
  }
  if (bestRatio < 1.22 || Math.min(...radii) < diagonal * 0.09) return null;
  return {
    type: 'star',
    points: [...vertices.flatMap(({ x, y }) => [x, y]), vertices[0].x, vertices[0].y],
    confidence: Math.min(0.97, 0.93 + Math.min(0.04, (bestRatio - 1.22) * 0.1)),
  };
}

function lineCandidate(points, diagonal) {
  const start = points[0], end = points[points.length - 1];
  const length = distance(start, end);
  if (length < 24) return null;
  const errors = points.map((point) => pointSegmentDistance(point, start, end));
  const pathRatio = pathLength(points) / length;
  const p90 = percentile(errors, 0.9) / length;
  const maximum = Math.max(...errors) / length;
  if (pathRatio > 1.65 || p90 > 0.045 || maximum > 0.12) return null;
  return {
    type: 'line', x1: start.x, y1: start.y, x2: end.x, y2: end.y,
    confidence: Math.min(0.99, 0.985 - p90 * 1.5 - Math.max(0, pathRatio - 1) * 0.035),
  };
}

function singleWingArrowCandidate(points, diagonal) {
  const vertices = rdp(points, Math.max(1.5, diagonal * 0.025));
  if (vertices.length !== 3) return null;
  const [tail, tip, wing] = vertices;
  const shaftLength = distance(tail, tip);
  const wingLength = distance(tip, wing);
  const total = pathLength(points);
  if (shaftLength < total * 0.70 || shaftLength < 24) return null;
  if (wingLength < diagonal * 0.07 || wingLength > Math.min(diagonal * 0.32, shaftLength * 0.35)) return null;

  let tipIndex = 0;
  for (let i = 1; i < points.length; i++) {
    if (distance(points[i], tip) < distance(points[tipIndex], tip)) tipIndex = i;
  }
  if (tipIndex < 4 || tipIndex > points.length - 4) return null;
  const shaftErrors = points.slice(0, tipIndex + 1)
    .map((point) => pointSegmentDistance(point, tail, tip));
  const branchErrors = points.slice(tipIndex)
    .map((point) => pointSegmentDistance(point, tip, wing));
  if (!shaftErrors.length || percentile(shaftErrors, 0.9) / shaftLength > 0.045) return null;
  if (percentile(branchErrors, 0.9) / wingLength > 0.08) return null;

  const backward = { x: tail.x - tip.x, y: tail.y - tip.y };
  const branch = { x: wing.x - tip.x, y: wing.y - tip.y };
  const angle = Math.acos(clamp(
    (backward.x * branch.x + backward.y * branch.y) / (shaftLength * wingLength),
    -1,
    1,
  ));
  if (angle < 0.4 || angle > 1.25) return null;

  return {
    type: 'arrow',
    x1: tail.x,
    y1: tail.y,
    x2: tip.x,
    y2: tip.y,
    confidence: Math.min(0.98, 0.96 - Math.abs(angle - 0.72) * 0.018),
  };
}

function arrowCandidate(points, diagonal) {
  if (points.length < 8 || distance(points[0], points[points.length - 1]) <= Math.max(5, diagonal * 0.16)) return null;
  const samples = points.length > 180
    ? Array.from({ length: 180 }, (_, i) => points[Math.round(i * (points.length - 1) / 179)])
    : points;
  const start = samples[0];
  const total = pathLength(samples);
  if (total < 38) return null;
  const tolerance = Math.max(5, diagonal * 0.09);
  for (let i = 3; i < samples.length - 3; i++) {
    const tip = samples[i];
    const shaftLength = distance(start, tip);
    if (shaftLength < total * 0.5) continue;
    for (let j = i + 2; j < Math.min(samples.length - 1, i + 18); j++) {
      if (distance(tip, samples[j]) > tolerance) continue;
      const branchA = samples[i + 1], branchB = samples[j + 1];
      const aLen = distance(tip, branchA), bLen = distance(tip, branchB);
      if (aLen < diagonal * 0.07 || bLen < diagonal * 0.07 || aLen > diagonal * 0.32 || bLen > diagonal * 0.32) continue;
      const shaft = { x: tip.x - start.x, y: tip.y - start.y };
      const a = { x: branchA.x - tip.x, y: branchA.y - tip.y };
      const b = { x: branchB.x - tip.x, y: branchB.y - tip.y };
      const crossA = shaft.x * a.y - shaft.y * a.x;
      const crossB = shaft.x * b.y - shaft.y * b.x;
      if (crossA * crossB >= 0) continue;
      // Arrowhead branches point back toward the shaft base, opposite the shaft vector.
      const angle = (v) => Math.acos(clamp((-shaft.x * v.x - shaft.y * v.y) / (shaftLength * Math.hypot(v.x, v.y)), -1, 1));
      const angleA = angle(a), angleB = angle(b);
      if ([angleA, angleB].some((value) => value < 0.25 || value > 1.45)) continue;
      const shaftPoints = samples.slice(0, i + 1);
      const shaftErrors = shaftPoints.map((point) => pointSegmentDistance(point, start, tip));
      if (percentile(shaftErrors, 0.9) / shaftLength > 0.045) continue;
      return {
        type: 'arrow', x1: start.x, y1: start.y, x2: tip.x, y2: tip.y,
        confidence: Math.min(0.99, 0.965 - Math.max(angleA, angleB) * 0.01),
      };
    }
  }
  return null;
}

function axesCandidate(points, diagonal) {
  const vertices = rdp(points, Math.max(1.5, diagonal * 0.035));
  if (vertices.length !== 3) return null;
  const [start, corner, end] = vertices;
  const first = { x: start.x - corner.x, y: start.y - corner.y };
  const second = { x: end.x - corner.x, y: end.y - corner.y };
  const firstLength = Math.hypot(first.x, first.y);
  const secondLength = Math.hypot(second.x, second.y);
  if (Math.min(firstLength, secondLength) < Math.max(16, diagonal * 0.2)) return null;
  const perpendicularity = Math.abs(first.x * second.x + first.y * second.y) / (firstLength * secondLength);
  if (perpendicularity > 0.24) return null;
  const residual = points.reduce((sum, point) => {
    return sum + Math.min(
      pointSegmentDistance(point, start, corner),
      pointSegmentDistance(point, corner, end),
    );
  }, 0) / points.length / diagonal;
  if (residual > 0.02) return null;
  return {
    type: 'axes', points: vertices.flatMap(({ x, y }) => [x, y]),
    confidence: Math.min(0.97, 0.97 - residual * 2 - perpendicularity * 0.04),
  };
}

function polylineCandidate(points, diagonal) {
  if (points.length < 6) return null;
  const vertices = rdp(points, Math.max(1.5, diagonal * 0.035));
  if (vertices.length < 3 || vertices.length > 5) return null;
  const sides = vertices.slice(1).map((point, i) => distance(vertices[i], point));
  if (sides.some((length) => length < Math.max(12, diagonal * 0.12))) return null;
  const residual = points.reduce((sum, point) => {
    let min = Infinity;
    for (let i = 0; i < vertices.length - 1; i++) min = Math.min(min, pointSegmentDistance(point, vertices[i], vertices[i + 1]));
    return sum + min;
  }, 0) / points.length / diagonal;
  const turns = [];
  for (let i = 1; i < vertices.length - 1; i++) {
    const a = { x: vertices[i - 1].x - vertices[i].x, y: vertices[i - 1].y - vertices[i].y };
    const b = { x: vertices[i + 1].x - vertices[i].x, y: vertices[i + 1].y - vertices[i].y };
    turns.push(Math.acos(clamp((a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)), -1, 1)));
  }
  if (residual > 0.018 || turns.some((turn) => turn < 0.35 || turn > 2.75)) return null;
  return {
    type: 'polyline', points: vertices.flatMap(({ x, y }) => [x, y]),
    confidence: Math.min(0.96, 0.96 - residual * 2),
  };
}

/**
 * Return a high-confidence shape suggestion for a single continuous stylus/mouse stroke.
 * The caller controls the hold delay; this function itself never mutates the source points.
 */
export function recognizeSmartShape(flatPoints, { minConfidence, sensitivity = 'balanced' } = {}) {
  const profile = SMART_SHAPE_SENSITIVITY_PROFILES[sensitivity] ?? SMART_SHAPE_SENSITIVITY_PROFILES.balanced;
  const confidenceThreshold = Number.isFinite(minConfidence) ? minConfidence : profile.minConfidence;
  const allPoints = toPoints(flatPoints);
  const points = allPoints.length > 320
    ? Array.from({ length: 320 }, (_, i) => allPoints[Math.round(i * (allPoints.length - 1) / 319)])
    : allPoints;
  if (points.length < 8) return null;
  const box = bounds(points);
  const diagonal = Math.hypot(box.width, box.height);
  if (!Number.isFinite(diagonal) || diagonal < 24) return null;

  const arrow = arrowCandidate(points, diagonal);
  if (arrow && arrow.confidence >= confidenceThreshold) return arrow;
  const singleWingArrow = singleWingArrowCandidate(points, diagonal);
  if (singleWingArrow && singleWingArrow.confidence >= confidenceThreshold) return singleWingArrow;

  const straight = lineCandidate(points, diagonal);
  if (straight && straight.confidence >= confidenceThreshold) return straight;

  const isClosed = closedPath(points, diagonal, profile);
  const circleAlmostClosed = !isClosed && nearlyClosedCircle(points, diagonal, profile);
  if (!isClosed && !circleAlmostClosed) {
    const axes = axesCandidate(points, diagonal);
    if (axes && axes.confidence >= confidenceThreshold) return axes;
    const endpointGap = distance(points[0], points[points.length - 1]);
    const tooCloseToClassifyAsAnOpenPolyline = endpointGap <= Math.max(6, diagonal * (profile.closureRatio + 0.08));
    if (tooCloseToClassifyAsAnOpenPolyline) return null;
    const polyline = polylineCandidate(points, diagonal);
    return polyline && polyline.confidence >= confidenceThreshold ? polyline : null;
  }

  const ellipse = ellipseCandidate(points, box, diagonal);
  if (ellipse && ellipse.confidence >= confidenceThreshold) return ellipse;
  if (!isClosed) return null;

  const closed = [...points];
  if (distance(closed[0], closed[closed.length - 1]) > 0.01) closed.push(closed[0]);
  const vertices = simplifyClosed(closed, Math.max(1.6, diagonal * 0.045));
  const star = starCandidate(vertices, diagonal);
  if (star && star.confidence >= confidenceThreshold) return star;
  const triangle = triangleCandidate(points, vertices, diagonal);
  if (triangle && triangle.confidence >= confidenceThreshold) return triangle;
  const rectangle = rectangleCandidate(points, box, diagonal);
  return rectangle && rectangle.confidence >= confidenceThreshold ? rectangle : null;
}
