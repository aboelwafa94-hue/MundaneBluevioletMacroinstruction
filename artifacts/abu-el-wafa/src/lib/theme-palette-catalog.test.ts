import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  findThemePalette,
  normalizeCustomThemePalettes,
  resolveThemePaletteRecord,
  resolveThemePaletteId,
  THEME_PALETTE_CATALOG,
  THEME_PALETTE_COUNTS,
  themePaletteCalculatorCssVariables,
  themePaletteCssVariables,
  themePaletteMode,
  toggleThemePaletteFavoriteIds,
} from './theme-palette-catalog';
import { hexToHslChannels, readableForeground } from './theme-appearance';
import { readJSON, writeJSON } from './settings';

function luminance(color: string) {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  ));
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrastRatio(first: string, second: string) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function blend(foreground: string, background: string, opacity: number) {
  return `#${[1, 3, 5].map((offset) => {
    const front = Number.parseInt(foreground.slice(offset, offset + 2), 16);
    const back = Number.parseInt(background.slice(offset, offset + 2), 16);
    return Math.round(front * opacity + back * (1 - opacity)).toString(16).padStart(2, '0');
  }).join('')}`;
}

test('the supplied palette gallery includes every source palette exactly once', () => {
  assert.deepEqual(THEME_PALETTE_COUNTS, { modern: 30, special: 30, calculator: 37, total: 97 });
  assert.equal(new Set(THEME_PALETTE_CATALOG.map((palette) => palette.id)).size, 97);
  for (const palette of THEME_PALETTE_CATALOG) {
    assert.equal(palette.colors.length, 6, `${palette.nameEn} has six sampled swatches`);
    for (const color of palette.colors) assert.match(color, /^#[0-9a-f]{6}$/);
    assert.equal(palette.mode, themePaletteMode(palette.colors[0]));
  }
  assert.equal(findThemePalette('electroluminescen')?.nameEn, 'Electroluminescen...');
  assert.equal(findThemePalette('accessible-blue')?.nameEn, 'Accessible Blue / ...');
});

test('palette role colors always receive readable foregrounds', () => {
  for (const palette of THEME_PALETTE_CATALOG) {
    const foregrounds = [
      [palette.colors[0], readableForeground(palette.colors[0])],
      [palette.colors[1], readableForeground(palette.colors[1])],
      [palette.colors[2], readableForeground(palette.colors[2])],
      [palette.colors[3], readableForeground(palette.colors[3])],
      [palette.colors[4], readableForeground(palette.colors[4])],
    ];
    for (const [background, foreground] of foregrounds) {
      assert.ok(
        contrastRatio(background, foreground) >= 4.5,
        `${palette.nameEn} has readable text on ${background}`,
      );
    }
    const variables = themePaletteCssVariables(palette.colors);
    const foregroundRoles: Array<[string, number]> = [
      ['--aew-palette-page-foreground', 0],
      ['--foreground', 0],
      ['--card-foreground', 1],
      ['--sidebar-foreground', 1],
      ['--popover-foreground', 1],
      ['--primary-foreground', 2],
      ['--secondary-foreground', 3],
      ['--muted-foreground', 3],
      ['--accent-foreground', 4],
    ];
    for (const [token, colorIndex] of foregroundRoles) {
      const color = palette.colors[colorIndex];
      const foreground = readableForeground(color);
      assert.equal(variables[token], hexToHslChannels(foreground), `${palette.nameEn} ${token} pairs with its surface`);
      assert.ok(contrastRatio(color, foreground) >= 4.5, `${palette.nameEn} ${token} meets WCAG AA`);
    }
    assert.equal(variables['--paper'], undefined, 'the app palette must not recolor whiteboard paper');
    assert.equal(variables['--ink'], undefined, 'the app palette must not recolor document ink');
    assert.equal(variables['--aew-app-wallpaper'], undefined, 'the app palette must not overwrite wallpaper assets');
  }
});

test('palette mode binds text to the surface it appears on', async () => {
  const [styles, settingsShell, gallery, settingsPage] = await Promise.all([
    readFile(new URL('../index.css', import.meta.url), 'utf8'),
    readFile(new URL('../components/settings-center-shell.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/theme-palette-gallery.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(styles, /:root\[data-aew-palette\] \[class~="bg-card"\],[\s\S]*?--foreground: var\(--card-foreground\)/);
  assert.match(styles, /:root\[data-aew-palette\] \[class~="bg-sidebar"\][\s\S]*?--foreground: var\(--sidebar-foreground\)/);
  assert.match(styles, /:root\[data-aew-palette\] :is\([\s\S]*?\[class~="bg-card\/50"\][\s\S]*?background-color: hsl\(var\(--card\) \/ \.8\) !important/);
  assert.match(settingsShell, /bg-sidebar text-sidebar-foreground/);
  assert.match(gallery, /bg-card p-3 text-card-foreground/);
  assert.match(settingsPage, /bg-card\/70 p-4 text-card-foreground/);
});

test('translucent palette cards retain readable text on light and dark backdrops', () => {
  for (const palette of THEME_PALETTE_CATALOG) {
    const foreground = readableForeground(palette.colors[1]);
    for (const backdrop of ['#000000', '#ffffff']) {
      const compositedCard = blend(palette.colors[1], backdrop, 0.8);
      assert.ok(
        contrastRatio(compositedCard, foreground) >= 4.5,
        `${palette.nameEn} keeps AA contrast over ${backdrop}`,
      );
    }
  }
});

test('calculator palette styles use source swatches and preserve contrast', () => {
  for (const palette of THEME_PALETTE_CATALOG) {
    const variables = themePaletteCalculatorCssVariables(palette.colors);
    assert.equal(variables['--calc-paper'], palette.colors[0]);
    assert.equal(variables['--calc-lcd'], palette.colors[1]);
    assert.equal(variables['--calc-theme-function-top'], palette.colors[2]);
    assert.equal(variables['--calc-theme-control-bg'], palette.colors[3]);
    assert.equal(variables['--calc-theme-equal-top'], palette.colors[4]);
    assert.equal(variables['--calc-paper-edge'], palette.colors[5]);
    assert.ok(contrastRatio(variables['--calc-lcd'], variables['--calc-theme-display-ink']) >= 4.5);
    assert.ok(contrastRatio(variables['--calc-theme-function-top'], variables['--calc-theme-function-ink']) >= 4.5);
    assert.ok(contrastRatio(variables['--calc-theme-control-bg'], variables['--calc-theme-control-ink']) >= 4.5);
    assert.ok(contrastRatio(variables['--calc-theme-equal-top'], variables['--calc-theme-equal-ink']) >= 4.5);
  }
});

test('custom palettes are validated and remain resolvable without altering the source catalog', () => {
  const custom = normalizeCustomThemePalettes([{
    id: 'custom-my-colors',
    nameAr: 'ألواني',
    nameEn: 'My Colors',
    colors: ['#111111', '#eeeeee', '#222222', '#333333', '#dd4444', '#55aa88'],
  }]);
  assert.equal(custom.length, 1);
  assert.equal(custom[0].isCustom, true);
  assert.equal(findThemePalette(custom[0].id, custom)?.nameEn, 'My Colors');
  assert.equal(normalizeCustomThemePalettes([{ id: 'custom-invalid', colors: ['red'] }]).length, 0);
  assert.equal(THEME_PALETTE_CATALOG.length, 97);
});

test('editing a saved custom palette does not replace the applied version until preview or apply', () => {
  const original = normalizeCustomThemePalettes([{
    id: 'custom-editable',
    nameAr: 'ألوان أصلية',
    nameEn: 'Original colors',
    colors: ['#111111', '#eeeeee', '#222222', '#333333', '#dd4444', '#55aa88'],
  }])[0]!;
  const edited = normalizeCustomThemePalettes([{
    ...original,
    nameAr: 'ألوان معدلة',
    nameEn: 'Edited colors',
    colors: ['#f4f1ea', '#fffdf7', '#3e3a33', '#6b6459', '#b4462f', '#2f7d4f'],
  }])[0]!;

  assert.equal(resolveThemePaletteRecord(original.id, null, [edited], original), original);
  assert.equal(resolveThemePaletteRecord(original.id, edited.id, [edited], original), edited);
  assert.equal(resolveThemePaletteRecord(edited.id, null, [edited], edited), edited);
  assert.equal(resolveThemePaletteRecord(null, null, [edited], original), undefined);
});

test('favorites, selected palettes, and custom palettes survive local settings storage', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  try {
    const preferences = {
      themePaletteId: 'paper',
      themePaletteFavoriteIds: ['paper', 'aurora'],
      customThemePalettes: [{
        id: 'custom-saved',
        nameAr: 'ألواني',
        nameEn: 'Saved palette',
        colors: ['#111111', '#eeeeee', '#222222', '#333333', '#dd4444', '#55aa88'],
      }],
      appliedThemePaletteSnapshot: {
        id: 'custom-saved',
        nameAr: 'ألواني',
        nameEn: 'Saved palette',
        colors: ['#111111', '#eeeeee', '#222222', '#333333', '#dd4444', '#55aa88'],
      },
    };
    writeJSON('aew:settings', preferences);
    assert.deepEqual(readJSON('aew:settings', {
      themePaletteId: null,
      themePaletteFavoriteIds: [],
      customThemePalettes: [],
      appliedThemePaletteSnapshot: null,
    }), preferences);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('preview is temporary, cancel returns to the selected palette, and favorites toggle cleanly', () => {
  assert.equal(resolveThemePaletteId('paper', 'aurora'), 'aurora');
  assert.equal(resolveThemePaletteId('paper', null), 'paper');
  assert.deepEqual(toggleThemePaletteFavoriteIds(['paper'], 'aurora'), ['paper', 'aurora']);
  assert.deepEqual(toggleThemePaletteFavoriteIds(['paper', 'aurora'], 'paper'), ['aurora']);
});
