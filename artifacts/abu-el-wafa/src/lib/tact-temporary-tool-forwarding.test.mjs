import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('the gesture action wrapper forwards the temporary flag and returns the restore function', () => {
  assert.match(workspace, /\(action, temporary\) => tactGestureActionRef\.current\(action, temporary\),/);
  assert.doesNotMatch(workspace, /\(action\) => tactGestureActionRef\.current\(action\),/);
});
