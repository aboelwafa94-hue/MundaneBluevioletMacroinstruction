import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const component = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');

const slice = (startMarker, endMarker) => {
  const start = component.indexOf(startMarker);
  const end = component.indexOf(endMarker, start);
  return start >= 0 && end >= 0 ? component.slice(start, end) : '';
};

/** The body of one function, from its declaration to its own closing brace. */
const fn = (declaration) => {
  const start = component.indexOf(declaration);
  if (start < 0) return '';
  const end = component.indexOf('\n  };', start);
  return end > start ? component.slice(start, end) : '';
};

test('the closed half drags through its own frame-coalesced scheduler', () => {
  const closedDrag = slice('const onClosedArcPointerDown', 'const onClosedArcClickCapture');
  assert.ok(closedDrag, 'expected the closed arc pointer handler');
  assert.match(closedDrag, /scheduleClosedScroll\(closedRadialDragDelta\(dy\)\)/);
  // No per-event state write: that is what made this half step behind the finger.
  assert.doesNotMatch(closedDrag, /setClosedScrollOffset\(/);
});

test('the closed half and the tool half keep separate scroll schedulers', () => {
  const closedScheduler = fn('const scheduleClosedScroll');
  const mateScheduler = fn('const scheduleMateArcScroll');
  assert.ok(closedScheduler, 'expected scheduleClosedScroll');
  assert.ok(mateScheduler, 'expected scheduleMateArcScroll');
  assert.match(closedScheduler, /closedScrollFrame/);
  assert.match(mateScheduler, /mateArcScrollFramesRef/);
  // Each scheduler owns its own pending accumulator and frame handle.
  assert.doesNotMatch(closedScheduler, /mateScrollFrame|matePendingScroll/);
  assert.doesNotMatch(mateScheduler, /closedScrollFrame|closedPendingScroll/);
});

test('the tool half drag path is unchanged', () => {
  const mateDrag = slice('const onMateRingPointerDown', 'const onMateRingClickCapture');
  assert.match(mateDrag, /scheduleMateArcScroll\(start\.arc, scrollDelta\)/);
  assert.doesNotMatch(mateDrag, /scheduleClosedScroll|setClosedScrollOffset/);
});
