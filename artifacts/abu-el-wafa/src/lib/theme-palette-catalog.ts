import { hexToHslChannels, readableForeground } from './theme-appearance';

export type ThemePaletteCategory = 'modern' | 'special' | 'calculator';
export type ThemePaletteMode = 'light' | 'dark';
export type ThemePaletteColors = readonly [string, string, string, string, string, string];

export interface ThemePaletteRecord {
  id: string;
  nameAr: string;
  nameEn: string;
  nameIsCropped?: boolean;
  category: ThemePaletteCategory;
  colors: ThemePaletteColors;
  mode: ThemePaletteMode;
  isCustom?: boolean;
}

type PaletteSeed = readonly [name: string, category: ThemePaletteCategory, colors: ThemePaletteColors];

// The six colors in each tuple are sampled from the original palette bars in the supplied screenshots.
// The two cropped labels are intentionally preserved as shown; their missing text is not guessed.
const PALETTE_SEEDS: readonly PaletteSeed[] = [
  ['Modern Classic', 'modern', ['#111111', '#eaf0e2', '#2d2d30', '#252f3d', '#dc2626', '#61cc70']],
  ['Midnight', 'modern', ['#0b1020', '#dce8e0', '#1e2a45', '#16203a', '#f0576b', '#4ade80']],
  ['Paper', 'modern', ['#f4f1ea', '#fffdf7', '#3e3a33', '#6b6459', '#b4462f', '#2f7d4f']],
  ['OLED', 'modern', ['#000000', '#061008', '#101418', '#0b0f14', '#ff5a5a', '#22d3ee']],
  ['Amber Lab', 'modern', ['#17130e', '#2a1d08', '#2a2118', '#1e1811', '#e4572e', '#7fb800']],
  ['Clay', 'modern', ['#e8e2da', '#f2eee6', '#8a7f70', '#6e6459', '#c0603f', '#5e8c61']],
  ['Aurora', 'modern', ['#141033', '#e8ecff', '#6366f1', '#8b5cf6', '#f43f5e', '#22d3ee']],
  ['Graphite', 'modern', ['#1c1c1e', '#dcdcd4', '#3a3a3c', '#2c2c2e', '#e5533d', '#f5a623']],
  ['Sakura', 'modern', ['#fdf2f4', '#fffbfc', '#f5d0da', '#ebb9c8', '#e8909c', '#a8d5b5']],
  ['Forest', 'modern', ['#14231a', '#e8f0dc', '#24402c', '#1b3122', '#c4553d', '#6fbf73']],
  ['Candy', 'modern', ['#fff6e5', '#ffffff', '#ffd93d', '#6bcb77', '#ff6b6b', '#4d96ff']],
  ['Nord', 'modern', ['#2e3440', '#d8dee9', '#3b4252', '#434c5e', '#bf616a', '#a3be8c']],
  ['Synthwave', 'modern', ['#0b0417', '#170a2b', '#ff2e97', '#7a2ff2', '#ff3864', '#00f0ff']],
  ['Slate Carve', 'modern', ['#3a3f44', '#c8cdc4', '#4a5158', '#33383d', '#b5544a', '#6fa36f']],
  ['Vintage', 'modern', ['#c9bfa8', '#2b1b14', '#e0d8c4', '#a89880', '#b5433a', '#6e5c44']],
  ['Dracula', 'modern', ['#21222c', '#1e1f29', '#44475a', '#343746', '#ff5555', '#50fa7b']],
  ['Solarized', 'modern', ['#002b36', '#073642', '#073642', '#00212b', '#dc322f', '#859900']],
  ['Latte', 'modern', ['#eff1f5', '#ffffff', '#dce0e8', '#ccd0da', '#c4102f', '#356e22']],
  ['Ocean', 'modern', ['#0a1e2b', '#dde9e3', '#14384a', '#0e2a3a', '#e4572e', '#17bebb']],
  ['Rose Gold', 'modern', ['#2a2226', '#ede0dc', '#4a3a3e', '#3a2e32', '#c1666b', '#e8b4a0']],
  ['Mint Cream', 'modern', ['#f2f7f4', '#ffffff', '#dcede4', '#c9e2d5', '#c4442a', '#1b6f63']],
  ['Carbon', 'modern', ['#0d0f12', '#d6ddd8', '#1a1e24', '#14181d', '#e5484d', '#3dd68c']],
  ['Blueprint', 'modern', ['#0a2540', '#0e3355', '#7fd4ff', '#4fa8d8', '#ff7b72', '#6ee7a8']],
  ['Classroom', 'modern', ['#3a362f', '#c9cfb9', '#dcd7ca', '#b3aea4', '#d98b5f', '#8faea6']],
  ['Lilac Milk', 'modern', ['#e3cefe', '#fbf9ff', '#f9f5ff', '#c6b2ed', '#eda6c1', '#fadd96']],
  ['Peach Soda', 'modern', ['#ffd1b9', '#fffbf8', '#fef5ed', '#f4af8b', '#f59693', '#93d5f5']],
  ['Night Candy', 'modern', ['#1f0e24', '#f6e9f9', '#d2bff8', '#412e52', '#e791c2', '#a8f2c1']],
  ['Tet Red', 'modern', ['#871a1e', '#fff3d6', '#b0272d', '#601115', '#f29cb0', '#f2c14e']],
  ['Tet Gold', 'modern', ['#fff4d1', '#fffcf2', '#fbd670', '#f3bd47', '#3a1a12', '#ba1c26']],
  ['Lacquer', 'modern', ['#18120c', '#f0e8d5', '#382e24', '#2d241c', '#b03d29', '#d8b04c']],

  ['Clear Grape', 'special', ['#512f97', '#ede7fa', '#6c4ac4', '#3b2277', '#cf1f75', '#8ff2f5']],
  ['Clear Teal', 'special', ['#00535b', '#e3f6f4', '#007a85', '#003d45', '#c23f0c', '#c8f24a']],
  ['Voltage', 'special', ['#0a0a0c', '#14141b', '#24242b', '#32323b', '#ff2a6d', '#19e6ff']],
  ['Walnut', 'special', ['#573720', '#f4ead7', '#775132', '#362418', '#a82f22', '#e3af62']],
  ['Matcha', 'special', ['#b1c391', '#f8f7ee', '#f4f1e0', '#d8e1c0', '#f6b294', '#709b4a']],
  ['E-Paper', 'special', ['#dad9d4', '#edece7', '#f6f5f1', '#c8c6c0', '#5f5e5a', '#1a1a1a']],
  ['Max Contrast', 'special', ['#000000', '#ffffff', '#242424', '#3a3a3a', '#ffdd00', '#e6e6e6']],
  ['Phosphor Green', 'special', ['#07100a', '#c9f7ba', '#102718', '#173a22', '#2c5b2e', '#8eea63']],
  ['VFD Cyan', 'special', ['#071416', '#bceff0', '#10363a', '#0c2a2e', '#9e4252', '#55dde0']],
  ['Electroluminescen...', 'special', ['#0a1022', '#b8ceff', '#16254a', '#101d3c', '#bc4d76', '#6e9fff']],
  ['Infrared Red', 'special', ['#160807', '#2a0606', '#2a1010', '#351414', '#a42d22', '#ff6b35']],
  ['Cobalt Porcelain', 'special', ['#f0eee7', '#dce7e1', '#f8f7f2', '#d8e1e8', '#b54a3a', '#1e5aa8']],
  ['Bakelite', 'special', ['#2b1c14', '#c7d4b8', '#51382a', '#3d2a20', '#8d3d25', '#c9943c']],
  ['Oxidized Copper', 'special', ['#173e3a', '#d5e6d4', '#315b53', '#254b45', '#9b4e35', '#c97a45']],
  ['Frosted Aluminum', 'special', ['#d8dee1', '#e8f2ec', '#f0f3f4', '#aebbc2', '#b95045', '#4d8fa8']],
  ['Safety Orange', 'special', ['#1c2022', '#d7e3d8', '#2b3134', '#353d40', '#ff6a00', '#ffc145']],
  ['Surveyor Yellow', 'special', ['#1d2327', '#dce5d5', '#30383c', '#242a2e', '#f4c430', '#7cc0d8']],
  ['Medical Teal', 'special', ['#e8f2f0', '#d4f2e7', '#f8fcfb', '#bedad4', '#c85c62', '#2f8f83']],
  ['Accessible Blue / ...', 'special', ['#101b2d', '#e8f1fa', '#1d3557', '#27496d', '#e76f00', '#3a86ff']],
  ['Drafting Ivory', 'special', ['#e7e5dd', '#d9e6d8', '#f7f5ed', '#cbd0c8', '#94363a', '#1f6871']],
  ['Signal Vermilion', 'special', ['#372c2a', '#d7e1cf', '#52413d', '#443634', '#c7442b', '#f4a340']],
  ['Monocoque Black', 'special', ['#08090a', '#c4d2ca', '#202326', '#16191b', '#92343d', '#a3d65c']],
  ['Titanium Blue', 'special', ['#aab2b8', '#dde9e4', '#e1e5e7', '#89969e', '#873731', '#225f7a']],
  ['Obsidian Violet', 'special', ['#100d17', '#d8d6e5', '#292137', '#211a2c', '#873653', '#6843ac']],
  ['Field Olive', 'special', ['#20251e', '#d3ddc6', '#3b4335', '#30362b', '#934128', '#d2b04c']],
  ['Workshop Cobalt', 'special', ['#173457', '#d9e5dc', '#244b74', '#1d3f63', '#af3925', '#f2c14e']],
  ['Machine Nickel', 'special', ['#6d7478', '#dae4d9', '#c9ced0', '#9aa2a6', '#75332c', '#b67420']],
  ['Mineral Sand', 'special', ['#d8cdbd', '#dce5d7', '#f2ece2', '#bdaf9e', '#923b34', '#29665e']],
  ['Walnut Sage', 'special', ['#4c2f22', '#c9d9b8', '#6b4633', '#3e2c24', '#963a29', '#a8c47a']],
  ['Copper Trace', 'special', ['#0e302c', '#cde0ce', '#1e4b45', '#143e39', '#873b2e', '#d1874c']],

  ['Contour Moss', 'calculator', ['#233a2c', '#d4dfcc', '#668d70', '#557a60', '#8f3d2c', '#a8cb68']],
  ['Polar Opal', 'calculator', ['#d5d9e8', '#e8efe8', '#f4f6fa', '#bbc4dc', '#943b5b', '#4b63a7']],
  ['Champagne Noir', 'calculator', ['#0f1113', '#dce5e2', '#3a3c3f', '#292b2f', '#a15542', '#d4c09d']],
  ['Cobalt Classic', 'calculator', ['#181715', '#d5e4dd', '#ece9e1', '#32312f', '#365692', '#365692']],
  ['Titanium Copper', 'calculator', ['#383531', '#e4e1d7', '#272624', '#1f1d1b', '#9d5633', '#dbae5f']],
  ['Indigo Charcoal', 'calculator', ['#111219', '#e1e6f3', '#363945', '#282a35', '#474d6e', '#3b5ae0']],
  ['Porcelain Blue', 'calculator', ['#e5e2db', '#c6d8cd', '#fefdfc', '#c7c4be', '#a5bcde', '#304e86']],
  ['fx 991es', 'calculator', ['#2b2b2b', '#d2e3e4', '#60605d', '#404040', '#97ba4f', '#60605d']],
  ['fx 991ex', 'calculator', ['#141414', '#d3dad2', '#f4f4f4', '#2b2b2e', '#2d57b8', '#f4f4f4']],
  ['fx 991cw', 'calculator', ['#0e0e0e', '#d9eae1', '#505458', '#555b61', '#3b4244', '#3b4244']],
  ['fx 991ex blue', 'calculator', ['#9faebe', '#cad9ce', '#f2f6fb', '#455d76', '#fad4ba', '#455d76']],
  ['fx 991ex pink', 'calculator', ['#ccb1b7', '#d4e1da', '#fdf4f6', '#874f65', '#f3dec1', '#874f65']],
  ['fx 570vn', 'calculator', ['#c2c4c9', '#dae6da', '#f6f7f9', '#3a3b3f', '#f49855', '#3a3b3f']],
  ['36x pro', 'calculator', ['#23282c', '#ced8ca', '#71808a', '#2b3033', '#2b3033', '#96a0a2']],
  ['30x iis', 'calculator', ['#263539', '#9ba49a', '#8b8c82', '#33454a', '#33454a', '#33454a']],
  ['84 ce', 'calculator', ['#1c1c1c', '#fafafa', '#c9cacc', '#1c1c1c', '#c9cacc', '#1c1c1c']],
  ['w 516', 'calculator', ['#221f1b', '#abbaad', '#2e2a26', '#2e2a26', '#2e2a26', '#2e2a26']],
  ['35s', 'calculator', ['#28282b', '#c0e7c8', '#302f34', '#302f34', '#302f34', '#302f34']],
  ['f 789', 'calculator', ['#c4c8c6', '#e7e7e1', '#d2d8d5', '#5c6662', '#c7cdc9', '#a97c39']],
  ['fx 82cw', 'calculator', ['#252525', '#cfe6db', '#c3c3c3', '#c6c6c6', '#c2c2c2', '#c5c5c5']],
  ['fx 991cw pink', 'calculator', ['#e1babf', '#cfe6db', '#fff8f9', '#fff8f9', '#fff8f9', '#fff8f9']],
  ['fx 350cw', 'calculator', ['#c9c9c9', '#cfe6db', '#fafafa', '#fafafa', '#fafafa', '#fafafa']],
  ['fx 880btg white', 'calculator', ['#c6c9cd', '#cfe6db', '#f8fafd', '#f8fafd', '#f8fafd', '#f8fafd']],
  ['fx 92 college', 'calculator', ['#8cb8ab', '#d3e8db', '#f6fbf9', '#f6fbf9', '#f6fbf9', '#f6fbf9']],
  ['fx 880btg blue', 'calculator', ['#0b91ba', '#cfe6da', '#f3f8fa', '#f3f8fa', '#f3f8fa', '#f3f8fa']],
  ['fx 880btg grey', 'calculator', ['#9b9595', '#cfe6da', '#fcf9f9', '#fcf9f9', '#fcf9f9', '#fcf9f9']],
  ['fx 83gt cw grey', 'calculator', ['#c4bcb4', '#cfe6db', '#fcfaf7', '#fcfaf7', '#fcfaf7', '#fcfaf7']],
  ['fx 85gt cw blue', 'calculator', ['#9eb6c3', '#cfe6db', '#f6fbfe', '#f6fbfe', '#f6fbfe', '#f6fbfe']],
  ['fx 82nl', 'calculator', ['#4e8eb4', '#d5e5da', '#f3f7fa', '#f3f7fa', '#f3f7fa', '#f3f7fa']],
  ['fx 991sp cw', 'calculator', ['#cac8ca', '#d0e6da', '#fbf9fb', '#fbf9fb', '#fbf9fb', '#fbf9fb']],
  ['fx 115es', 'calculator', ['#e0e0df', '#cfe3e4', '#b9b8bc', '#e2e0de', '#b8d65e', '#b9b8bc']],
  ['fx 82es a', 'calculator', ['#24242c', '#cfe3e4', '#24262d', '#524e55', '#e0884c', '#24262d']],
  ['fx 82la blue', 'calculator', ['#364799', '#cfe3e4', '#eef0f6', '#232a6a', '#b7d15d', '#232a6a']],
  ['fx 82la pink', 'calculator', ['#ab3d73', '#cfe3e4', '#f5eef1', '#7e1350', '#bad364', '#7e1350']],
  ['fx 82ex', 'calculator', ['#565554', '#d5e5da', '#393939', '#404041', '#d5aa4c', '#393939']],
  ['fx 82lax blue', 'calculator', ['#475cc9', '#d5e5da', '#f4f7fe', '#232d7a', '#e3c758', '#232d7a']],
  ['fx 82lax pink', 'calculator', ['#b73884', '#d5e5da', '#fef4f8', '#71104a', '#eacf65', '#71104a']],
];

