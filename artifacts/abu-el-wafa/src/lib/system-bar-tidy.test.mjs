import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const bar = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');

test('one minimize/restore toggle and one draw/interact toggle', () => {
  assert.equal((bar.match(/id: 'workspace-toggle'/g) ?? []).length, 1);
  assert.equal((bar.match(/id: 'overlay-mode'/g) ?? []).length, 1);
  assert.match(bar, /workspaceMinimized \? 'restore' : 'minimize'/);
});

test('stop overlay is a separate small button, far from the others', () => {
  assert.match(bar, /button-system-bar-overlay-stop/);
  assert.match(bar, /mt-4 grid size-7/);
});

test('bar buttons are icon-only with the label as tooltip', () => {
  assert.match(bar, /title=\{button\.label\} aria-label=\{button\.label\}/);
  assert.doesNotMatch(bar, /\{button\.label\}<\/span>/);
});

test('windows-logo button tucks into the edge and snaps after a drag', () => {
  assert.match(bar, /TUCK_DELAY_MS/);
  assert.match(bar, /button-system-bar-tab/);
  assert.match(bar, /snapSystemBarToEdge/);
  assert.match(bar, /WindowsLogo/);
});
