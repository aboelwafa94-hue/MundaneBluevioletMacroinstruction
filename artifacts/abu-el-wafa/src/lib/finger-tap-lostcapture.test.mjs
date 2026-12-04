import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const hook = readFileSync(new URL('../hooks/use-input-mode.ts', import.meta.url), 'utf8');

test('lostpointercapture after a finger already lifted does not invalidate the multi-finger tap', () => {
  assert.match(hook, /const alreadyEnded = screenTouchCandidate\.current\?\.contacts\.get\(e\.pointerId\)\?\.endedAt != null;/);
  assert.match(hook, /e\.type === 'lostpointercapture' && !alreadyEnded/);
  assert.match(hook, /e\.type === 'pointercancel' \|\|/);
});

test('input preferences are re-read on focus, pageshow and visibility change', () => {
  assert.match(hook, /window\.addEventListener\('focus', onVisible\)/);
  assert.match(hook, /window\.addEventListener\('pageshow', onVisible\)/);
  assert.match(hook, /document\.addEventListener\('visibilitychange', onVisible\)/);
});
