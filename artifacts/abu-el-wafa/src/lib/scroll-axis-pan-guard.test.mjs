import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const inputMode = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');

// Regression: the workspace axis-sync effect re-runs on layout updates and
// re-asserts the current scroll axis. setScrollAxis must no-op without
// cancelling an in-flight pointer pan, otherwise every real touch/pen/mouse
// drag is cleared before its first move event (Android #2, PPTX swipe #4).
test('setScrollAxis returns for an unchanged axis before clearing the active pan', () => {
  const start = inputMode.indexOf('const setScrollAxis = useCallback(');
  assert.ok(start >= 0, 'setScrollAxis callback must exist');
  const end = inputMode.indexOf('}, [', start);
  const body = inputMode.slice(start, end);
  const noopIndex = body.indexOf('if (normalized === getScrollAxisSnapshot()) return;');
  const cancelIndex = body.indexOf('cancelMomentumPan();');
  const clearIndex = body.indexOf('else clearActivePan();');
  assert.ok(noopIndex >= 0, 'unchanged-axis early return must exist');
  assert.ok(cancelIndex >= 0 && clearIndex >= 0, 'pan clearing must still happen on a real axis change');
  assert.ok(noopIndex < cancelIndex, 'unchanged axis must return before cancelMomentumPan');
  assert.ok(noopIndex < clearIndex, 'unchanged axis must return before clearActivePan');
});

test('setScrollAxis still clears the pan when the axis actually changes', () => {
  const start = inputMode.indexOf('const setScrollAxis = useCallback(');
  const end = inputMode.indexOf('}, [', start);
  const body = inputMode.slice(start, end);
  const clearIndex = body.indexOf('else clearActivePan();');
  const writeIndex = body.indexOf("writeJSON(AXIS_KEY");
  assert.ok(clearIndex >= 0 && writeIndex >= 0 && clearIndex < writeIndex,
    'a real axis change must clear the active pan before persisting the new axis');
});
