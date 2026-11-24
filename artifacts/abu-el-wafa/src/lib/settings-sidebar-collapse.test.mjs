import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const shell = readFileSync(fileURLToPath(new URL('../components/settings-center-shell.tsx', import.meta.url)), 'utf8');

test('settings sidebar groups expose accessible collapsible controls', () => {
  assert.match(shell, /data-testid=\{`settings-nav-group-toggle-\$\{section\.id\}`\}/);
  assert.match(shell, /aria-expanded=\{!collapsedSections\.has\(section\.id\)\}/);
  assert.match(shell, /aria-controls=\{`settings-nav-group-\$\{section\.id\}`\}/);
  assert.match(shell, /setCollapsedSections\(\(current\) => \{\s*const next = new Set\(current\);[\s\S]*?next\.add\(section\.id\)/);
  assert.match(shell, /data-testid=\{`settings-nav-group-\$\{section\.id\}`\}/);
});

test('collapsed groups persist locally and the active settings group reopens', () => {
  assert.match(shell, /aew:settings-sidebar-collapsed-groups:v1/);
  assert.match(shell, /localStorage\.setItem\(COLLAPSED_SETTINGS_GROUPS_KEY/);
  assert.match(shell, /if \(!activeGroupId\) return;[\s\S]*?next\.delete\(activeGroupId\)/);
});

test('mobile settings navigation stays horizontal and independent of desktop group collapse', () => {
  assert.match(shell, /'flex gap-2 md:space-y-1\.5', collapsedSections\.has\(section\.id\) \? 'md:hidden' : 'md:block'/);
  assert.match(shell, /md:block md:space-y-6 md:overflow-visible/);
});
