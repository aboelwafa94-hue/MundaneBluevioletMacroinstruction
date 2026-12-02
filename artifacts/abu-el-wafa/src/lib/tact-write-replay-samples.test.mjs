import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');

// The write-mode long-press path re-delivers strokes as synthetic PointerEvents.
// Synthetic events report no coalesced samples, so every buffered or live
// re-dispatch must expand the native event's coalesced list, or handwriting
// collapses to one point and one pressure per frame.
test('replay keeps coalesced pen samples and their per-point pressure', () => {
  assert.match(
    src,
    /function pointerMoveSnapshots\(event: PointerEvent\): PointerEventInit\[\] \{\s*const coalesced = event\.getCoalescedEvents\?\.\(\) \?\? \[\];/,
    'pointerMoveSnapshots must read the native coalesced list',
  );
  assert.match(
    src,
    /tactWrite\.bufferedMoves\.push\(\.\.\.pointerMoveSnapshots\(e\.nativeEvent\)\)/,
    'buffered moves must expand coalesced samples',
  );
  assert.match(
    src,
    /for \(const move of pointerMoveSnapshots\(e\.nativeEvent\)\) \{\s*dispatchTactGestureReplay\(tactWrite, 'pointermove', move\);/,
    'live re-dispatch must expand coalesced samples',
  );
  assert.doesNotMatch(
    src,
    /dispatchTactGestureReplay\(tactWrite, 'pointermove', sample\)/,
    'single-sample re-dispatch drops the hardware sample density',
  );
});
