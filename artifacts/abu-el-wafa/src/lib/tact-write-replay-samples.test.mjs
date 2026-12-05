import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');

// The write-mode long-press path re-delivers strokes as synthetic PointerEvents.
// Synthetic events report no coalesced samples, so replay must expose the native
// samples inside one event rather than causing one React update per point.
test('replay keeps coalesced pen samples without dispatching one event per point', () => {
  assert.match(
    src,
    /function pointerMoveSnapshots\(event: PointerEvent\): PointerEventInit\[\] \{\s*const coalesced = event\.getCoalescedEvents\?\.\(\) \?\? \[\];/,
    'pointerMoveSnapshots must read the native coalesced list',
  );
  assert.match(
    src,
    /tactWrite\.bufferedMoves\.push\(pointerMoveSnapshots\(e\.nativeEvent\)\)/,
    'buffered samples stay grouped by native movement event',
  );
  assert.match(
    src,
    /dispatchTactGestureMoveReplay\(tactWrite, pointerMoveSnapshots\(e\.nativeEvent\)\)/,
    'live re-dispatch batches all hardware samples into one pointermove',
  );
  assert.match(
    src,
    /function dispatchTactGestureMoveReplay\([\s\S]*?value: \(\) => coalesced/,
    'the synthetic move exposes all original samples through getCoalescedEvents',
  );
  assert.doesNotMatch(
    src,
    /for \(const move of pointerMoveSnapshots\(e\.nativeEvent\)\) \{\s*dispatchTactGestureReplay/,
    'coalesced points must not each become a separately dispatched React event',
  );
});
