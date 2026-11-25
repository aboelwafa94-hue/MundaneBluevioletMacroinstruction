const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const point = (x, y) => ({ x, y });
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function cleanPoints(flatPoints) {
  if (!Array.isArray(flatPoints) || flatPoints.length < 4 || flatPoints.length % 2) return [];
  const points = [];
  for (let index = 0; index < flatPoints.length; index += 2) {
    const next = point(Number(flatPoints[index]), Number(flatPoints[index + 1]));
    if (!Number.isFinite(next.x) || !Number.isFinite(next.y)) return [];
    if (!points.length || distance(points.at(-1), next) >= 0.75) points.push(next);
  }
  return points;
}

function pathLength(points) {
  return points.slice(1).reduce((sum, next, index) => sum + distance(points[index], next), 0);
}

function resample(points, spacing, maxPoints = 40) {
  if (points.length <= 2) return points;
  const sampled = [points[0]];
  let carry = 0;
  let previous = points[0];
  for (const next of points.slice(1)) {
    let start = previous;
    let remaining = distance(start, next);
    while (carry + remaining >= spacing && sampled.length < maxPoints - 1) {
      const travel = spacing - carry;
      const t = remaining > 0 ? travel / remaining : 0;
      start = lerp(start, next, t);
      sampled.push(start);
      remaining = distance(start, next);
      carry = 0;
    }
    carry += remaining;
    previous = next;
  }
  sampled.push(points.at(-1));
  return sampled;
}

function makeSplineAnchors(points, smoothness = 0.34) {
  if (points.length < 2) return [];
  return points.map((current, index) => {
    if (index === 0) {
      const next = points[1];
      const length = distance(current, next) * smoothness;
      const direction = { x: next.x - current.x, y: next.y - current.y };
      const magnitude = Math.hypot(direction.x, direction.y) || 1;
      return {
        ...current,
        handleIn: { ...current },
        handleOut: { x: current.x + direction.x / magnitude * length, y: current.y + direction.y / magnitude * length },
      };
    }
    if (index === points.length - 1) {
      const previous = points[index - 1];
      const length = distance(previous, current) * smoothness;
      const direction = { x: current.x - previous.x, y: current.y - previous.y };
      const magnitude = Math.hypot(direction.x, direction.y) || 1;
      return {
        ...current,
        handleIn: { x: current.x - direction.x / magnitude * length, y: current.y - direction.y / magnitude * length },
        handleOut: { ...current },
      };
    }
    const previous = points[index - 1], next = points[index + 1];
    const direction = { x: next.x - previous.x, y: next.y - previous.y };
    const magnitude = Math.hypot(direction.x, direction.y) || 1;
    const incomingLength = distance(previous, current) * smoothness;
    const outgoingLength = distance(current, next) * smoothness;
    return {
      ...current,
      handleIn: { x: current.x - direction.x / magnitude * incomingLength, y: current.y - direction.y / magnitude * incomingLength },
      handleOut: { x: current.x + direction.x / magnitude * outgoingLength, y: current.y + direction.y / magnitude * outgoingLength },
    };
  });
}

function normalize(vector) {
  const length = Math.hypot(vector.x, vector.y) || 1;
  return { x: vector.x / length, y: vector.y / length };
}

function fitSingleBezier(points) {
  const start = points[0], end = points.at(-1);
  if (points.length < 3) return makeSplineAnchors([start, end]);
  const startTangent = normalize({ x: points[1].x - start.x, y: points[1].y - start.y });
  const endTangent = normalize({ x: end.x - points.at(-2).x, y: end.y - points.at(-2).y });
  const lengths = [0];
  for (let index = 1; index < points.length; index++) lengths.push(lengths[index - 1] + distance(points[index - 1], points[index]));
  const total = lengths.at(-1) || 1;
  let aa = 0, ab = 0, bb = 0, ax = 0, ay = 0, bx = 0, by = 0;
  for (let index = 1; index < points.length - 1; index++) {
    const t = lengths[index] / total, u = 1 - t;
    const tangentA = { x: startTangent.x * (3 * u * u * t), y: startTangent.y * (3 * u * u * t) };
    const tangentB = { x: -endTangent.x * (3 * u * t * t), y: -endTangent.y * (3 * u * t * t) };
    const base = {
      x: start.x * (u * u * u + 3 * u * u * t) + end.x * (3 * u * t * t + t * t * t),
      y: start.y * (u * u * u + 3 * u * u * t) + end.y * (3 * u * t * t + t * t * t),
    };
    const residual = { x: points[index].x - base.x, y: points[index].y - base.y };
    aa += tangentA.x * tangentA.x + tangentA.y * tangentA.y;
    ab += tangentA.x * tangentB.x + tangentA.y * tangentB.y;
    bb += tangentB.x * tangentB.x + tangentB.y * tangentB.y;
    ax += tangentA.x * residual.x + tangentA.y * residual.y;
    ay += tangentB.x * residual.x + tangentB.y * residual.y;
  }
  const determinant = aa * bb - ab * ab;
  const chord = distance(start, end);
  let alpha = determinant > 1e-8 ? (ax * bb - ay * ab) / determinant : chord / 3;
  let beta = determinant > 1e-8 ? (ay * aa - ax * ab) / determinant : chord / 3;
  if (!Number.isFinite(alpha) || !Number.isFinite(beta) || alpha <= chord * 0.01 || beta <= chord * 0.01) {
    alpha = chord / 3;
    beta = chord / 3;
  }
  alpha = clamp(alpha, chord * 0.025, chord * 0.8);
  beta = clamp(beta, chord * 0.025, chord * 0.8);
  return [
    {
      ...start,
      handleIn: { ...start },
      handleOut: { x: start.x + startTangent.x * alpha, y: start.y + startTangent.y * alpha },
    },
    {
      ...end,
      handleIn: { x: end.x - endTangent.x * beta, y: end.y - endTangent.y * beta },
      handleOut: { ...end },
    },
  ];
}

