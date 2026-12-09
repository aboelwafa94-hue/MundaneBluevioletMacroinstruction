import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
test('toolbar and Smart Dock settings are one section with three tabs', () => {
  assert.match(src, /label: 'الشريط والأدوات'/);
  assert.ok(!/\{ id: 'toolbar-customize', label:/.test(src), 'no separate nav item');
  for (const t of ['layout', 'radial', 'dock']) assert.ok(src.includes(`toolbar-tab-`) && src.includes(`'${t}'`), t);
  assert.match(src, /toolbar-icon-style/);
  assert.match(src, /floatingBarIconStyle: style as .*radialIconStyle: style as/s);
  assert.ok(!src.includes('data-testid="button-manage-smart-dock"'), 'cross-link card removed');
  for (const id of ['smart-dock-docking', 'smart-dock-tools', 'closed-radial-items', 'toolbar-order', 'toolbar-layout']) assert.ok(src.includes(`id="${id}"`), id);
});
