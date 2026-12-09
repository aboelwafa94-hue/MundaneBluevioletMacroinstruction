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

test('settings groups start folded on first use and persist their state locally', () => {
  assert.match(shell, /aew:settings-sidebar-collapsed-groups:v2/);
  assert.match(shell, /if \(stored === null\) return new Set\(sections\.map\(\(section\) => section\.id\)\)/);
  assert.match(shell, /localStorage\.setItem\(COLLAPSED_SETTINGS_GROUPS_KEY/);
});

test('the collapsed sidebar keeps group icons and directly opens the last selected setting', () => {
  assert.match(shell, /aew:settings-sidebar-collapsed:v1/);
  assert.match(shell, /data-testid="button-expand-settings-sidebar"/);
  assert.match(shell, /data-testid="button-collapse-settings-sidebar"/);
  assert.match(shell, /data-testid=\{`settings-nav-group-icon-\$\{section\.id\}`\}/);
  assert.match(shell, /section\.items\.find\(\(item\) => item\.id === lastSelectedByGroup\[section\.id\]\)\?\.id\s*\?\?\s*section\.items\[0\]\?\.id/);
  const settingsCenter = readFileSync(fileURLToPath(new URL('../pages/settings-center.tsx', import.meta.url)), 'utf8');
  assert.match(settingsCenter, /id: 'app', title: 'التطبيق', icon: Settings2/);
  assert.match(settingsCenter, /id: 'reading', title: 'القراءة والشرح', icon: PenLine/);
});

test('choosing a group or setting preserves the user-selected sidebar width', () => {
  const selectGroup = shell.match(/const selectGroup = \(section: SettingsNavigationSection\) => \{([\s\S]*?)\n  \};/)?.[1];
  const selectItem = shell.match(/const selectItem = \(section: SettingsNavigationSection, itemId: string\) => \{([\s\S]*?)\n  \};/)?.[1];
  assert.ok(selectGroup && selectItem);
  assert.match(selectGroup, /onActiveSectionChange\(targetId\)/);
  assert.match(selectItem, /onActiveSectionChange\(itemId\)/);
  assert.doesNotMatch(selectGroup, /setSidebarCollapsed/);
  assert.doesNotMatch(selectItem, /setSidebarCollapsed/);
});

test('mobile settings navigation stays horizontal when the desktop sidebar collapses', () => {
  assert.match(shell, /'flex gap-2 md:space-y-1\.5', collapsedSections\.has\(section\.id\) \? 'md:hidden' : 'md:block'/);
  assert.match(shell, /sidebarCollapsed \? 'md:hidden' : 'md:block md:space-y-6 md:overflow-visible/);
});

test('the back action stays in a compact sticky header during settings scroll', () => {
  assert.match(shell, /'relative z-30 flex shrink-0 items-center justify-between/);
  assert.match(shell, /onScroll=\{\(event\) => \{\s*const el = event\.currentTarget;\s*setHeaderCompact\(\(current\) => nextHeaderCompact\(current, el\.scrollTop, el\.scrollHeight, el\.clientHeight\)\);\s*\}\}/);
  assert.match(shell, /data-testid="button-settings-back"[\s\S]*?aria-label=\{backLabel\}[\s\S]*?title=\{backLabel\}/);
  assert.match(shell, /headerCompact \? 'w-10 justify-center px-0' : 'px-3'/);
  assert.match(shell, /headerCompact \? activeItem\?\.label \?\? title : title/);
});

test('settings categories and the main settings content scroll independently', () => {
  assert.match(shell, /flex min-h-0 flex-col overflow-hidden/);
  assert.match(shell, /style=\{\{ height: viewportHeight \?/);
  assert.match(shell, /: '100dvh' \}\}/);
  assert.match(shell, /md:overflow-y-auto md:overscroll-contain md:touch-pan-y/);
  assert.match(shell, /min-h-0 min-w-0 overflow-y-auto overscroll-contain touch-pan-y/);
  assert.match(shell, /grid-rows-\[auto_minmax\(0,1fr\)\]/);
});
