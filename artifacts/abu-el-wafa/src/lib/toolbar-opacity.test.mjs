import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

test('toolbar opacity changes surfaces only and leaves tool controls fully opaque', async () => {
  const [toolbar, dock, dockSettings, settings, css] = await Promise.all([
    readFile(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/smart-dock-frame.tsx', import.meta.url), 'utf8'),
    readFile(new URL('./smart-dock-settings.ts', import.meta.url), 'utf8'),
    readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../index.css', import.meta.url), 'utf8'),
  ]);

  assert.doesNotMatch(toolbar, /opacity:\s*p\.presentation\.opacity\s*\/\s*100/);
  assert.match(toolbar, /'--toolbar-surface-opacity':\s*p\.presentation\.opacity\s*\/\s*100/);
  assert.match(toolbar, /opacity:\s*Number\.isFinite\(value\?\.opacity\)\s*\?\s*Math\.max\(0,/);
  assert.match(dock, /--dock-alpha/);
  assert.match(dock, /background:\s*hsl\(219 39% 11% \/ var\(--dock-alpha\)\)/);
  assert.doesNotMatch(dock, /style=\{\{\s*opacity:/);
  assert.match(dockSettings, /opacity:.*Math\.max\(0,/);
  assert.match(settings, /testId="input-toolbar-opacity"[^>]*min=\{0\}/);
  assert.match(settings, /testId="range-smart-dock-opacity"[^>]*min=\{0\}/);
  assert.match(css, /\.toolbar-surface\s*\{[^}]*var\(--toolbar-surface-opacity,/s);
  assert.match(css, /\.radial-classic\s*\{[^}]*var\(--toolbar-surface-opacity,/s);
  assert.match(css, /\.radial-matepad-c-track[^}]*var\(--toolbar-surface-opacity,/s);
  assert.match(css, /\.radial-closed-half-arc path\s*\{[^}]*var\(--toolbar-surface-opacity,/s);
  assert.match(css, /\.radial-closed-center\s*\{[^}]*var\(--toolbar-surface-opacity,/s);
  assert.match(css, /\.radial-closed-tool\s*\{[^}]*background:\s*hsl\(0 0% 98% \/ \.97\)/s);
  assert.match(css, /\.radial-fixed-control\s*\{[^}]*background-color:\s*hsl\(0 0% 98% \/ \.97\)/s);
  assert.match(css, /\.radial-tool-button\s*\{[^}]*background:\s*hsl\(0 0% 98% \/ \.97\)/s);
  assert.match(css, /\.radial-tool-button\.radial-classic-tool\s*\{[^}]*background:\s*hsl\(0 0% 98% \/ \.97\)/s);
  assert.match(toolbar, /radialIconTint\(entry\.id, p\.presentation\.theme, true\)/);
  assert.match(toolbar, /data-testid="button-toolbar-expand"/);
  assert.match(toolbar, /data-selected-tool=\{selectedToolId\}/);
  assert.match(toolbar, /touchTargets \? 'size-8' : 'size-6'/);
  assert.match(toolbar, /RADIAL_ICON_TINTS/);
  assert.match(toolbar, /data-testid="radial-current-color"/);
  assert.match(toolbar, /backgroundColor: activeRadialColor/);
  assert.match(toolbar, /disabled:opacity-100 disabled:pointer-events-none/);
  assert.match(toolbar, /data-color-indicator=\{showColorIndicator \? 'true' : undefined\}/);
  assert.match(toolbar, /function radialEntryShowsColor/);
  assert.match(css, /\.radial-tool-button\[data-color-indicator="true"\]::after/);
  assert.match(css, /\.radial-current-color-swatch\s*\{[^}]*width:\s*18px/s);
  assert.match(css, /\.radial-c-tool-button\[data-active="true"\]\s*\{[^}]*0 0 0 1\.5px/s);
  assert.match(css, /\.radial-c-tool-button\s*\{[^}]*background:\s*hsl\(0 0% 98% \/ \.97\)/s);
  assert.match(css, /\.radial-closed-tool\s*\{[^}]*background:\s*hsl\(0 0% 98% \/ \.97\)/s);
  assert.doesNotMatch(css, /\.radial-scroll-track\s*\{/);
  assert.match(css, /\.radial-mode-write\s*\{[^}]*background:\s*hsl\(174 64% 34%\)/s);
  assert.match(css, /\.radial-mode-scroll\s*\{[^}]*background:\s*hsl\(218 24% 91%\)/s);
  assert.match(toolbar, /data-testid="radial-page-prev"[^]*size-8[^]*ChevronLeft className="size-5"/);
  assert.match(toolbar, /data-testid="radial-page-next"[^]*size-8[^]*ChevronRight className="size-5"/);
  assert.doesNotMatch(toolbar, /data-testid="radial-scroll-position"|radial-scroll-track/);
  assert.match(toolbar, /id: 'utility-menu', angle: 90,[\s\S]*?radialIconVisual\('more', <MoreHorizontal className="size-5"/);
  assert.match(toolbar, /const setSlotColor = \(index: number, color: string\) => \{[\s\S]*?next\[index\] = color;[\s\S]*?onColorsChange\(next\)/);
  assert.match(toolbar, /data-testid=\{`\$\{testPrefix\}-quick-color-edit-\$\{index \+ 1\}`\}/);
  assert.match(toolbar, /mateQuickColorEditSlotRef\.current = slotIndex/);
  assert.match(toolbar, /replaceQuickColorSlot\(p\.quickColors, quickColorEditSlot, color\)/);
  assert.match(toolbar, /This replaces quick color/);
});
