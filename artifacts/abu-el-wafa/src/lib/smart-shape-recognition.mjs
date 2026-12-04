import { matchOpenTemplate, matchShapeTemplate } from './shape-templates.mjs';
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

function cloudCandidate(points, box, diagonal) {
  const aspect = box.width / Math.max(1, box.height);
  if (aspect < 0.22 || aspect > 4.6) return null;
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  const rx = box.width / 2, ry = box.height / 2;
  const binCount = 72;
  const radial = Array(binCount).fill(null);
  for (const point of points) {
    const nx = (point.x - cx) / Math.max(1, rx);
    const ny = (point.y - cy) / Math.max(1, ry);
    const angle = (Math.atan2(ny, nx) + Math.PI * 2) % (Math.PI * 2);
    const bin = Math.floor(angle / (Math.PI * 2) * binCount) % binCount;
    radial[bin] = Math.max(radial[bin] ?? 0, Math.hypot(nx, ny));
  }
  const occupied = radial.map((value, index) => value === null ? -1 : index).filter((index) => index >= 0);
  if (occupied.length < binCount * 0.6) return null;
  for (let i = 0; i < binCount; i++) {
    if (radial[i] !== null) continue;
    let nearest = occupied[0];
    for (const candidate of occupied) {
      if (Math.min((candidate - i + binCount) % binCount, (i - candidate + binCount) % binCount)
        < Math.min((nearest - i + binCount) % binCount, (i - nearest + binCount) % binCount)) nearest = candidate;
    }
    radial[i] = radial[nearest];
  }
  const smoothed = radial.map((_, index) => {
    const weights = [1, 2, 3, 2, 1];
    return weights.reduce((sum, weight, offset) =>
      sum + (radial[(index + offset - 2 + binCount) % binCount] ?? 0) * weight, 0) / 9;
  });
  const mean = smoothed.reduce((sum, value) => sum + value, 0) / binCount;
  const minRadius = Math.min(...smoothed), maxRadius = Math.max(...smoothed);
  if (maxRadius / Math.max(0.01, minRadius) < 1.09 || maxRadius / Math.max(0.01, minRadius) > 2.6) return null;
  const peaks = [];
  for (let i = 0; i < binCount; i++) {
    const value = smoothed[i];
    if (value <= smoothed[(i + binCount - 1) % binCount]
      || value < smoothed[(i + 1) % binCount]) continue;
    const nearby = Array.from({ length: 9 }, (_, offset) => smoothed[(i + offset - 4 + binCount) % binCount]);
    if (value - Math.min(...nearby) < mean * 0.04) continue;
    if (peaks.some((peak) => Math.min((peak.index - i + binCount) % binCount, (i - peak.index + binCount) % binCount) < 5)) continue;
    peaks.push({ index: i, value });
  }
  if (peaks.length < 4 || peaks.length > 14) return null;
  const vertices = simplifyClosed(points, Math.max(1.2, diagonal * 0.009));
  if (vertices.length < 10 || vertices.length > 48) return null;
  const bumps = Math.max(5, Math.min(12, peaks.length));
  const phase = (peaks[0].index + 0.5) / binCount * Math.PI * 2;
  return {
    type: 'polyline',
    points: scallopedCloudOutline(box, bumps, phase),
    closed: true,
    cloud: true,
    confidence: Math.min(0.97, 0.94 + Math.min(0.03, peaks.length * 0.002)),
  };
}

