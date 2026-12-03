import assert from 'node:assert/strict';
import test from 'node:test';
import { nextRadialOpenLevel, radialNearScreenEdge } from './radial-open-level';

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
