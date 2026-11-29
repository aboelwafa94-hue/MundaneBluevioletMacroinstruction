import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ws = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const st = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
test('circuit lab shortcut is hidden by default and shown only when enabled in settings', () => {
  assert.match(ws, /SHORTCUT_ENABLED_KEY\) === '1'/);
  assert.match(ws, /return false;/);
  assert.match(st, /toggle-circuit-lab-shortcut/);
  assert.match(st, /aew:workspace-circuit-lab-shortcut-enabled/);
});