// A clean cloud: `bumps` even, rounded scallops on an ellipse fitted to the drawn box.
function scallopedCloudOutline(box, bumps, phase) {
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  const rx = box.width / 2, ry = box.height / 2;
  const lift = 0.2; // bump height as a fraction of the base radius, kept inside the drawn box
  const baseX = rx / (1 + lift * 0.9), baseY = ry / (1 + lift * 0.9);
  const samples = 14;
  const out = [];
  for (let k = 0; k < bumps; k++) {
    const a0 = phase + (Math.PI * 2 * k) / bumps, a1 = phase + (Math.PI * 2 * (k + 1)) / bumps;
    const p0 = { x: cx + baseX * Math.cos(a0), y: cy + baseY * Math.sin(a0) };
    const p1 = { x: cx + baseX * Math.cos(a1), y: cy + baseY * Math.sin(a1) };
    const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const chord = distance(p0, p1);
    let nx = (mid.x - cx) / Math.max(1, baseX), ny = (mid.y - cy) / Math.max(1, baseY);
    const norm = Math.hypot(nx, ny) || 1;
    nx /= norm; ny /= norm;
    const height = chord * 0.34;
    for (let i = 0; i < samples; i++) {
      const t = i / samples;
      const bulge = height * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
      out.push(p0.x + (p1.x - p0.x) * t + nx * bulge, p0.y + (p1.y - p0.y) * t + ny * bulge);
    }
  }
  return out;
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

function closedPolygonCandidate(points, diagonal) {
  const vertices = simplifyClosed(points, Math.max(1.6, diagonal * 0.035));
  for (let pass = 0; pass < 4 && vertices.length > 4; pass++) {
    let mostCollinear = -1;
    let widestTurn = 3.05;
    for (let index = 0; index < vertices.length; index++) {
      const point = vertices[index];
      const previous = vertices[(index + vertices.length - 1) % vertices.length];
      const next = vertices[(index + 1) % vertices.length];
      const a = { x: previous.x - point.x, y: previous.y - point.y };
      const b = { x: next.x - point.x, y: next.y - point.y };
      const turn = Math.acos(clamp((a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)), -1, 1));
      if (turn > widestTurn) { widestTurn = turn; mostCollinear = index; }
    }
    if (mostCollinear < 0) break;
    vertices.splice(mostCollinear, 1);
  }
  if (vertices.length < 4 || vertices.length > 12) return null;
  const sideLengths = vertices.map((point, index) => distance(point, vertices[(index + 1) % vertices.length]));
  if (sideLengths.some((length) => length < Math.max(8, diagonal * 0.055))) return null;
  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      if (j === i || j === i + 1 || (i === 0 && j === vertices.length - 1)) continue;
      if (segmentsCross(vertices[i], vertices[(i + 1) % vertices.length], vertices[j], vertices[(j + 1) % vertices.length])) return null;
    }
  }
  const residual = polygonResidual(points, vertices) / diagonal;
  if (residual > 0.035) return null;
  const turns = vertices.map((point, index) => {
    const previous = vertices[(index + vertices.length - 1) % vertices.length];
    const next = vertices[(index + 1) % vertices.length];
    const a = { x: previous.x - point.x, y: previous.y - point.y };
    const b = { x: next.x - point.x, y: next.y - point.y };
    return Math.acos(clamp((a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)), -1, 1));
  });
  if (turns.some((turn) => turn < 0.2 || turn > 3.12)) return null;
  return {
    type: 'polyline',
    points: vertices.flatMap(({ x, y }) => [x, y]),
    closed: true,
    confidence: Math.min(0.97, 0.95 - residual),
  };
}

// A true star: even points on a circle fitted to the drawn vertices (same winding and start point as the stroke).
function regularStarPoints(vertices, center) {
  const count = vertices.length;
  const radii = vertices.map((point) => distance(point, center));
  const angles = vertices.map((point) => Math.atan2(point.y - center.y, point.x - center.x));
  const wrap = (value) => Math.atan2(Math.sin(value), Math.cos(value));
  const pentagram = count === 5;
  const step = (pentagram ? 4 * Math.PI / 5 : Math.PI / 5)
    * (wrap(angles[1] - angles[0]) >= 0 ? 1 : -1);
  let sin = 0, cos = 0;
  angles.forEach((angle, index) => { sin += Math.sin(angle - index * step); cos += Math.cos(angle - index * step); });
  const base = Math.atan2(sin, cos);
  let outerR, innerR;
  if (pentagram) {
    outerR = radii.reduce((sum, value) => sum + value, 0) / count;
    innerR = outerR;
  } else {
    const even = radii.filter((_, index) => index % 2 === 0), odd = radii.filter((_, index) => index % 2 === 1);
    const meanEven = even.reduce((sum, value) => sum + value, 0) / even.length;
    const meanOdd = odd.reduce((sum, value) => sum + value, 0) / odd.length;
    outerR = Math.max(meanEven, meanOdd);
    innerR = Math.min(0.6 * outerR, Math.max(0.38 * outerR, Math.min(meanEven, meanOdd)));
  }
  const evenIsOuter = pentagram || radii.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0) >= radii.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0);
  const points = [];
  for (let index = 0; index < count; index++) {
    const angle = base + index * step;
    const outer = pentagram || (index % 2 === 0) === evenIsOuter;
    const radius = outer ? outerR : innerR;
    points.push(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius);
  }
  points.push(points[0], points[1]);
  return points;
}

// A heart: two top lobes with a dip between them, widest in the upper half, one pointed bottom. The result is a
// clean parametric heart fitted to the drawn box (smooth, no per-vertex handles, like the cloud).
function heartCandidate(points, box) {
  const w = box.width, h = box.height;
  const aspect = w / Math.max(1, h);
  if (aspect < 0.65 || aspect > 1.5) return null;
  const pts = points.map((p) => ({ u: (p.x - box.minX) / Math.max(1, w), v: (p.y - box.minY) / Math.max(1, h) }));
  const topAt = (lo, hi) => {
    const col = pts.filter((p) => p.u >= lo && p.u <= hi);
    return col.length ? Math.min(...col.map((p) => p.v)) : null;
  };
  const centre = topAt(0.45, 0.55), left = topAt(0.12, 0.36), right = topAt(0.64, 0.88);
  if (centre === null || left === null || right === null) return null;
  const dip = centre - Math.min(left, right);
  if (dip < 0.07 || Math.abs(left - right) > 0.16 || left > 0.22 || right > 0.22) return null;
  const bottom = pts.filter((p) => p.v > 0.9);
  if (!bottom.length) return null;
  const bottomWidth = Math.max(...bottom.map((p) => p.u)) - Math.min(...bottom.map((p) => p.u));
  if (bottomWidth > 0.32) return null;
  const tip = pts.reduce((best, p) => (p.v > best.v ? p : best), pts[0]);
  if (tip.u < 0.34 || tip.u > 0.66) return null;
  const widthAt = (lo, hi) => {
    const row = pts.filter((p) => p.v >= lo && p.v <= hi);
    return row.length ? Math.max(...row.map((p) => p.u)) - Math.min(...row.map((p) => p.u)) : 0;
  };
  if (widthAt(0.2, 0.5) < 0.82) return null;
  const heartPoints = [];
  const count = 64;
  for (let i = 0; i < count; i++) {
    const t = (Math.PI * 2 * i) / count;
    const hx = 16 * Math.sin(t) ** 3;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    heartPoints.push(box.minX + ((hx + 16) / 32) * w, box.minY + ((12 - hy) / 29) * h);
  }
  heartPoints.push(heartPoints[0], heartPoints[1]);
  return { type: 'polyline', points: heartPoints, closed: true, cloud: true, heart: true, confidence: 0.96 };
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
      points: regularStarPoints(vertices, center),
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
    points: regularStarPoints(ordered.length === 10 ? vertices : vertices, center),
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
    chevronHead: true,
    confidence: Math.min(0.98, 0.96 - Math.abs(angle - 0.72) * 0.018),
  };
}