export function fitStrokeToCurve(flatPoints, mode = 'freehand') {
  const points = cleanPoints(flatPoints);
  if (points.length < 2) return [];
  if (mode === 'bezier') return fitSingleBezier(points);
  const length = pathLength(points);
  const spacing = mode === 'custom'
    ? clamp(length / 10, 16, 38)
    : clamp(length / 6, 20, 54);
  return makeSplineAnchors(resample(points, spacing, mode === 'custom' ? 32 : 20));
}

export function curvePath(anchors) {
  if (!Array.isArray(anchors) || anchors.length < 2) return '';
  let path = `M${anchors[0].x} ${anchors[0].y}`;
  for (let index = 0; index < anchors.length - 1; index++) {
    const start = anchors[index], end = anchors[index + 1];
    const first = start.handleOut ?? start;
    const second = end.handleIn ?? end;
    path += `C${first.x} ${first.y} ${second.x} ${second.y} ${end.x} ${end.y}`;
  }
  return path;
}

function cubicPoint(p0, p1, p2, p3, t) {
  const u = 1 - t, uu = u * u, tt = t * t;
  return {
    x: uu * u * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + tt * t * p3.x,
    y: uu * u * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + tt * t * p3.y,
  };
}

export function sampleCurve(anchors, stepsPerSegment = 16) {
  if (!Array.isArray(anchors) || anchors.length < 2) return anchors?.map(({ x, y }) => point(x, y)) ?? [];
  const samples = [point(anchors[0].x, anchors[0].y)];
  for (let index = 0; index < anchors.length - 1; index++) {
    const start = anchors[index], end = anchors[index + 1];
    for (let step = 1; step <= stepsPerSegment; step++) {
      samples.push(cubicPoint(start, start.handleOut ?? start, end.handleIn ?? end, end, step / stepsPerSegment));
    }
  }
  return samples;
}

export function insertCurveAnchorAtPoint(anchors, target) {
  if (!Array.isArray(anchors) || anchors.length < 2) return anchors ?? [];
  let best = { segment: 0, t: 0.5, distance: Infinity };
  for (let segment = 0; segment < anchors.length - 1; segment++) {
    const start = anchors[segment], end = anchors[segment + 1];
    for (let step = 1; step < 40; step++) {
      const t = step / 40;
      const sample = cubicPoint(start, start.handleOut ?? start, end.handleIn ?? end, end, t);
      const d = distance(sample, target);
      if (d < best.distance) best = { segment, t, distance: d };
    }
  }
  const index = best.segment, t = best.t;
  const start = anchors[index], end = anchors[index + 1];
  const p0 = point(start.x, start.y), p1 = start.handleOut ?? p0;
  const p3 = point(end.x, end.y), p2 = end.handleIn ?? p3;
  const q0 = lerp(p0, p1, t), q1 = lerp(p1, p2, t), q2 = lerp(p2, p3, t);
  const r0 = lerp(q0, q1, t), r1 = lerp(q1, q2, t);
  const middle = lerp(r0, r1, t);
  const next = anchors.map((anchor) => ({ ...anchor, handleIn: { ...anchor.handleIn }, handleOut: { ...anchor.handleOut } }));
  next[index] = { ...next[index], handleOut: q0 };
  next[index + 1] = { ...next[index + 1], handleIn: q2 };
  next.splice(index + 1, 0, { ...middle, handleIn: r0, handleOut: r1 });
  return next;
}

export function removeCurveAnchor(anchors, index) {
  if (!Array.isArray(anchors) || anchors.length <= 2 || index <= 0 || index >= anchors.length - 1) return anchors ?? [];
  const next = anchors.map((anchor) => ({ ...anchor, handleIn: { ...anchor.handleIn }, handleOut: { ...anchor.handleOut } }));
  const previous = next[index - 1], following = next[index + 1];
  const direction = normalize({ x: following.x - previous.x, y: following.y - previous.y });
  const handleLength = distance(previous, following) / 3;
  previous.handleOut = { x: previous.x + direction.x * handleLength, y: previous.y + direction.y * handleLength };
  following.handleIn = { x: following.x - direction.x * handleLength, y: following.y - direction.y * handleLength };
  next.splice(index, 1);
  return next;
}

export function curveHitTest(anchors, x, y, tolerance) {
  const samples = sampleCurve(anchors, 20);
  for (let index = 1; index < samples.length; index++) {
    const a = samples[index - 1], b = samples[index];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    const t = length2 ? clamp(((x - a.x) * dx + (y - a.y) * dy) / length2, 0, 1) : 0;
    if (Math.hypot(x - a.x - dx * t, y - a.y - dy * t) <= tolerance) return true;
  }
  return samples.length === 1 && distance(samples[0], point(x, y)) <= tolerance;
}
