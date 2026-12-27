import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyEdgeSwipeDiagnostic } from './edge-swipe-diagnostics';

const base = {
  inConfiguredZone: true,
  zoneTargeted: true,
  zoneHandlerStarted: true,
  side: 'left' as const,
  dx: 10,
  dy: 0,
  maxInwardDistance: 10,
  verticalAtMaxInward: 0,
  triggerDistance: 28,
  horizontalDominance: 1.15,
  movementConditionMet: false,
  actionDispatched: false,
  cancelled: false,
};

test('diagnostic identifies an overlay intercepting a touch inside the configured strip', () => {
  assert.equal(classifyEdgeSwipeDiagnostic({ ...base, zoneTargeted: false }), 'overlay-blocked');
});

test('diagnostic separates a short swipe from a diagonal swipe', () => {
  assert.equal(classifyEdgeSwipeDiagnostic({ ...base, side: 'left', dx: 17, dy: 0, maxInwardDistance: 17 }), 'too-short');
  assert.equal(classifyEdgeSwipeDiagnostic({
    ...base, side: 'left', dx: 35, dy: 40, maxInwardDistance: 35, verticalAtMaxInward: 40,
  }), 'diagonal');
  assert.equal(classifyEdgeSwipeDiagnostic({
    ...base, side: 'left', dx: -35, dy: 0,
  }), 'wrong-direction');
});

test('diagnostic prioritizes whether the drawer action actually dispatched', () => {
  assert.equal(classifyEdgeSwipeDiagnostic({
    ...base, actionDispatched: true,
  }), 'action-dispatched');
  assert.equal(classifyEdgeSwipeDiagnostic({
    ...base, movementConditionMet: true,
  }), 'condition-met-not-dispatched');
});