/** Least-squares circle through the points (Kasa fit). Returns null when they are collinear. */
function fitCircle(points) {
  const n = points.length;
  const mx = points.reduce((sum, p) => sum + p.x, 0) / n, my = points.reduce((sum, p) => sum + p.y, 0) / n;
  let suu = 0, suv = 0, svv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const p of points) {
    const u = p.x - mx, v = p.y - my;
    suu += u * u; suv += u * v; svv += v * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-9) return null;
  const rhsU = (suuu + suvv) / 2, rhsV = (svvv + svuu) / 2;
  const uc = (rhsU * svv - rhsV * suv) / det, vc = (suu * rhsV - suv * rhsU) / det;
  const cx = mx + uc, cy = my + vc;
  const radius = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  const rms = Math.sqrt(points.reduce((sum, p) => sum + (Math.hypot(p.x - cx, p.y - cy) - radius) ** 2, 0) / n);
  const worst = Math.max(...points.map((p) => Math.abs(Math.hypot(p.x - cx, p.y - cy) - radius)));
  return { cx, cy, radius, rms, worst };
}

/** True when the stroke bends enough that it is a real curve, not a straight line with pen noise. */
function bendsEnough(samples) {
  const first = samples[0], last = samples[samples.length - 1];
  const chord = distance(first, last);
  if (!chord) return false;
  const bulge = Math.max(...samples.map((point) => pointSegmentDistance(point, first, last)));
  return bulge >= chord * 0.07;
}

/** Signed swept angle of the stroke around a fitted centre, and its start/end angles. */
function sweepAround(points, circle) {
  const angles = points.map((p) => Math.atan2(p.y - circle.cy, p.x - circle.cx));
  let sweep = 0;
  for (let i = 1; i < angles.length; i++) {
    let delta = angles[i] - angles[i - 1];
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    sweep += delta;
  }
  return { sweep, start: angles[0] };
}

function arcPoints(circle, start, sweep) {
  const steps = Math.max(8, Math.ceil(Math.abs(sweep) / 0.1));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = start + (sweep * i) / steps;
    return [circle.cx + circle.radius * Math.cos(a), circle.cy + circle.radius * Math.sin(a)];
  }).flat();
}

/** A clean open circular arc: fitted circle, swept angle kept. */
function arcCandidate(points, diagonal) {
  if (pathLength(points) < 40) return null;
  const circle = fitCircle(points);
  if (!circle || circle.rms / circle.radius > 0.035 || circle.radius > diagonal * 3) return null;
  const { sweep, start } = sweepAround(points, circle);
  const degrees = Math.abs(sweep) * 180 / Math.PI;
  if (degrees < 45 || degrees > 270) return null;
  return {
    type: 'polyline', points: arcPoints(circle, start, sweep), smooth: true, shapeKind: 'arc',
    confidence: Math.min(0.97, 0.99 - circle.rms / circle.radius),
  };
}

