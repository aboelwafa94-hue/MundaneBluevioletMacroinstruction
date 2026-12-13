import assert from 'node:assert/strict';
import test from 'node:test';
import { nextRadialOpenLevel, radialNearScreenEdge } from './radial-open-level';
import {
  matepadArcPath, matepadArcVisibleLayout, matepadPinnedArcLevel, matepadRadialCanvasSize,
  matepadArcRadiusForVisibleCount, matepadStackedArcRadii, matepadToolArcAngleRange,
  matepadToolArcOffset, matepadToolArcOffsetForLayout, matepadToolArcSide, resolveMatepadStackedArcGeometry,
  normalizeMatepadArcLayout, normalizeMatepadArcOffset, normalizeMatepadArcPinMode,
} from './matepad-radial-geometry';

test('MatePad radial center advances from circle to first arc, second arc, then circle', () => {
  assert.equal(nextRadialOpenLevel(0), 1);
  assert.equal(nextRadialOpenLevel(1), 2);
  assert.equal(nextRadialOpenLevel(2), 0);
});

test('radial remains open away from the edge and collapses inside the edge margin', () => {
  const viewport = { width: 1200, height: 800 };
  assert.equal(radialNearScreenEdge({ left: 400, top: 250, right: 456, bottom: 306 }, viewport), false);
  assert.equal(radialNearScreenEdge({ left: 14, top: 250, right: 70, bottom: 306 }, viewport), true);
  assert.equal(radialNearScreenEdge({ left: 400, top: 744, right: 456, bottom: 800 }, viewport), true);
});

test('Huawei radial keeps the old opposing layout for saved settings and stacks new installations by default', () => {
  assert.equal(normalizeMatepadArcLayout(undefined, false), 'stacked');
  assert.equal(normalizeMatepadArcLayout(undefined, true), 'opposed');
  assert.equal(normalizeMatepadArcLayout('stacked', true), 'stacked');
  assert.equal(normalizeMatepadArcLayout('opposed', false), 'opposed');
});

test('Huawei radial arc positions default safely and stay within screen-friendly bounds', () => {
  assert.equal(normalizeMatepadArcOffset(undefined), 0);
  assert.equal(normalizeMatepadArcOffset(Number.NaN), 0);
  assert.equal(normalizeMatepadArcOffset(-120), -70);
  assert.equal(normalizeMatepadArcOffset(120), 70);
  assert.equal(normalizeMatepadArcOffset(14.6), 15);
});

test('Huawei radial defaults to automatic collapse and maps pinned modes to the selected arc depth', () => {
  assert.equal(normalizeMatepadArcPinMode(undefined), 'automatic');
  assert.equal(normalizeMatepadArcPinMode('invalid'), 'automatic');
  assert.equal(normalizeMatepadArcPinMode('one'), 'one');
  assert.equal(normalizeMatepadArcPinMode('both'), 'both');
  assert.equal(matepadPinnedArcLevel('automatic'), 0);
  assert.equal(matepadPinnedArcLevel('one'), 1);
  assert.equal(matepadPinnedArcLevel('both'), 2);
});

test('Huawei stacked arcs share a center and maintain radial clearance', () => {
  assert.deepEqual(matepadToolArcAngleRange('stacked'), { start: -90, end: 90 });
  assert.deepEqual(matepadToolArcAngleRange('opposed'), { start: 90, end: 270 });
  assert.equal(matepadToolArcSide('stacked', true), 'right');
  assert.equal(matepadToolArcSide('stacked', false), 'left');
  const right = matepadToolArcOffsetForLayout(-Math.PI / 4, 80, true, 'stacked');
  assert.ok(right.x > 0);
  assert.ok(right.y < 0);
  assert.equal(right.y, matepadToolArcOffset(-Math.PI / 4, 80, false).y);

  for (const baseOrbitRadius of [68, 80, 112]) {
    const pair = matepadStackedArcRadii(baseOrbitRadius, 36, 12);
    assert.equal(pair.toolArcRadius, Math.max(40, baseOrbitRadius),
      'the first arc uses the compact calculated radius without shrinking its buttons');
    assert.equal(pair.fixedArcRadius, pair.toolArcRadius + 48,
      'the second arc continues outward by button diameter plus visible clearance');
    assert.ok(pair.fixedArcRadius > pair.toolArcRadius);
  }
});

test('six tools fit on both arcs at their current screen size without overlapping', () => {
  const hitDiameter = 36;
  const innerRadius = hitDiameter / (2 * Math.sin(18 * Math.PI / 180));
  const outerRadius = innerRadius + hitDiameter + 7;
  const first = matepadArcVisibleLayout(9, innerRadius, { start: -90, end: 90 }, hitDiameter, 6);
  const second = matepadArcVisibleLayout(24, outerRadius, { start: -90, end: 90 }, hitDiameter, 6);
  assert.equal(first.visibleCount, 6);
  assert.equal(second.visibleCount, 6);
  assert.ok(second.range.end - second.range.start < first.range.end - first.range.start,
    'the outer arc uses a shorter sweep so its buttons keep the same tight spacing');

  for (const [layout, radius] of [[first, innerRadius], [second, outerRadius]]) {
    const stepRadians = ((layout.range.end - layout.range.start) / (layout.visibleCount - 1)) * Math.PI / 180;
    const centerDistance = 2 * radius * Math.sin(stepRadians / 2);
    assert.ok(centerDistance >= hitDiameter - 1e-6,
      `adjacent hit targets need at least ${hitDiameter}px center spacing, got ${centerDistance}`);
  }
  assert.ok(matepadStackedArcRadii(innerRadius, hitDiameter, 7).fixedArcRadius < 102);
  assert.ok(matepadRadialCanvasSize(outerRadius, hitDiameter) <= 272,
    'six compact targets do not enlarge the existing radial canvas');
  assert.ok(matepadArcVisibleLayout(9, 40, { start: -90, end: 90 }, hitDiameter, 6).visibleCount < 6,
    'small screens reduce the visible count rather than overlapping touch targets');
});

