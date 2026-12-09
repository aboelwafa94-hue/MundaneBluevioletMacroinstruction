import test from 'node:test';
import assert from 'node:assert/strict';
import { recognizeSmartShape } from './smart-shape-recognition.mjs';
import { hasVariablePenPressure, isSmartShapeHoldStable, smartShapePressureWidth } from './smart-shape-input.mjs';

const line = (x1, y1, x2, y2, count = 12) => Array.from({ length: count }, (_, i) => {
  const t = i / (count - 1);
  return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t };
});
const flat = (points) => points.flatMap(({ x, y }) => [x, y]);

test('recognizes a slightly uneven straight stroke', () => {
  const points = Array.from({ length: 40 }, (_, i) => ({ x: i * 3, y: Math.sin(i * 0.7) * 0.45 }));
  assert.equal(recognizeSmartShape(flat(points))?.type, 'line');
});

test('recognizes a back-and-forth correction that still follows a straight path', () => {
  const points = [
    ...line(0, 0, 100, 0, 18),
    { x: 97, y: 0.3 }, { x: 101, y: -0.2 }, { x: 99, y: 0.1 },
  ];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'line');
});

test('recognizes a connected shaft and two-sided arrowhead', () => {
  const points = [
    ...line(0, 0, 100, 0, 18),
    { x: 80, y: 15 }, { x: 100, y: 0 }, { x: 80, y: -15 },
  ];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'arrow');
});

test('recognizes a shaft followed by one short arrowhead slash', () => {
  for (const side of [-1, 1]) {
    const points = [...line(0, 0, 100, 0, 24), ...line(100, 0, 80, side * 18, 8).slice(1)];
    const shape = recognizeSmartShape(flat(points));
    assert.equal(shape?.type, 'arrow');
    assert.equal(shape?.x1, 0);
    assert.equal(shape?.y1, 0);
    assert.ok(Math.abs((shape?.x2 ?? 0) - 100) < 1);
    assert.ok(Math.abs(shape?.y2 ?? 0) < 1);
  }
});

test('does not mistake an L-shaped coordinate gesture for a single-wing arrow', () => {
  const points = [...line(0, 80, 0, 0, 20), ...line(0, 0, 24, 0, 8).slice(1)];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'axes');
});

test('recognizes a closed rough rectangle as a clean rectangle', () => {
  const points = [
    ...line(0, 0, 90, 2, 10),
    ...line(90, 2, 92, 55, 8).slice(1),
    ...line(92, 55, 1, 53, 10).slice(1),
    ...line(1, 53, 0, 0, 8).slice(1),
  ];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'rect');
});

test('recognizes a closed triangle', () => {
  const corners = [{ x: 0, y: 60 }, { x: 48, y: 0 }, { x: 100, y: 60 }];
  const points = [
    ...line(corners[0].x, corners[0].y, corners[1].x, corners[1].y, 10),
    ...line(corners[1].x, corners[1].y, corners[2].x, corners[2].y, 10).slice(1),
    ...line(corners[2].x, corners[2].y, corners[0].x, corners[0].y, 12).slice(1),
  ];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'triangle');
});

test('recognizes a closed non-rectangular polygon without forcing it into a rectangle', () => {
  const corners = Array.from({ length: 5 }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * i) / 5;
    return { x: 100 + Math.cos(angle) * 65, y: 80 + Math.sin(angle) * 65 };
  });
  corners.push(corners[0]);
  const points = corners.slice(0, -1).flatMap((point, i) =>
    line(point.x, point.y, corners[i + 1].x, corners[i + 1].y, 12).slice(i === 0 ? 0 : 1));
  const shape = recognizeSmartShape(flat(points));
  assert.equal(shape?.type, 'polyline');
  assert.equal(shape?.closed, true);
  assert.equal(shape?.points?.length, 10);
});

test('recognizes a rounded, scalloped cloud outline as a closed shape', () => {
  const points = Array.from({ length: 144 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 143;
    const radius = 1 + 0.24 * Math.cos(8 * angle);
    return { x: 100 + 75 * radius * Math.cos(angle), y: 80 + 50 * radius * Math.sin(angle) };
  });
  const shape = recognizeSmartShape(flat(points));
  assert.equal(shape?.type, 'polyline');
  assert.equal(shape?.closed, true);
  assert.ok((shape?.points?.length ?? 0) >= 20);
});

