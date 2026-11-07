import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '..');

test('workspace exposes the unified settings center on desktop and narrow screens', async () => {
  const source = await readFile(resolve(appRoot, 'pages/workspace.tsx'), 'utf8');
  assert.match(source, /<IconBtn testId="button-open-unified-settings" label=\{t\('إعدادات التطبيق', 'App settings'\)\} onClick=\{\(\) => goSettings\('general'\)\}/);
  assert.match(source, /data-testid="menu-open-settings-center" onSelect=\{\(\) => goSettings\('general'\)\}/);
  assert.match(source, /overflowActionItems\.length > 0 \|\| toolbarViewportWidth < 640 \|\| layer === 'board'/);
  assert.match(source, /<IconBtn testId="button-open-page-settings" label=\{t\('إعدادات الصفحة', 'Page settings'\)\}/);
  assert.match(source, /data-testid="button-customize-main-toolbar"/);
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
  assert.match(source, /data-testid="button-open-settings"[^>]*>[\s\S]*الإعدادات/);
  assert.match(source, /data-testid="button-settings-mobile" aria-label=\{t\('الإعدادات', 'Settings'\)\}/);
});
