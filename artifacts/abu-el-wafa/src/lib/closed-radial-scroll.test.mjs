import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const component = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');

test('collapsed Radial Huawei shows a fixed number of slots and scrolls the rest with a swipe', () => {
  assert.match(component, /export const CLOSED_RADIAL_SLOTS = 6/);
  assert.match(component, /closedRadialItems\.slice\(\s*closedFirstIndex,\s*closedFirstIndex \+ CLOSED_RADIAL_SLOTS \+ \(closedMaxScroll > 0 \? 1 : 0\),?\s*\)/);
  assert.match(component, /closedScrollFraction = normalizedClosedScrollOffset - closedFirstIndex/);
  assert.match(component, /closedMaxScroll > 0 \? index - closedScrollFraction : index/);
  assert.match(component, /scheduleClosedScroll\(closedRadialDragDelta\(dy\)\)/);
  assert.match(component, /closedMaxScroll > 0 \? CLOSED_RADIAL_SLOTS : closedVisibleItems\.length/);
  assert.match(component, /closedRadialOrbitRadius\(closedSlotCount, mateSpacingFactor\)/);
  assert.match(component, /data-testid="radial-closed-arc"\s+onPointerDown=\{onClosedArcPointerDown\}/);
  // The centre button keeps tap = open and drag = move, so the arc swipe ignores it.
  assert.match(component, /button-radial-open"\], \[data-testid="button-radial-grip-closed"\]'\)\) return/);
  // A real swipe must not select the icon it started on.
  assert.match(component, /closedSuppressClickRef\.current = true/);
  assert.match(component, /onClickCapture=\{onClosedArcClickCapture\}/);
});
