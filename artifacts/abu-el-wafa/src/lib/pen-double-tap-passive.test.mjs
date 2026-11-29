import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');

test('pen tip double-tap is detected passively and never intercepts or replays ink', () => {
  const begin = source.slice(source.indexOf('const beginAndroidPenTap'), source.indexOf('const beginTactGestureCandidate'));
  assert.ok(begin.length > 50);
  assert.match(begin, /androidPenTapPassive\.current = \{/);
  assert.doesNotMatch(begin, /setPointerCapture|preventDefault|stopPropagation|androidPenTapCandidate\.current = \{/);
  assert.match(begin, /return false;\s*\};/);
});
