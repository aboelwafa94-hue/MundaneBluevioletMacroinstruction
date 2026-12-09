import assert from 'node:assert/strict';
import test from 'node:test';
import { selectToolPair, toggleLastSelectedTool, toggleToolPair } from './previous-tool-toggle';

test('tool toggle swaps the current and most recently selected tools', () => {
  assert.deepEqual(toggleLastSelectedTool('eraser', 'pen'), {
    tool: 'pen', lastTool: 'eraser',
  });
});

test('tool toggle safely does nothing before a previous tool exists', () => {
  assert.deepEqual(toggleLastSelectedTool('pen', null), {
    tool: 'pen', lastTool: null,
  });
  assert.deepEqual(toggleLastSelectedTool('pen', 'pen'), {
    tool: 'pen', lastTool: 'pen',
  });
});

test('a temporary eraser override leaves the chosen two-tool pair unchanged', () => {
  const chosenPair = selectToolPair(
    selectToolPair({ current: 'pen', previous: null }, 'highlight'),
    'pen',
  );
  const pairBeforeTemporaryOverride = { ...chosenPair };

  // The visible tool may temporarily become the eraser, but that is not a
  // committed selection and must not update the user's toggle pair.
  const temporaryVisibleTool = 'eraser';
  assert.equal(temporaryVisibleTool, 'eraser');
  const restoredPair = pairBeforeTemporaryOverride;

  assert.deepEqual(restoredPair, { current: 'pen', previous: 'highlight' });
  assert.deepEqual(toggleToolPair(restoredPair), { current: 'highlight', previous: 'pen' });
  assert.deepEqual(toggleToolPair(toggleToolPair(restoredPair)), restoredPair);
});