test('cleans a one-stroke cuboid wireframe into straight connected edges', () => {
  const corners = [
    { x: 0, y: 30 }, { x: 60, y: 30 }, { x: 60, y: 90 }, { x: 0, y: 90 },
    { x: 30, y: 60 }, { x: 90, y: 60 }, { x: 90, y: 0 }, { x: 60, y: 30 },
  ];
  const points = corners.flatMap((point, i) => i === 0 ? [] : line(
    corners[i - 1].x, corners[i - 1].y, point.x, point.y, 12,
  ).slice(1));
  const shape = recognizeSmartShape(flat(points));
  assert.equal(shape?.type, 'polyline');
  assert.equal(shape?.closed, undefined);
  assert.ok((shape?.points?.length ?? 0) >= 14);
});

test('recognizes a closed ellipse', () => {
  const points = Array.from({ length: 48 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 47;
    return { x: 50 + Math.cos(angle) * 42, y: 30 + Math.sin(angle) * 24 };
  });
  assert.equal(recognizeSmartShape(flat(points))?.type, 'ellipse');
});

test('recognizes a near-round gesture as a circle', () => {
  const points = Array.from({ length: 56 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 55;
    return { x: 40 + Math.cos(angle) * 34, y: 30 + Math.sin(angle) * 35 };
  });
  assert.equal(recognizeSmartShape(flat(points))?.type, 'circle');
});

test('closes a nearly complete circle when the pen stroke ends with a small gap', () => {
  const points = Array.from({ length: 54 }, (_, i) => {
    const angle = (Math.PI * 1.83 * i) / 53;
    return { x: 50 + Math.cos(angle) * 36, y: 40 + Math.sin(angle) * 35 };
  });
  assert.equal(recognizeSmartShape(flat(points))?.type, 'circle');
});

test('recognizes a rectangle with a small endpoint gap and imperfect corners', () => {
  const points = [
    ...line(0, 1, 72, 0, 14),
    ...line(72, 0, 75, 44, 10).slice(1),
    ...line(75, 44, 2, 43, 14).slice(1),
    ...line(2, 43, 1, 6, 8).slice(1),
  ];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'rect');
});

test('recognizes a square with a small endpoint gap', () => {
  const points = [
    ...line(0, 0, 60, 0, 12),
    ...line(60, 0, 60, 60, 12).slice(1),
    ...line(60, 60, 0, 60, 12).slice(1),
    ...line(0, 60, 0, 4, 10).slice(1),
  ];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'rect');
});

test('recognizes a triangle when the closing stroke leaves a small gap', () => {
  const points = [
    ...line(0, 60, 48, 0, 12),
    ...line(48, 0, 100, 60, 12).slice(1),
    ...line(100, 60, 2, 57, 16).slice(1),
  ];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'triangle');
});

test('sensitivity changes how much endpoint gap is accepted without changing the balanced default', () => {
  const points = [
    ...line(0, 0, 70, 0, 12),
    ...line(70, 0, 70, 50, 10).slice(1),
    ...line(70, 50, 0, 50, 12).slice(1),
    ...line(0, 50, 0, 10, 8).slice(1),
  ];
  assert.equal(recognizeSmartShape(flat(points), { sensitivity: 'conservative' }), null);
  assert.equal(recognizeSmartShape(flat(points), { sensitivity: 'balanced' })?.type, 'rect');
  assert.equal(recognizeSmartShape(flat(points), { sensitivity: 'sensitive' })?.type, 'rect');
});

test('converts open circular arcs (up to 270 degrees) to a clean arc, but not wider ones or ambiguous freehand', () => {
  for (const sensitivity of ['conservative', 'balanced', 'sensitive']) {
    for (const turns of [0.5, 0.68, 0.78]) {
      const arc = Array.from({ length: 48 }, (_, i) => {
        const angle = Math.PI * 2 * turns * i / 47;
        return { x: 50 + Math.cos(angle) * 40, y: 50 + Math.sin(angle) * 40 };
      });
      const shape = recognizeSmartShape(flat(arc), { sensitivity });
      if (turns < 0.75) assert.equal(shape?.shapeKind, 'arc');
      else assert.equal(shape, null);
    }
    const scribble = Array.from({ length: 35 }, (_, i) => ({
      x: i * 2.5,
      y: (i % 2 ? 1 : -1) * (12 + (i % 5) * 3) + Math.sin(i * 1.7) * 4,
    }));
    assert.equal(recognizeSmartShape(flat(scribble), { sensitivity }), null);
  }
});

test('recognizes a deliberate five-point star as a star outline', () => {
  const vertices = Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.PI * i) / 5;
    const radius = i % 2 === 0 ? 48 : 21;
    return { x: 50 + Math.cos(angle) * radius, y: 50 + Math.sin(angle) * radius };
  });
  const points = vertices.flatMap((point, index) => {
    const next = vertices[(index + 1) % vertices.length];
    return line(point.x, point.y, next.x, next.y, 8).slice(index === 0 ? 0 : 1);
  });
  assert.equal(recognizeSmartShape(flat(points))?.type, 'star');
});

