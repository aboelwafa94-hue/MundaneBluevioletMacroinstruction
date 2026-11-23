import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('theme wallpapers stay viewport-anchored across route and page size changes', async () => {
  const [css, settings, workspace] = await Promise.all([
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
    readFile(resolve(appRoot, 'src/lib/settings.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8'),
  ]);
  const wallpaper = css.match(/:root\[data-aew-wallpaper-active="true"\] \.aew-app-wallpaper-surface::before\s*\{([^}]+)\}/s)?.[1] ?? '';
  const overlay = css.match(/:root\[data-aew-wallpaper-active="true"\] \.aew-app-wallpaper-surface::after\s*\{\s*position:\s*fixed;([^}]+)\}/s)?.[0] ?? '';
  const preview = css.match(/\.aew-wallpaper-preview::before\s*\{([^}]+)\}/s)?.[1] ?? '';

  assert.match(wallpaper, /position:\s*fixed/);
  assert.match(wallpaper, /inset:\s*-24px/);
  assert.match(wallpaper, /background-size:\s*var\(--aew-app-wallpaper-fit/);
  assert.match(wallpaper, /background-position:\s*var\(--aew-app-wallpaper-position/);
  assert.match(overlay, /position:\s*fixed/);
  assert.match(overlay, /inset:\s*0/);
  assert.doesNotMatch(preview, /position:\s*fixed/, 'the editor preview remains fitted to its own preview frame');

  assert.match(settings, /const wallpaper = s\.themeWallpaperAdjustments\[activeTheme\]/);
  assert.match(settings, /s\.themeWallpaperOverlay\[activeTheme\]/);
  assert.match(settings, /dark:\s*normalizeWallpaperAdjustments\(saved\.themeWallpaperAdjustments\?\.dark,\s*'dark'\)/);
  assert.match(settings, /light:\s*normalizeWallpaperAdjustments\(saved\.themeWallpaperAdjustments\?\.light,\s*'light'\)/);
  assert.doesNotMatch(workspace, /aew-app-wallpaper-surface/, 'PDF and whiteboard pages do not receive the app wallpaper layer');
});