export function themePaletteMode(background: string): ThemePaletteMode {
  const hex = background.replace('#', '');
  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  ));
  const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  return luminance >= 0.45 ? 'light' : 'dark';
}

function paletteId(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const THEME_PALETTE_CATALOG: readonly ThemePaletteRecord[] = PALETTE_SEEDS.map(([name, category, colors]) => ({
  id: paletteId(name),
  nameAr: name,
  nameEn: name,
  nameIsCropped: name.includes('...'),
  category,
  colors,
  mode: themePaletteMode(colors[0]),
}));

export const THEME_PALETTE_COUNTS = {
  modern: THEME_PALETTE_CATALOG.filter((palette) => palette.category === 'modern').length,
  special: THEME_PALETTE_CATALOG.filter((palette) => palette.category === 'special').length,
  calculator: THEME_PALETTE_CATALOG.filter((palette) => palette.category === 'calculator').length,
  total: THEME_PALETTE_CATALOG.length,
} as const;

export function findThemePalette(
  id: string | null | undefined,
  customPalettes: readonly ThemePaletteRecord[] = [],
): ThemePaletteRecord | undefined {
  if (!id) return undefined;
  return customPalettes.find((palette) => palette.id === id) ?? THEME_PALETTE_CATALOG.find((palette) => palette.id === id);
}

export function resolveThemePaletteId(selectedId: string | null, previewId: string | null): string | null {
  return previewId ?? selectedId;
}

export function resolveThemePaletteRecord(
  selectedId: string | null,
  previewId: string | null,
  customPalettes: readonly ThemePaletteRecord[],
  appliedSnapshot: ThemePaletteRecord | null,
): ThemePaletteRecord | undefined {
  if (previewId) return findThemePalette(previewId, customPalettes);
  if (selectedId && appliedSnapshot?.id === selectedId) return appliedSnapshot;
  return findThemePalette(selectedId, customPalettes);
}

export function toggleThemePaletteFavoriteIds(current: readonly string[], id: string): string[] {
  return current.includes(id)
    ? current.filter((favoriteId) => favoriteId !== id)
    : [...new Set([...current, id])];
}

export function themePaletteCssVariables(colors: ThemePaletteColors): Record<string, string> {
  const [background, surface, primary, secondary, accent, ring] = colors;
  const backgroundForeground = readableForeground(background);
  const surfaceForeground = readableForeground(surface);
  const primaryForeground = readableForeground(primary);
  const secondaryForeground = readableForeground(secondary);
  const accentForeground = readableForeground(accent);
  const hsl = hexToHslChannels;

  return {
    '--aew-palette-page-foreground': hsl(backgroundForeground),
    '--background': hsl(background),
    '--foreground': hsl(backgroundForeground),
    '--border': hsl(ring),
    '--input': hsl(ring),
    '--card': hsl(surface),
    '--card-foreground': hsl(surfaceForeground),
    '--card-border': hsl(ring),
    '--sidebar': hsl(surface),
    '--sidebar-foreground': hsl(surfaceForeground),
    '--sidebar-border': hsl(ring),
    '--sidebar-primary': hsl(primary),
    '--sidebar-primary-foreground': hsl(primaryForeground),
    '--sidebar-accent': hsl(secondary),
    '--sidebar-accent-foreground': hsl(secondaryForeground),
    '--sidebar-ring': hsl(ring),
    '--popover': hsl(surface),
    '--popover-foreground': hsl(surfaceForeground),
    '--popover-border': hsl(ring),
    '--primary': hsl(primary),
    '--primary-foreground': hsl(primaryForeground),
    '--secondary': hsl(secondary),
    '--secondary-foreground': hsl(secondaryForeground),
    '--muted': hsl(secondary),
    '--muted-foreground': hsl(secondaryForeground),
    '--accent': hsl(accent),
    '--accent-foreground': hsl(accentForeground),
    '--ring': hsl(ring),
    '--chart-1': hsl(primary),
    '--chart-2': hsl(accent),
    '--chart-3': hsl(secondary),
    '--chart-4': hsl(ring),
    '--chart-5': hsl(background),
    '--gold': hsl(accent),
    '--petrol': hsl(primary),
    '--primary-border': `hsl(${hsl(primary)})`,
    '--secondary-border': `hsl(${hsl(ring)})`,
    '--muted-border': `hsl(${hsl(ring)})`,
    '--sidebar-primary-border': `hsl(${hsl(primary)})`,
    '--sidebar-accent-border': `hsl(${hsl(ring)})`,
    '--accent-border': `hsl(${hsl(accent)})`,
  };
}

export const THEME_PALETTE_CSS_VARIABLE_NAMES = Object.keys(
  themePaletteCssVariables(THEME_PALETTE_CATALOG[0].colors),
);

export function normalizeCustomThemePalettes(value: unknown): ThemePaletteRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): ThemePaletteRecord[] => {
    if (!entry || typeof entry !== 'object') return [];
    const candidate = entry as Partial<ThemePaletteRecord>;
    if (
      typeof candidate.id !== 'string'
      || !candidate.id.startsWith('custom-')
      || typeof candidate.nameAr !== 'string'
      || typeof candidate.nameEn !== 'string'
      || !Array.isArray(candidate.colors)
      || candidate.colors.length !== 6
      || candidate.colors.some((color) => typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))
    ) return [];
    const colors = candidate.colors.map((color) => color.toLowerCase()) as unknown as ThemePaletteColors;
    return [{
      id: candidate.id,
      nameAr: candidate.nameAr.slice(0, 48),
      nameEn: candidate.nameEn.slice(0, 48),
      category: 'modern',
      colors,
      mode: themePaletteMode(colors[0]),
      isCustom: true,
    }];
  }).slice(0, 100);
}

