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

test('tip double-tap is strict enough not to fire on the two dots of Arabic letters', async () => {
  const prefs = readFileSync(new URL('./android-input-preferences.ts', import.meta.url), 'utf8');
  assert.match(prefs, /PEN_TAP_MAX_DISTANCE_PX = 6/);
  assert.match(prefs, /PEN_TAP_MAX_DURATION_MS = 150/);
  assert.match(prefs, /enabled: false,\s*action: 'togglePenEraser'/);
  const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  assert.match(settings, /warning-pen-double-tap-arabic-dots/);
});
