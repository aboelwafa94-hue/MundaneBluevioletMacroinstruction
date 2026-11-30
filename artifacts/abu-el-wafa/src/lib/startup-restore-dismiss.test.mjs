import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('startup restore dialog closes on Esc/X/outside as "Not now"', () => {
  const view = read('../components/workspace-snapshots-view.tsx');
  assert.match(view, /<Dialog open=\{startupDialogOpen\} onOpenChange=\{\(open\) => \{[\s\S]{0,240}if \(open \|\| checking\) return;\s*session\.deferStartupRestore\(\);/);
});

test('deferring never leaves the prompt open when storage write fails', () => {
  const session = read('./workspace-snapshot-session.tsx');
  assert.match(session, /try \{ deferWorkspaceSession\(snapshot, state\.sessionId\); \}\s*catch/);
  assert.match(session, /startupPromptHandled: true,\s*initializationError: writeError/);
});
