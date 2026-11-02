const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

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

function closedPath(points, diagonal) {
  const closure = distance(points[0], points[points.length - 1]);
  return closure <= Math.max(5, diagonal * 0.16);
}

function ellipseCandidate(points, box, diagonal) {
  const rx = box.width / 2, ry = box.height / 2;
  if (Math.min(rx, ry) < 6 || Math.max(rx, ry) / Math.min(rx, ry) > 5) return null;
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  const errors = points.map((point) => Math.abs(Math.hypot((point.x - cx) / rx, (point.y - cy) / ry) - 1));
  const avg = errors.reduce((sum, value) => sum + value, 0) / errors.length;
  const p90 = percentile(errors, 0.9);
  if (avg > 0.09 || p90 > 0.18) return null;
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
export function recognizeSmartShape(flatPoints, { minConfidence = 0.92 } = {}) {
  const allPoints = toPoints(flatPoints);
  const points = allPoints.length > 320
    ? Array.from({ length: 320 }, (_, i) => allPoints[Math.round(i * (allPoints.length - 1) / 319)])
    : allPoints;
  if (points.length < 8) return null;
  const box = bounds(points);
  const diagonal = Math.hypot(box.width, box.height);
  if (!Number.isFinite(diagonal) || diagonal < 24) return null;

  const arrow = arrowCandidate(points, diagonal);
  if (arrow && arrow.confidence >= minConfidence) return arrow;

  const straight = lineCandidate(points, diagonal);
  if (straight && straight.confidence >= minConfidence) return straight;

  if (!closedPath(points, diagonal)) {
    const polyline = polylineCandidate(points, diagonal);
    return polyline && polyline.confidence >= minConfidence ? polyline : null;
  }

  const ellipse = ellipseCandidate(points, box, diagonal);
  if (ellipse && ellipse.confidence >= minConfidence) return ellipse;

  const closed = [...points];
  if (distance(closed[0], closed[closed.length - 1]) > 0.01) closed.push(closed[0]);
  const vertices = simplifyClosed(closed, Math.max(1.6, diagonal * 0.045));
  const triangle = triangleCandidate(points, vertices, diagonal);
  if (triangle && triangle.confidence >= minConfidence) return triangle;
  const rectangle = rectangleCandidate(points, box, diagonal);
  return rectangle && rectangle.confidence >= minConfidence ? rectangle : null;
}
