import assert from 'node:assert/strict';
import test from 'node:test';
import { toggleLastSelectedTool } from './previous-tool-toggle';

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