export function themePaletteCalculatorCssVariables(colors: ThemePaletteColors): Record<string, string> {
  const [paper, lcd, functionFace, controlFace, accent, edge] = colors;
  const lcdText = readableForeground(lcd);
  const functionText = readableForeground(functionFace);
  const controlText = readableForeground(controlFace);
  const accentText = readableForeground(accent);
  const edgeText = readableForeground(edge);
  return {
    '--calc-paper': paper,
    '--calc-paper-edge': edge,
    '--calc-ink': readableForeground(paper),
    '--calc-muted': lcdText,
    '--calc-charcoal': functionFace,
    '--calc-charcoal-hi': controlFace,
    '--calc-lcd': lcd,
    '--calc-gold': edge,
    '--calc-red': accent,
    '--calc-petrol': functionFace,
    '--calc-petrol-dark': controlFace,
    '--calc-key-border': edge,
    '--calc-key-face': lcd,
    '--calc-key-low': functionFace,
    '--calc-theme-header': lcd,
    '--calc-theme-display-edge': edge,
    '--calc-theme-display-ink': lcdText,
    '--calc-theme-function-top': functionFace,
    '--calc-theme-function-bottom': controlFace,
    '--calc-theme-function-ink': functionText,
    '--calc-theme-number-top': lcd,
    '--calc-theme-number-bottom': lcd,
    '--calc-theme-number-ink': lcdText,
    '--calc-theme-equal-top': accent,
    '--calc-theme-equal-bottom': accent,
    '--calc-theme-equal-ink': accentText,
    '--calc-theme-clear-top': edge,
    '--calc-theme-clear-bottom': edge,
    '--calc-theme-clear-ink': edgeText,
    '--calc-theme-control-bg': controlFace,
    '--calc-theme-control-ink': controlText,
    '--calc-theme-dark-control-top': functionFace,
    '--calc-theme-dark-control-bottom': functionFace,
    '--calc-theme-dark-control-ink': functionText,
    '--calc-theme-shift-bg': edge,
    '--calc-theme-shift-ink': edgeText,
    '--calc-theme-shift-active': accent,
    '--calc-theme-shift-active-ink': accentText,
    '--calc-theme-alpha-bg': functionFace,
    '--calc-theme-alpha-ink': functionText,
    '--calc-theme-alpha-active': accent,
    '--calc-theme-panel-bg': controlFace,
    '--calc-theme-panel-ink': controlText,
    '--calc-theme-panel-button': controlFace,
    '--calc-theme-panel-hover': controlFace,
  };
}

