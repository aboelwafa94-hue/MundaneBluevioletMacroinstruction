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
  assert.match(css, /\.radial-closed-tool\s*\{[^}]*var\(--toolbar-surface-opacity,/s);
  assert.match(css, /\.radial-fixed-control\s*\{[^}]*var\(--toolbar-surface-opacity,/s);
  assert.match(toolbar, /data-testid="toolbar-collapsed-controls"/);
  assert.match(toolbar, /min-h-11 min-w-\[132px\]/);
  assert.match(toolbar, /touchTargets \? 'size-8' : 'size-6'/);
  assert.match(toolbar, /RADIAL_ICON_TINTS/);
  assert.match(toolbar, /data-testid="radial-current-color"/);
  assert.match(toolbar, /backgroundColor: activeRadialColor/);
  assert.match(toolbar, /disabled:opacity-75 disabled:pointer-events-none/);
});
