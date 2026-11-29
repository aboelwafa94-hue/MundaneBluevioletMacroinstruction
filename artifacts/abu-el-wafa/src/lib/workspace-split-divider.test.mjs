import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

test('the divider controls sit on their own chip, spaced, never on the divider line', async () => {
  const source = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const start = source.indexOf('data-testid="workspace-split-divider-controls"');
  assert.notEqual(start, -1, 'the divider controls need a stable hook');
  const group = source.slice(start, start + 450);
  assert.match(group, /gap-1\.5/, 'the two icons must not touch each other');
  assert.match(group, /bg-\[hsl\(221_46%_7%\/0\.92\)\]/, 'the icons need their own surface over the line');
  assert.match(group, /rounded-full/, 'the surface is a chip');
  assert.doesNotMatch(group, /gap-0\b/, 'gap-0 is what let the icons overlap');
  assert.match(source, /data-testid="button-swap-panes-divider"[\s\S]{0,900}?size-12/);
  assert.match(source, /data-testid="button-toggle-split-orientation-divider"[\s\S]{0,900}?size-12/);
});