test('opposed Huawei arcs inset their end buttons and calculate enough radius for six complete hit targets', () => {
  const range = matepadToolArcAngleRange('opposed');
  const hitDiameter = 36;
  const edgeClearance = hitDiameter / 2 + 2;
  const radius = matepadArcRadiusForVisibleCount(9, range, hitDiameter, 6, edgeClearance, 58, 120);
  const layout = matepadArcVisibleLayout(9, radius, range, hitDiameter, 6, edgeClearance);

  assert.equal(layout.visibleCount, 6);
  assert.ok(radius > 58);
  assert.ok(matepadRadialCanvasSize(radius, hitDiameter) <= 272);
  const edgeAngle = Math.asin(edgeClearance / radius) * 180 / Math.PI;
  assert.ok(layout.range.start >= range.start + edgeAngle - 1e-6);
  assert.ok(layout.range.end <= range.end - edgeAngle + 1e-6);
  const stepRadians = ((layout.range.end - layout.range.start) / (layout.visibleCount - 1)) * Math.PI / 180;
  assert.ok(2 * radius * Math.sin(stepRadians / 2) >= hitDiameter - 1e-6);
});

test('Huawei stacked arc tracks use the first and outer radii around one center', () => {
  const pair = matepadStackedArcRadii(80, 36, 12);
  const right = matepadArcPath(pair.fixedArcRadius, 340, 'right');
  const left = matepadArcPath(pair.toolArcRadius, 340, 'left');
  assert.match(right, /^M\d+(\.\d+)? \d+(\.\d+)? A\d+(\.\d+)? \d+(\.\d+)? 0 0 1 /);
  assert.match(left, /^M\d+(\.\d+)? \d+(\.\d+)? A\d+(\.\d+)? \d+(\.\d+)? 0 0 0 /);
  assert.ok(Number(right.match(/ A([\d.]+)/)?.[1]) > Number(left.match(/ A([\d.]+)/)?.[1]));
});

test('stacked arc offsets clamp independently without rewriting preferences or changing the first radius', () => {
  const savedToolOffset = { x: 0, y: 0 };
  const savedFixedOffset = { x: 120, y: 120 };
  const withoutSecondOffset = resolveMatepadStackedArcGeometry({
    baseOrbitRadius: 80, itemDiameter: 36, visibleClearance: 12, maximumCanvasSize: 360,
    toolOffset: savedToolOffset, fixedOffset: { x: 0, y: 0 },
  });
  const withLargeDiagonalSecondOffset = resolveMatepadStackedArcGeometry({
    baseOrbitRadius: 80, itemDiameter: 36, visibleClearance: 12, maximumCanvasSize: 360,
    toolOffset: savedToolOffset, fixedOffset: savedFixedOffset,
  });

  assert.equal(withLargeDiagonalSecondOffset.toolArcRadius, withoutSecondOffset.toolArcRadius);
  assert.equal(withLargeDiagonalSecondOffset.fixedArcRadius, withoutSecondOffset.fixedArcRadius);
  assert.deepEqual(withLargeDiagonalSecondOffset.toolOffset, { x: 0, y: 0 });
  assert.ok(Math.hypot(
    withLargeDiagonalSecondOffset.fixedOffset.x,
    withLargeDiagonalSecondOffset.fixedOffset.y,
  ) <= 18.001, 'the second vector is bounded by outer radius plus hit extent');
  assert.deepEqual(savedToolOffset, { x: 0, y: 0 });
  assert.deepEqual(savedFixedOffset, { x: 120, y: 120 });
  assert.ok(withLargeDiagonalSecondOffset.canvasSize <= 360);
});

test('only a zero-offset viewport that cannot fit both rings reduces the first radius', () => {
  const geometry = resolveMatepadStackedArcGeometry({
    baseOrbitRadius: 80, itemDiameter: 36, visibleClearance: 12, maximumCanvasSize: 240,
    toolOffset: { x: 0, y: 0 }, fixedOffset: { x: 0, y: 0 },
  });
  assert.ok(geometry.toolArcRadius < 88);
  assert.equal(geometry.fixedArcRadius - geometry.toolArcRadius, 48);
  assert.equal(geometry.canvasSize, 240);
});

test('Huawei opposing arcs keep separate sides and provide a full safe sweep', () => {
  assert.deepEqual(matepadToolArcAngleRange('opposed'), { start: 90, end: 270 });
  assert.equal(matepadToolArcSide('opposed', true), 'left');
  assert.equal(matepadToolArcSide('opposed', false), 'right');
  const rightFixedOppositeArc = matepadToolArcOffsetForLayout(195 * Math.PI / 180, 80, true, 'opposed');
  assert.ok(rightFixedOppositeArc.x < 0);
  assert.ok(rightFixedOppositeArc.y < 0);
});