/** A single-bend curved shaft followed by a two-wing chevron head, drawn as a clean arc with a head. */
function curvedArrowCandidateForward(points, diagonal) {
  const candidates = [];
  const samples = points.length > 180
    ? Array.from({ length: 180 }, (_, i) => points[Math.round(i * (points.length - 1) / 179)])
    : points;
  const total = pathLength(samples);
  if (samples.length < 10 || total < 60) return null;
  const tolerance = Math.max(5, diagonal * 0.09);
  for (let i = 5; i < samples.length - 3; i++) {
    const tip = samples[i];
    const shaftSamples = samples.slice(0, i + 1);
    if (pathLength(shaftSamples) < total * 0.4 || distance(samples[0], tip) < diagonal * 0.35) continue;
    for (let j = i + 2; j < samples.length - 1; j++) {
      if (distance(tip, samples[j]) > tolerance) continue;
      const farthest = (from, to) => samples.slice(from, to).reduce((best, point) => (distance(tip, point) > distance(tip, best) ? point : best), samples[from]);
      const wingA = farthest(i + 1, j), wingB = farthest(j + 1, Math.min(samples.length, j + 40));
      const aLen = distance(tip, wingA), bLen = distance(tip, wingB);
      if (aLen < diagonal * 0.07 || bLen < diagonal * 0.07 || aLen > diagonal * 0.32 || bLen > diagonal * 0.32) continue;
      const circle = fitCircle(shaftSamples);
      if (!circle || circle.rms / circle.radius > 0.07 || circle.worst / circle.radius > 0.14 || !bendsEnough(shaftSamples)) continue;
      const { sweep, start } = sweepAround(shaftSamples, circle);
      const degrees = Math.abs(sweep) * 180 / Math.PI;
      if (degrees < 25 || degrees > 260) continue;
      // Head wings are measured against the tangent of the curve at the tip.
      const tipAngle = start + sweep;
      const tangent = { x: -Math.sin(tipAngle) * Math.sign(sweep), y: Math.cos(tipAngle) * Math.sign(sweep) };
      const a = { x: wingA.x - tip.x, y: wingA.y - tip.y }, b = { x: wingB.x - tip.x, y: wingB.y - tip.y };
      if ((tangent.x * a.y - tangent.y * a.x) * (tangent.x * b.y - tangent.y * b.x) >= 0) continue;
      const angle = (v) => Math.acos(clamp((-tangent.x * v.x - tangent.y * v.y) / Math.hypot(v.x, v.y), -1, 1));
      if ([angle(a), angle(b)].some((value) => value < 0.25 || value > 1.3)) continue;
      // The tip is the end of the longest shaft that still has a valid head after it.
      const length = pathLength(shaftSamples);
      candidates.push({
          length, fit: circle.rms / circle.radius, balance: Math.abs(aLen - bLen) / (aLen + bLen), type: 'polyline', points: arcPoints(circle, start, sweep), smooth: true, arrowHead: true, chevronHead: true,
          confidence: 0.96,
      });
    }
  }
  if (!candidates.length) return null;
  // Samples inside the head bend the fit and unbalance the wings, so take the cleanest-fitting tip with the most even wings.
  const bestFit = Math.min(...candidates.map((c) => c.fit));
  const best = candidates.filter((c) => c.fit <= bestFit * 1.4 + 0.006).reduce((a, c) => (c.balance < a.balance ? c : a));
  const { length: _length, fit: _fit, balance: _balance, ...shape } = best;
  return shape;
}

/** Chevron head drawn first (wing, tip, wing, back to the tip), then a curved arrow with its own head at the end. */
function doubleCurvedArrowCandidateForward(points, diagonal) {
  const samples = points.length > 180
    ? Array.from({ length: 180 }, (_, i) => points[Math.round(i * (points.length - 1) / 179)])
    : points;
  if (samples.length < 24) return null;
  const tolerance = Math.max(5, diagonal * 0.09);
  for (let j = 4; j < Math.floor(samples.length * 0.4); j++) {
    const tip = samples[j];
    let tipFirst = -1, nearest = Infinity;
    for (let k = 1; k < j - 1; k++) {
      const d = distance(tip, samples[k]);
      if (d < nearest) { nearest = d; tipFirst = k; }
    }
    if (tipFirst < 1 || nearest > tolerance) continue;
    const wingA = samples[0];
    const wingB = samples.slice(tipFirst + 1, j).reduce((best, point) => (distance(tip, point) > distance(tip, best) ? point : best), samples[tipFirst + 1]);
    const aLen = distance(tip, wingA), bLen = distance(tip, wingB);
    if (aLen < diagonal * 0.07 || bLen < diagonal * 0.07 || aLen > diagonal * 0.32 || bLen > diagonal * 0.32) continue;
    const rest = curvedArrowCandidateForward(samples.slice(j), diagonal);
    if (!rest) continue;
    const start = { x: rest.points[0], y: rest.points[1] };
    const next = { x: rest.points[2], y: rest.points[3] };
    const along = { x: next.x - start.x, y: next.y - start.y };
    const a = { x: wingA.x - tip.x, y: wingA.y - tip.y }, b = { x: wingB.x - tip.x, y: wingB.y - tip.y };
    if ((along.x * a.y - along.y * a.x) * (along.x * b.y - along.y * b.x) >= 0) continue;
    const angle = (v) => Math.acos(clamp((along.x * v.x + along.y * v.y) / (Math.hypot(along.x, along.y) * Math.hypot(v.x, v.y)), -1, 1));
    if ([angle(a), angle(b)].some((value) => value < 0.25 || value > 1.3)) continue;
    return { ...rest, doubleHead: true, confidence: 0.96 };
  }
  return null;
}

function doubleCurvedArrowCandidate(points, diagonal) {
  return doubleCurvedArrowCandidateForward(points, diagonal) ?? doubleCurvedArrowCandidateForward([...points].reverse(), diagonal);
}

