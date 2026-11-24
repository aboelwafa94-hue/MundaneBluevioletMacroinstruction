import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '..');

test('workspace groups page, app, and toolbar settings under one labeled menu', async () => {
  const source = await readFile(resolve(appRoot, 'pages/workspace.tsx'), 'utf8');
  const menu = await readFile(resolve(appRoot, 'components/workspace-settings-menu.tsx'), 'utf8');
  assert.equal((source.match(/<WorkspaceSettingsMenu/g) ?? []).length, 2);
  assert.match(source, /triggerTestId="button-open-workspace-settings"/);
  assert.match(source, /pageSettingsTestId="button-open-page-settings"/);
  assert.match(source, /onPageSettings=\{\(\) => setPageSettingsOpen\(true\)\}/);
  assert.match(source, /onAppSettings=\{\(\) => goSettings\('general'\)\}/);
  assert.match(source, /onToolbarSettings=\{\(\) => setMainToolbarCustomizeOpen\(true\)\}/);
  assert.match(source, /overflowActionItems\.length > 0 \|\| toolbarViewportWidth < 640 \|\| layer === 'board'/);
  assert.match(menu, /<FileText aria-hidden="true"/);
  assert.match(menu, /<Settings2 aria-hidden="true"/);
  assert.match(menu, /<PanelTop aria-hidden="true"/);
  assert.match(menu, /data-testid=\{pageSettingsTestId\}/);
  assert.match(menu, /data-testid="button-open-unified-settings"/);
  assert.match(menu, /data-testid="button-customize-main-toolbar"/);
  assert.match(source, /pageSettingsLabel=\{t\('إعدادات الصفحة الحالية', 'Current page settings'\)\}/);
  assert.match(source, /toolbarSettingsLabel=\{t\('ترتيب أزرار شريط التحكم', 'Arrange toolbar buttons'\)\}/);
  assert.doesNotMatch(source, /menu-open-settings-center|menu-open-page-settings/);
});

test('quick controls open the general settings center while retaining focused shortcuts', async () => {
  const source = await readFile(resolve(appRoot, 'components/quick-control-center.tsx'), 'utf8');
  assert.match(source, /data-testid="quick-open-settings-center" onClick=\{\(\) => onOpenSettings\('general'\)\}/);
  assert.match(source, /كل إعدادات التطبيق/);
  assert.match(source, /onOpenSettings\('tact'\)/);
  assert.match(source, /onOpenSettings\('shortcuts'\)/);
  assert.match(source, /quick-toolbar-opacity/);
});

test('home desktop and mobile settings controls open the same center accessibly', async () => {
  const source = await readFile(resolve(appRoot, 'pages/library.tsx'), 'utf8');
  const route = /navigate\('\/settings\?section=general&from=%2F'\)/g;
  assert.equal([...source.matchAll(route)].length, 2);
  assert.match(source, /<SidebarAction testId="button-open-settings"[^>]*ar="الإعدادات"[^>]*onClick=\{\(\) => navigate\('\/settings\?section=general&from=%2F'\)\}/);
  assert.match(source, /data-testid="button-settings-mobile" aria-label=\{t\('الإعدادات', 'Settings'\)\}/);
});
