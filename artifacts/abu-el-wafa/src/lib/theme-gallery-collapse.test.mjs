import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const settingsPage = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');

test('the palette gallery collapses behind an accessible header without unmounting its controls', () => {
  assert.match(settingsPage, /collapsible = false, defaultExpanded = false/);
  assert.match(settingsPage, /aria-expanded=\{expanded\}/);
  assert.match(settingsPage, /aria-controls=\{contentId\}/);
  assert.match(settingsPage, /hidden=\{collapsible && !expanded\}/);
  assert.match(settingsPage, /<SettingCard id="theme-palette-gallery"[^>]*collapsible/);
  assert.match(settingsPage, /<ThemePaletteGallery[\s\S]*?\/>/);
  assert.equal((settingsPage.match(/<SettingCard[^>]*\bcollapsible\b/g) ?? []).length, 1);
});