/** A straight shaft ending in one short wing stroke at the tip. Sample based, so a densely drawn wing is fine. */
function oneWingArrowCandidateForward(points, diagonal) {
  const total = pathLength(points);
  if (points.length < 10 || total < 50) return null;
  const tail = points[0], wing = points[points.length - 1];
  let best = null;
  for (let i = Math.floor(points.length * 0.55); i < points.length - 3; i++) {
    const tip = points[i];
    const shaftLength = distance(tail, tip), wingLength = distance(tip, wing);
    if (shaftLength < 40 || shaftPathTooShort(points, i, total)) continue;
    if (wingLength < diagonal * 0.07 || wingLength > Math.min(diagonal * 0.3, shaftLength * 0.35)) continue;
    const shaftErr = percentile(points.slice(0, i + 1).map((p) => pointSegmentDistance(p, tail, tip)), 0.9) / shaftLength;
    const wingErr = percentile(points.slice(i).map((p) => pointSegmentDistance(p, tip, wing)), 0.9) / wingLength;
    if (shaftErr > 0.04 || wingErr > 0.12) continue;
    const back = { x: tail.x - tip.x, y: tail.y - tip.y }, branch = { x: wing.x - tip.x, y: wing.y - tip.y };
    const angle = Math.acos(clamp((back.x * branch.x + back.y * branch.y) / (shaftLength * wingLength), -1, 1));
    if (angle < 0.4 || angle > 1.25) continue;
    if (!best || shaftErr + wingErr < best.err) best = { err: shaftErr + wingErr, tail, tip, angle };
  }
  if (!best) return null;
  return { type: 'arrow', x1: best.tail.x, y1: best.tail.y, x2: best.tip.x, y2: best.tip.y, chevronHead: true, confidence: 0.96 };
}
const shaftPathTooShort = (points, tipIndex, total) => pathLength(points.slice(0, tipIndex + 1)) < total * 0.7;

function oneWingArrowCandidate(points, diagonal) {
  return oneWingArrowCandidateForward(points, diagonal) ?? oneWingArrowCandidateForward([...points].reverse(), diagonal);
}

/** Both ends of a straight line carry one short wing each (wing, tip, ..., tip, wing): a double-headed arrow. */
function singleWingDoubleArrowCandidate(points, diagonal) {
  const vertices = rdp(points, Math.max(1.5, diagonal * 0.025));
  if (vertices.length !== 4) return null;
  const [wingA, tipA, tipB, wingB] = vertices;
  const shaftLength = distance(tipA, tipB);
  const total = pathLength(points);
  if (shaftLength < 60 || shaftLength < total * 0.7) return null;
  const check = (tip, wing, other) => {
    const length = distance(tip, wing);
    if (length < diagonal * 0.07 || length > Math.min(diagonal * 0.3, shaftLength * 0.3)) return false;
    const back = { x: other.x - tip.x, y: other.y - tip.y }, branch = { x: wing.x - tip.x, y: wing.y - tip.y };
    const angle = Math.acos(clamp((back.x * branch.x + back.y * branch.y) / (shaftLength * length), -1, 1));
    return angle >= 0.4 && angle <= 1.25;
  };
  if (!check(tipA, wingA, tipB) || !check(tipB, wingB, tipA)) return null;
  const errors = points.map((point) => pointSegmentDistance(point, tipA, tipB));
  // The wings are the only points allowed off the shaft line.
  const onShaft = points.filter((point) => distance(point, wingA) > 1 && distance(point, wingB) > 1);
  void errors;
  const shaftErrors = onShaft.filter((point) => distance(point, tipA) > shaftLength * 0.2 && distance(point, tipB) > shaftLength * 0.2)
    .map((point) => pointSegmentDistance(point, tipA, tipB));
  if (shaftErrors.length < 4 || percentile(shaftErrors, 0.9) / shaftLength > 0.045) return null;
  return { type: 'arrow', x1: tipA.x, y1: tipA.y, x2: tipB.x, y2: tipB.y, chevronHead: true, doubleHead: true, confidence: 0.96 };
}

/** A single-bend curve that ends with ONE short wing stroke at the tip: a curved arrow, drawn with a clean two-wing head. */
function curvedSingleWingCandidateForward(points, diagonal) {
  const samples = points.length > 180
    ? Array.from({ length: 180 }, (_, i) => points[Math.round(i * (points.length - 1) / 179)])
    : points;
  const total = pathLength(samples);
  if (samples.length < 14 || total < 70) return null;
  let best = null;
  for (let i = Math.floor(samples.length * 0.6); i < samples.length - 3; i++) {
    const tip = samples[i], wing = samples[samples.length - 1];
    const wingLength = distance(tip, wing);
    const shaftSamples = samples.slice(0, i + 1);
    const shaftPath = pathLength(shaftSamples);
    if (wingLength < diagonal * 0.08 || wingLength > diagonal * 0.3 || shaftPath < total * 0.7) continue;
    if (distance(samples[0], tip) < diagonal * 0.35) continue;
    const wingErrors = samples.slice(i).map((point) => pointSegmentDistance(point, tip, wing));
    if (percentile(wingErrors, 0.9) / wingLength > 0.12) continue;
    const circle = fitCircle(shaftSamples);
    if (!circle || circle.rms / circle.radius > 0.05 || circle.worst / circle.radius > 0.09 || !bendsEnough(shaftSamples)) continue;
    const { sweep, start } = sweepAround(shaftSamples, circle);
    const degrees = Math.abs(sweep) * 180 / Math.PI;
    if (degrees < 25 || degrees > 260) continue;
    const tipAngle = start + sweep;
    const tangent = { x: -Math.sin(tipAngle) * Math.sign(sweep), y: Math.cos(tipAngle) * Math.sign(sweep) };
    const branch = { x: wing.x - tip.x, y: wing.y - tip.y };
    const angle = Math.acos(clamp(-(tangent.x * branch.x + tangent.y * branch.y) / wingLength, -1, 1));
    if (angle < 0.4 || angle > 1.25) continue;
    if (!best || circle.rms / circle.radius < best.fit) {
      best = { fit: circle.rms / circle.radius, type: 'polyline', points: arcPoints(circle, start, sweep), smooth: true, arrowHead: true, chevronHead: true, confidence: 0.96 };
    }
  }
  if (!best) return null;
  const { fit: _fit, ...shape } = best;
  return shape;
}

