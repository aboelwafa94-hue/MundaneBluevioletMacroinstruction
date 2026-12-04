import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextHeaderCompact } from './settings-header-compact.mjs';

test('short sections never shrink the header', () => {
  assert.equal(nextHeaderCompact(false, 40, 700, 640), false);
  assert.equal(nextHeaderCompact(false, 70, 700, 640), false);
});
test('long sections shrink past 60px and expand again only near the top (hysteresis)', () => {
  assert.equal(nextHeaderCompact(false, 30, 2000, 640), false);
  assert.equal(nextHeaderCompact(false, 90, 2000, 640), true);
  assert.equal(nextHeaderCompact(true, 30, 2000, 640), true);
  assert.equal(nextHeaderCompact(true, 4, 2000, 640), false);
});
test('shell uses the hysteresis helper', () => {
  const shell = readFileSync(new URL('../components/settings-center-shell.tsx', import.meta.url), 'utf8');
  assert.match(shell, /nextHeaderCompact\(/);
});