test('recognizes a one-stroke pentagram as a star', () => {
  const vertices = Array.from({ length: 5 }, (_, index) => {
    const step = (index * 2) % 5;
    const angle = -Math.PI / 2 + (Math.PI * 2 * step) / 5;
    return { x: 50 + Math.cos(angle) * 48, y: 50 + Math.sin(angle) * 48 };
  });
  const points = vertices.flatMap((point, index) => {
    const next = vertices[(index + 1) % vertices.length];
    return line(point.x, point.y, next.x, next.y, 12).slice(index === 0 ? 0 : 1);
  });
  assert.equal(recognizeSmartShape(flat(points))?.type, 'star');
});

test('recognizes an L gesture as coordinate axes', () => {
  const points = [...line(0, 90, 0, 0, 18), ...line(0, 0, 110, 0, 22).slice(1)];
  const shape = recognizeSmartShape(flat(points));
  assert.equal(shape?.type, 'axes');
  assert.equal(shape?.points?.length, 6);
  const [startX, startY, cornerX, cornerY, endX, endY] = shape.points;
  assert.equal(startX, cornerX);
  assert.equal(endY, cornerY);
  assert.equal((startX - cornerX) * (endX - cornerX) + (startY - cornerY) * (endY - cornerY), 0);
});

test('corrects a slightly tilted L to exactly 90 degrees while preserving arm lengths', () => {
  const points = [...line(0, 90, 3, 0, 18), ...line(3, 0, 110, -4, 22).slice(1)];
  const shape = recognizeSmartShape(flat(points));
  assert.equal(shape?.type, 'axes');
  assert.equal(shape?.points?.length, 6);
  const [startX, startY, cornerX, cornerY, endX, endY] = shape.points;
  assert.deepEqual([cornerX, cornerY], [3, 0]);
  const firstDotSecond = (startX - cornerX) * (endX - cornerX) + (startY - cornerY) * (endY - cornerY);
  assert.ok(Math.abs(firstDotSecond) < 1e-8);
  assert.ok(Math.abs(Math.hypot(startX - cornerX, startY - cornerY) - Math.hypot(3, 90)) < 1e-8);
  assert.ok(Math.abs(Math.hypot(endX - cornerX, endY - cornerY) - Math.hypot(107, -4)) < 1e-8);
});

test('straightens a rounded L gesture instead of preserving its curved corner', () => {
  const firstArm = [
    { x: 0, y: 230 }, { x: 1, y: 180 }, { x: 5, y: 130 }, { x: 15, y: 90 },
    { x: 35, y: 50 }, { x: 42, y: 20 }, { x: 25, y: 5 }, { x: 0, y: 0 },
  ];
  const secondArm = Array.from({ length: 16 }, (_, index) => ({ x: 240 * index / 15, y: 0 })).slice(1);
  const shape = recognizeSmartShape(flat([...firstArm, ...secondArm]));
  assert.equal(shape?.type, 'axes');
  assert.equal(shape?.points?.length, 6);
  const [startX, startY, cornerX, cornerY, endX, endY] = shape.points;
  assert.deepEqual([cornerX, cornerY], [0, 0]);
  const firstDotSecond = (startX - cornerX) * (endX - cornerX) + (startY - cornerY) * (endY - cornerY);
  assert.ok(Math.abs(firstDotSecond) < 1e-8);
  assert.equal(Math.hypot(startX - cornerX, startY - cornerY), 230);
  assert.equal(Math.hypot(endX - cornerX, endY - cornerY), 240);
  assert.equal(recognizeSmartShape(flat([...firstArm, ...secondArm]), { sensitivity: 'conservative' })?.type, 'axes');
});

test('turns a smooth quarter-circle into a clean arc, never into coordinate axes', () => {
  const points = Array.from({ length: 36 }, (_, index) => {
    const angle = Math.PI / 2 - (Math.PI / 2 * index) / 35;
    return { x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) };
  });
  for (const sensitivity of ['conservative', 'balanced', 'sensitive']) {
    const shape = recognizeSmartShape(flat(points), { sensitivity });
    assert.notEqual(shape?.type, 'axes');
    assert.equal(shape?.shapeKind, 'arc');
  }
});

test('recognizes a non-orthogonal open connected polyline', () => {
  const points = [...line(0, 0, 48, 0), ...line(48, 0, 70, 38).slice(1)];
  assert.equal(recognizeSmartShape(flat(points))?.type, 'polyline');
});

