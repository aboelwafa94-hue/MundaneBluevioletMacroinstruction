import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const toolbar = await readFile(new URL('../components/scientific-browser-toolbar.tsx', import.meta.url), 'utf8');

test('browser navigation icons fill their buttons and stay readable when disabled', () => {
  for (const id of ['back', 'forward', 'reload', 'home']) {
    assert.match(toolbar, new RegExp(`data-testid="button-browser-${id}"`));
  }
  assert.match(toolbar, /const navIcon = 'h-5 w-5';/);
  assert.doesNotMatch(toolbar, /disabled:opacity-40/);
  assert.match(toolbar, /disabled:border-border\/60 disabled:bg-card disabled:text-muted-foreground\/45/);
});
