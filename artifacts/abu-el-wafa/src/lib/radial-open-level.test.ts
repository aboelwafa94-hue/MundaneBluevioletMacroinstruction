import assert from 'node:assert/strict';
import test from 'node:test';
import { nextRadialOpenLevel, radialNearScreenEdge } from './radial-open-level';
import {
  matepadArcPath, matepadPinnedArcLevel, matepadStackedArcRadii, matepadToolArcAngleRange,
  matepadToolArcOffset, matepadToolArcOffsetForLayout, matepadToolArcSide,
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
  assert.deepEqual(matepadToolArcAngleRange('stacked'), { start: -68, end: 68 });
  assert.equal(matepadToolArcSide('stacked', true), 'right');
  assert.equal(matepadToolArcSide('stacked', false), 'left');
  const right = matepadToolArcOffsetForLayout(-Math.PI / 4, 80, true, 'stacked');
  assert.ok(right.x > 0);
  assert.ok(right.y < 0);
  assert.equal(right.y, matepadToolArcOffset(-Math.PI / 4, 80, false).y);

  const standard = matepadStackedArcRadii(80);
  assert.equal(standard.fixedArcRadius, 44);
  assert.equal(standard.toolArcRadius, 80);
  assert.equal(standard.toolArcRadius - standard.fixedArcRadius, 36);
  const small = matepadStackedArcRadii(68);
  assert.equal(small.fixedArcRadius, 40);
  assert.equal(small.toolArcRadius, 76);
  assert.equal(small.toolArcRadius - small.fixedArcRadius, 36);
});

test('Huawei stacked arc tracks use different radii around the same center on both sides', () => {
  const right = matepadArcPath(80, 176, 'right');
  const left = matepadArcPath(44, 176, 'left');
  assert.match(right, /^M\d+(\.\d+)? \d+(\.\d+)? A\d+(\.\d+)? \d+(\.\d+)? 0 0 1 /);
  assert.match(left, /^M\d+(\.\d+)? \d+(\.\d+)? A\d+(\.\d+)? \d+(\.\d+)? 0 0 0 /);
  assert.ok(Number(right.match(/ A([\d.]+)/)?.[1]) > Number(left.match(/ A([\d.]+)/)?.[1]));
});

test('Huawei opposing arcs retain their existing sides and angle range', () => {
  assert.deepEqual(matepadToolArcAngleRange('opposed'), { start: 130, end: 260 });
  assert.equal(matepadToolArcSide('opposed', true), 'left');
  assert.equal(matepadToolArcSide('opposed', false), 'right');
  const rightFixedOppositeArc = matepadToolArcOffsetForLayout(195 * Math.PI / 180, 80, true, 'opposed');
  assert.ok(rightFixedOppositeArc.x < 0);
  assert.ok(rightFixedOppositeArc.y < 0);
});
