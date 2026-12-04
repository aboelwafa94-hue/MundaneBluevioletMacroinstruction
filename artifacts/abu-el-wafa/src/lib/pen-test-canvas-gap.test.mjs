import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../components/pen-settings-dialog.tsx', import.meta.url), 'utf8');

test('pen test canvas splits strokes with the same pause-plus-jump rule as the real layer', () => {
  assert.match(source, /shouldStartNewPenSegment\(\{/);
  assert.doesNotMatch(source, /gap > settings\.maxGapPx \? raw/, 'a bare distance threshold breaks fast strokes into dashes');
});
