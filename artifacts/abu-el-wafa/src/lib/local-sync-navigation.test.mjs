import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const screen = await readFile(new URL('../components/local-sync-screen.tsx', import.meta.url), 'utf8');

test('local sync provides a visible return button to the main library list', () => {
  assert.match(screen, /data-testid="button-back-to-main"/);
  assert.ok(screen.includes("onClick={() => navigate('/')}"));
});
