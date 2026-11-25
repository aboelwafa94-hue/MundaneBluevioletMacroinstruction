import assert from 'node:assert/strict';
import test from 'node:test';
import {
  curveHitTest, curvePath, fitStrokeToCurve, insertCurveAnchorAtPoint, removeCurveAnchor, sampleCurve,
} from './smart-curves.mjs';

const inverseArc = [
  24, 12, 26, 58, 34, 100, 52, 135, 84, 162, 126, 181, 178, 194, 236, 201, 302, 204,
];

test('the three curve modes preserve endpoints and produce editable cubic geometry', () => {
  const freehand = fitStrokeToCurve(inverseArc, 'freehand');
  const bezier = fitStrokeToCurve(inverseArc, 'bezier');
  const custom = fitStrokeToCurve(inverseArc, 'custom');
  for (const anchors of [freehand, bezier, custom]) {
    assert.ok(anchors.length >= 2);
    assert.deepEqual({ x: anchors[0].x, y: anchors[0].y }, { x: inverseArc[0], y: inverseArc[1] });
    assert.deepEqual({ x: anchors.at(-1).x, y: anchors.at(-1).y }, { x: inverseArc.at(-2), y: inverseArc.at(-1) });
    assert.match(curvePath(anchors), /^M.+C/);
  }
  assert.equal(bezier.length, 2);
  assert.ok(custom.length > freehand.length);
  assert.ok(freehand.some((anchor) => Math.hypot(anchor.handleOut.x - anchor.x, anchor.handleOut.y - anchor.y) > 0));
  const middle = sampleCurve(bezier, 100)[Math.floor(sampleCurve(bezier, 100).length / 2)];
  const chordMiddleY = (inverseArc[1] + inverseArc.at(-1)) / 2;
  assert.ok(Math.abs(middle.y - chordMiddleY) > 35, 'single Bézier retains the marked bend instead of collapsing to a line');
});

test('an inserted anchor splits a cubic without changing its rendered path', () => {
  const original = fitStrokeToCurve(inverseArc, 'bezier');
  const samplesBefore = sampleCurve(original, 1000);
  const target = samplesBefore[Math.floor(samplesBefore.length * 0.42)];
  const inserted = insertCurveAnchorAtPoint(original, target);
  assert.equal(inserted.length, 3);
  const samplesAfter = sampleCurve(inserted, 1000);
  const maxDrift = Math.max(...samplesBefore.map((before) => Math.min(...samplesAfter.map((after) =>
    Math.hypot(before.x - after.x, before.y - after.y)))));
  assert.ok(maxDrift < 0.2, `split changed the curve by ${maxDrift}`);
  assert.equal(removeCurveAnchor(inserted, 1).length, 2);
  assert.equal(removeCurveAnchor(inserted, 0).length, 3, 'endpoints remain protected');
});

test('curve hit testing follows the arc rather than the chord between endpoints', () => {
  const anchors = fitStrokeToCurve(inverseArc, 'bezier');
  const samples = sampleCurve(anchors, 80);
  const mid = samples[Math.floor(samples.length / 2)];
  assert.equal(curveHitTest(anchors, mid.x, mid.y, 1), true);
  assert.equal(curveHitTest(anchors, mid.x, mid.y - 80, 2), false);
});
