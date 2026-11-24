import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const settingsPage = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');

test('the palette gallery collapses behind an accessible header without unmounting its controls', () => {
  assert.match(settingsPage, /collapsible = false, defaultExpanded = false/);
  assert.match(settingsPage, /aria-expanded=\{expanded\}/);
  assert.match(settingsPage, /aria-controls=\{contentId\}/);
  assert.match(settingsPage, /hidden=\{collapsible && !expanded\}/);
  assert.match(settingsPage, /<SettingCard id="theme-palette-gallery"[^>]*collapsible[^>]*persistExpanded/);
  assert.match(settingsPage, /<ThemePaletteGallery[\s\S]*?\/>/);
  assert.equal((settingsPage.match(/<SettingCard[^>]*\bcollapsible\b/g) ?? []).length, 4);
});

test('theme colors, wallpapers, and startup branding collapse with persistent state summaries', () => {
  assert.match(settingsPage, /persistExpanded = false, collapsedSummary/);
  assert.match(settingsPage, /const expandedStorageKey = `aew:settings-card-expanded:\$\{id\}`/);
  assert.match(settingsPage, /writeJSON\(expandedStorageKey, next\)/);
  assert.match(settingsPage, /readJSON<boolean \| null>\(expandedStorageKey, null\)/);
  assert.match(settingsPage, /<SettingCard id="theme-colors"[^>]*collapsible[^>]*persistExpanded/);
  assert.match(settingsPage, /<SettingCard id="theme-colors"[^>]*collapsedSummary=\{themeColorSummary\}/);
  assert.match(settingsPage, /<SettingCard id="theme-wallpapers"[^>]*collapsedSummary=\{wallpaperSummary\}/);
  assert.match(settingsPage, /<SettingCard id="startup-branding"[^>]*collapsedSummary=\{startupSummary\}/);
  assert.match(settingsPage, /const startupDesignCustomized = JSON\.stringify\(settings\.startupSplashDesign\) !== JSON\.stringify\(startupDefaultDesign\)/);
  assert.match(settingsPage, /startupDesignCustomized \? t\('تصميم مخصص', 'Custom design'\)/);
});
