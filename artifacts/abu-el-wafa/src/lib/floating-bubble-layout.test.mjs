import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampFloatingBubblePosition,
  floatingBubblesShouldGroup,
  separateFloatingBubblePositions,
} from './floating-bubble-layout.mjs';

test('floating bubbles remain reachable inside the viewport', () => {
  assert.deepEqual(
    clampFloatingBubblePosition({ x: -80, y: -10 }, { width: 320, height: 240 }),
    { x: 8, y: 8 },
  );
  assert.deepEqual(
    clampFloatingBubblePosition({ x: 900, y: 900 }, { width: 320, height: 240 }),
    { x: 264, y: 184 },
  );
});

test('bubbles group only when the dragged bubble reaches the merge target', () => {
  assert.equal(floatingBubblesShouldGroup({ x: 100, y: 100 }, { x: 150, y: 100 }), true);
  assert.equal(floatingBubblesShouldGroup({ x: 100, y: 100 }, { x: 160, y: 100 }), false);
  assert.equal(floatingBubblesShouldGroup(null, { x: 100, y: 100 }), false);
});

test('ungrouped bubbles are separated and clamped even near a screen edge', () => {
  const [first, second] = separateFloatingBubblePositions(
    { x: 8, y: 100 },
    { width: 320, height: 240 },
  );
  assert.ok(first.x >= 8 && second.x + 48 <= 312);
  assert.ok(Math.abs(second.x - first.x) > 48);
  assert.equal(first.y, second.y);
});