function curvedSingleWingCandidate(points, diagonal) {
  return curvedSingleWingCandidateForward(points, diagonal) ?? curvedSingleWingCandidateForward([...points].reverse(), diagonal);
}

function curvedArrowCandidate(points, diagonal) {
  return curvedArrowCandidateForward(points, diagonal) ?? curvedArrowCandidateForward([...points].reverse(), diagonal);
}

/** One stroke that draws a chevron head, runs the shaft, and draws a second chevron head at the far end. */
function doubleArrowCandidate(points, diagonal) {
  if (points.length < 14) return null;
  let a = points[0], b = points[1], span = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const d = distance(points[i], points[j]);
      if (d > span) { span = d; a = points[i]; b = points[j]; }
    }
  }
  if (span < 60 || span < diagonal * 0.8 || pathLength(points) > span * 3) return null;
  const ux = (b.x - a.x) / span, uy = (b.y - a.y) / span;
  const local = points.map((p) => ({ t: (p.x - a.x) * ux + (p.y - a.y) * uy, d: -(p.x - a.x) * uy + (p.y - a.y) * ux }));
  const tolerance = Math.max(5, span * 0.07), zone = span * 0.3;
  if (local.some(({ t, d }) => Math.abs(d) > tolerance && t > zone && t < span - zone)) return null;
  const bins = new Set(local.filter(({ d }) => Math.abs(d) <= tolerance).map(({ t }) => Math.floor(clamp(t / span, 0, 0.999) * 6)));
  if (bins.size < 6) return null;
  for (const atFar of [false, true]) {
    const wings = local.filter(({ t, d }) => (atFar ? t > span - zone : t < zone) && Math.abs(d) > tolerance);
    for (const sign of [1, -1]) {
      const side = wings.filter(({ d }) => d * sign > 0);
      if (!side.length) return null;
      const end = side.reduce((best, w) => (Math.abs(w.d) > Math.abs(best.d) ? w : best));
      const inward = atFar ? span - end.t : end.t;
      const angle = Math.atan2(Math.abs(end.d), inward);
      const length = Math.hypot(inward, end.d);
      if (inward <= 0 || angle < 0.25 || angle > 1.2 || length < span * 0.07 || length > span * 0.32) return null;
    }
  }
  return { type: 'arrow', x1: a.x, y1: a.y, x2: b.x, y2: b.y, chevronHead: true, doubleHead: true, confidence: 0.96 };
}

function arrowCandidate(points, diagonal) {
  // A chevron-first stroke (wing, tip, wing, then the shaft back to the tail) is the same arrow drawn backwards.
  return arrowCandidateForward(points, diagonal) ?? arrowCandidateForward([...points].reverse(), diagonal);
}

function arrowCandidateForward(points, diagonal) {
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
    if (shaftLength < total * 0.4) continue;
    for (let j = i + 2; j < samples.length - 1; j++) {
      if (distance(tip, samples[j]) > tolerance) continue;
      // Wing ends are the points farthest from the tip on each excursion, not the neighbouring samples,
      // so the rule does not depend on how densely the stroke was sampled.
      const farthest = (from, to) => samples.slice(from, to).reduce((best, point) => (distance(tip, point) > distance(tip, best) ? point : best), samples[from]);
      const branchA = farthest(i + 1, j), branchB = farthest(j + 1, Math.min(samples.length, j + 40));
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
        type: 'arrow', x1: start.x, y1: start.y, x2: tip.x, y2: tip.y, chevronHead: true,
        confidence: Math.min(0.99, 0.965 - Math.max(angleA, angleB) * 0.01),
      };
    }
  }
  return null;
}