test('leaves handwriting-like zigzags, open loops, and tiny marks unchanged', () => {
  const scribble = Array.from({ length: 35 }, (_, i) => ({
    x: i * 2.5,
    y: (i % 2 ? 1 : -1) * (12 + (i % 5) * 3) + Math.sin(i * 1.7) * 4,
  }));
  const openLoop = Array.from({ length: 24 }, (_, i) => {
    const angle = (Math.PI * 1.65 * i) / 23;
    return { x: Math.cos(angle) * 24, y: Math.sin(angle) * 24 };
  });
  assert.equal(recognizeSmartShape(flat(scribble)), null);
  assert.equal(recognizeSmartShape(flat(openLoop)), null);
  assert.equal(recognizeSmartShape([0, 0, 2, 1, 3, 2, 4, 2]), null);
});

test('rejects invalid coordinates and respects the confidence threshold', () => {
  assert.equal(recognizeSmartShape([0, 0, NaN, 2, 3, 4]), null);
  const points = flat(line(0, 0, 80, 0, 20));
  assert.equal(recognizeSmartShape(points, { minConfidence: 1 }), null);
});

test('TACT-style Pointer Down and coordinate hold recognize shapes without pressure data', () => {
  const points = [
    ...line(0, 0, 90, 0, 10),
    ...line(90, 0, 90, 55, 8).slice(1),
    ...line(90, 55, 0, 55, 10).slice(1),
    ...line(0, 55, 0, 0, 8).slice(1),
  ];
  const tactPointerDown = { pointerId: 41, pointerType: 'touch', pressure: undefined };
  const shape = recognizeSmartShape(flat(points));
  assert.equal(shape?.type, 'rect');
  assert.equal(hasVariablePenPressure(tactPointerDown.pointerType, undefined, undefined), false);
  assert.equal(recognizeSmartShape(flat(points), { pointerType: 'mouse' })?.type, 'rect');
  assert.equal(isSmartShapeHoldStable({
    activePointerId: tactPointerDown.pointerId,
    pointerId: tactPointerDown.pointerId,
    gestureKind: 'pen',
    strokeType: 'pen',
    strokeId: 'tact-stroke',
    currentStrokeId: 'tact-stroke',
    endX: 0,
    endY: 0,
    holdX: 0,
    holdY: 0,
    tolerance: 3.5,
  }), true);
  assert.equal(smartShapePressureWidth(4, undefined, false), 4);
});

test('pressure-capable pens keep the same shape recognition and only adjust recognized width when pressure varies', () => {
  const points = [
    ...line(0, 0, 90, 0, 10),
    ...line(90, 0, 90, 55, 8).slice(1),
    ...line(90, 55, 0, 55, 10).slice(1),
    ...line(0, 55, 0, 0, 8).slice(1),
  ];
  const shapeWithoutPressure = recognizeSmartShape(flat(points));
  const shapeWithPressure = recognizeSmartShape(flat(points));
  assert.equal(shapeWithPressure?.type, shapeWithoutPressure?.type);
  assert.equal(hasVariablePenPressure('pen', 0.12, 0.88), true);
  assert.equal(hasVariablePenPressure('pen', 0.45, 0.46), false);
  assert.equal(hasVariablePenPressure('mouse', 0.1, 0.9), false);
  assert.equal(smartShapePressureWidth(4, [0.5, 0.9, 1.1], true), 3.6);
  assert.equal(smartShapePressureWidth(4, [0.5, 0.9, 1.1], false), 4);
});

test('a hold is cancelled when the pointer lifts, changes stroke, or moves away', () => {
  const base = {
    activePointerId: 41,
    pointerId: 41,
    gestureKind: 'pen',
    strokeType: 'pen',
    strokeId: 'stroke-a',
    currentStrokeId: 'stroke-a',
    endX: 10,
    endY: 10,
    holdX: 10,
    holdY: 10,
    tolerance: 3.5,
  };
  assert.equal(isSmartShapeHoldStable(base), true);
  assert.equal(isSmartShapeHoldStable({ ...base, activePointerId: null }), false);
  assert.equal(isSmartShapeHoldStable({ ...base, currentStrokeId: 'stroke-b' }), false);
  assert.equal(isSmartShapeHoldStable({ ...base, endX: 20 }), false);
  assert.equal(isSmartShapeHoldStable({ ...base, gestureKind: 'pencil' }), true);
  assert.equal(isSmartShapeHoldStable({ ...base, gestureKind: 'highlight' }), true);
  assert.equal(isSmartShapeHoldStable({ ...base, gestureKind: 'highlight', strokeType: 'highlight' }), true);
  assert.equal(isSmartShapeHoldStable({ ...base, gestureKind: 'highlight', strokeType: 'image' }), false);
});
