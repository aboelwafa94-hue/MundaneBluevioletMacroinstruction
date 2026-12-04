import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('circuit lab shortcut dismissal persists across app restarts (item 8)', () => {
  const start = workspace.indexOf("WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY = '");
  assert.ok(start >= 0, 'expected the dismissal storage key');
  const readAt = workspace.indexOf('getItem(WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY)');
  const writeAt = workspace.indexOf('setItem(WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY');
  assert.ok(readAt > start && writeAt > start, 'expected dismissal read and write');
  assert.equal(workspace.slice(Math.max(0, readAt - 40), readAt).includes('localStorage.'), true, 'dismissal must be read from localStorage so it survives restarts');
  assert.equal(workspace.slice(Math.max(0, writeAt - 40), writeAt).includes('localStorage.'), true, 'dismissal must be written to localStorage so it survives restarts');
  assert.doesNotMatch(workspace, /sessionStorage\.(get|set)Item\(WORKSPACE_CIRCUIT_LAB_SHORTCUT_DISMISSED_KEY/);
});