function makeExactRightAngleAxes(start, corner, end, residual, diagonal) {
  const first = { x: start.x - corner.x, y: start.y - corner.y };
  const second = { x: end.x - corner.x, y: end.y - corner.y };
  const firstLength = Math.hypot(first.x, first.y);
  const secondLength = Math.hypot(second.x, second.y);
  if (Math.min(firstLength, secondLength) < Math.max(16, diagonal * 0.2)) return null;
  const perpendicularity = Math.abs(first.x * second.x + first.y * second.y) / (firstLength * secondLength);
  if (perpendicularity > 0.2) return null;
  const sweep = Math.atan2(first.x * second.y - first.y * second.x, first.x * second.x + first.y * second.y);
  const correction = (Math.sign(sweep) * Math.PI / 2 - sweep) / 2;
  const rotate = (vector, angle) => ({
    x: vector.x * Math.cos(angle) - vector.y * Math.sin(angle),
    y: vector.x * Math.sin(angle) + vector.y * Math.cos(angle),
  });
  const correctedFirst = rotate(first, -correction);
  const correctedSecond = rotate(second, correction);
  return {
    type: 'axes',
    points: [
      corner.x + correctedFirst.x, corner.y + correctedFirst.y,
      corner.x, corner.y,
      corner.x + correctedSecond.x, corner.y + correctedSecond.y,
    ],
    confidence: Math.min(0.99, 0.98 - residual * 0.25 - perpendicularity * 0.02),
  };
}

function axesCandidate(points, diagonal) {
  if (pathLength(points) / diagonal > 2.8) return null;
  const vertices = rdp(points, Math.max(1.5, diagonal * 0.1));
  if (vertices.length < 3 || vertices.length > 7) return null;
  let best = null;
  for (let index = 1; index < vertices.length - 1; index++) {
    const [start, corner, end] = [vertices[0], vertices[index], vertices[vertices.length - 1]];
    const residual = points.reduce((sum, point) => {
      return sum + Math.min(
        pointSegmentDistance(point, start, corner),
        pointSegmentDistance(point, corner, end),
      );
    }, 0) / points.length / diagonal;
    if (residual > 0.03) continue;
    const shape = makeExactRightAngleAxes(start, corner, end, residual, diagonal);
    if (!shape) continue;
    const first = { x: start.x - corner.x, y: start.y - corner.y };
    const second = { x: end.x - corner.x, y: end.y - corner.y };
    const firstLength = Math.hypot(first.x, first.y);
    const secondLength = Math.hypot(second.x, second.y);
    const perpendicularity = Math.abs(first.x * second.x + first.y * second.y) / (firstLength * secondLength);
    if (!best || residual + perpendicularity * 0.04 < best.residual + best.perpendicularity * 0.04) {
      best = { shape, residual, perpendicularity };
    }
  }
  return best?.shape ?? null;
}

function cuboidTraceCandidate(points, diagonal) {
  if (distance(points[0], points[points.length - 1]) <= Math.max(6, diagonal * 0.16)) return null;
  const vertices = rdp(points, Math.max(1.5, diagonal * 0.025));
  if (vertices.length < 8 || vertices.length > 16) return null;
  const clusters = [];
  for (let i = 1; i < vertices.length; i++) {
    const start = vertices[i - 1], end = vertices[i];
    const length = distance(start, end);
    if (length < Math.max(8, diagonal * 0.045)) return null;
    const angle = (Math.atan2(end.y - start.y, end.x - start.x) + Math.PI) % Math.PI;
    let cluster = clusters.find((entry) => {
      const delta = Math.abs(entry.angle - angle);
      return Math.min(delta, Math.PI - delta) <= 0.17;
    });
    if (!cluster) {
      cluster = { angle, lengths: [] };
      clusters.push(cluster);
    }
    cluster.lengths.push(length);
  }
  if (clusters.length !== 3 || clusters.some((cluster) => cluster.lengths.length < 2)) return null;
  if (clusters.some((cluster) => Math.max(...cluster.lengths) / Math.max(1, Math.min(...cluster.lengths)) > 2.7)) return null;
  const residual = points.reduce((sum, point) => {
    let nearest = Infinity;
    for (let i = 1; i < vertices.length; i++) {
      nearest = Math.min(nearest, pointSegmentDistance(point, vertices[i - 1], vertices[i]));
    }
    return sum + nearest;
  }, 0) / points.length / diagonal;
  if (residual > 0.018 || pathLength(points) / diagonal > 7.5) return null;
  return {
    type: 'polyline',
    points: vertices.flatMap(({ x, y }) => [x, y]),
    confidence: Math.min(0.97, 0.95 - residual),
  };
}

