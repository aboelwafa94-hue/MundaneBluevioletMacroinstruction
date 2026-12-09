import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const toolbar = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('toolbar theme default is auto; saved light/dark stay; unknown becomes auto', () => {
  assert.match(toolbar, /autoClose: true, theme: 'auto'/);
  assert.match(toolbar, /value\?\.theme === 'light' \? 'light' : value\?\.theme === 'dark' \? 'dark' : 'auto'/);
});

test('settings offers auto, light and dark; workspace resolves auto to the app theme without persisting it', () => {
  assert.match(settings, /value: 'auto', label[^}]*\}, \{ value: 'light'[^}]*\}, \{ value: 'dark'/);
  assert.match(workspace, /resolveToolbarPresentationTheme\(toolbarPresentation, appThemeMode\)/);
  assert.match(workspace, /next\.theme === resolvedToolbarPresentation\.theme \? toolbarPresentation\.theme : next\.theme/);
});