function polylineCandidate(points, diagonal) {
  if (points.length < 6) return null;
  const vertices = rdp(points, Math.max(1.5, diagonal * 0.035));
  if (vertices.length < 3 || vertices.length > 14) return null;
  const sides = vertices.slice(1).map((point, i) => distance(vertices[i], point));
  if (sides.some((length) => length < Math.max(10, diagonal * 0.045))) return null;
  if (pathLength(points) / diagonal > 7.5) return null;
  if (vertices.length >= 6) {
    const turns = [];
    for (let i = 1; i < vertices.length - 1; i++) {
      const previous = vertices[i - 1], current = vertices[i], next = vertices[i + 1];
      const a = { x: current.x - previous.x, y: current.y - previous.y };
      const b = { x: next.x - current.x, y: next.y - current.y };
      turns.push({
        angle: Math.acos(clamp((a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)), -1, 1)),
        sign: Math.sign(a.x * b.y - a.y * b.x),
      });
    }
    const consistentTurns = turns.filter((turn) => turn.sign !== 0).length;
    const direction = Math.sign(turns.reduce((sum, turn) => sum + turn.sign, 0));
    const sameDirection = turns.filter((turn) => turn.sign === direction).length;
    const smoothArc = turns.length >= 4
      && turns.every((turn) => turn.angle < 0.8)
      && sameDirection >= consistentTurns * 0.8;
    if (smoothArc) return null;
  }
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
  if (vertices.length === 3) {
    const axes = makeExactRightAngleAxes(vertices[0], vertices[1], vertices[2], residual, diagonal);
    if (axes) return axes;
  }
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

  const doubleArrow = doubleArrowCandidate(points, diagonal);
  if (doubleArrow && doubleArrow.confidence >= confidenceThreshold) return doubleArrow;
  const doubleCurved = doubleCurvedArrowCandidate(points, diagonal);
  if (doubleCurved && doubleCurved.confidence >= confidenceThreshold) return doubleCurved;
  const oneWingDouble = singleWingDoubleArrowCandidate(points, diagonal);
  if (oneWingDouble && oneWingDouble.confidence >= confidenceThreshold) return oneWingDouble;
  const arrow = arrowCandidate(points, diagonal);
  const earlyWing = arrow ? null : (singleWingArrowCandidate(points, diagonal) ?? oneWingArrowCandidate(points, diagonal));
  if (earlyWing && earlyWing.confidence >= confidenceThreshold) return earlyWing;
  const curvedArrow = arrow ? null : (curvedArrowCandidate(points, diagonal) ?? curvedSingleWingCandidate(points, diagonal));
  if (curvedArrow && curvedArrow.confidence >= confidenceThreshold) return curvedArrow;
  if (arrow && arrow.confidence >= confidenceThreshold) return arrow;
  const singleWingArrow = singleWingArrowCandidate(points, diagonal) ?? oneWingArrowCandidate(points, diagonal);
  if (singleWingArrow && singleWingArrow.confidence >= confidenceThreshold) return singleWingArrow;

  const straight = lineCandidate(points, diagonal);
  if (straight && straight.confidence >= confidenceThreshold) return straight;

  const isClosed = closedPath(points, diagonal, profile);
  if (!isClosed) {
    // A cloud is often finished past its start so the tail overlaps the first bump. Trim the overshoot, then
    // accept it only if the trimmed loop is a real cloud (the cloud rule is the only one that uses this).
    const tailStart = Math.floor(points.length * 0.7);
    let cut = -1, best = Infinity;
    for (let i = tailStart; i < points.length - 1; i++) {
      const gap = distance(points[0], points[i]);
      if (gap < best) { best = gap; cut = i; }
    }
    if (cut > 0 && best <= Math.max(4, diagonal * profile.closureRatio) && pathLength(points) > diagonal * 2) {
      const trimmed = points.slice(0, cut + 1);
      const trimmedBox = bounds(trimmed);
      const overlapCloud = cloudCandidate(trimmed, trimmedBox, Math.hypot(trimmedBox.width, trimmedBox.height));
      if (overlapCloud && overlapCloud.confidence >= confidenceThreshold) return overlapCloud;
    }
  }
  const circleAlmostClosed = !isClosed && nearlyClosedCircle(points, diagonal, profile);
  if (!isClosed && !circleAlmostClosed) {
    const symbol = matchOpenTemplate(points, box);
    if (symbol && 0.97 >= confidenceThreshold) {
      return {
        type: 'polyline', points: symbol.points.flat(), shapeKind: symbol.kind, confidence: 0.97,
        ...(symbol.straight ? { straightSegments: true } : {}), ...(symbol.smooth ? { smooth: true } : {}),
        ...(symbol.breaks ? { breaks: symbol.breaks } : {}),
      };
    }
    const arc = arcCandidate(points, diagonal);
    if (arc && arc.confidence >= confidenceThreshold) return arc;
    const axes = axesCandidate(points, diagonal);
    if (axes && axes.confidence >= confidenceThreshold) return axes;
    const cuboidTrace = cuboidTraceCandidate(points, diagonal);
    if (cuboidTrace && cuboidTrace.confidence >= confidenceThreshold) return cuboidTrace;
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
  const heart = heartCandidate(points, box);
  if (heart && heart.confidence >= confidenceThreshold) return heart;
  const earlyCloud = cloudCandidate(points, box, diagonal);
  const template = 0.97 >= confidenceThreshold ? matchShapeTemplate(points, box) : null;
  // A bumpy outline can sit near a template by accident; when it also reads as a cloud, only a close match wins.
  if (template && !(earlyCloud && earlyCloud.confidence >= confidenceThreshold && template.score > 0.02)) {
    return { type: 'polyline', points: template.points.flat(), closed: true, shapeKind: template.kind, confidence: 0.97 };
  }
  const triangle = triangleCandidate(points, vertices, diagonal);
  if (triangle && triangle.confidence >= confidenceThreshold) return triangle;
  const rectangle = rectangleCandidate(points, box, diagonal);
  if (rectangle && rectangle.confidence >= confidenceThreshold) return rectangle;
  const cloud = earlyCloud;
  if (cloud && cloud.confidence >= confidenceThreshold) return cloud;
  const polygon = closedPolygonCandidate(points, diagonal);
  return polygon && polygon.confidence >= confidenceThreshold ? polygon : null;
}
