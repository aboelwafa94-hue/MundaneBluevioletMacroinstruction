import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resolve } from 'node:path';

const appRoot = resolve(import.meta.dirname, '../..');

test('toolbar popovers define readable surfaces for both toolbar appearances', async () => {
  const css = await readFile(resolve(appRoot, 'src/index.css'), 'utf8');
  assert.match(css, /\.toolbar-popover-surface\[data-toolbar-theme="light"\]\s*\{[^}]*background:\s*hsl\(42 36% 99%/s);
  assert.match(css, /\.toolbar-popover-surface\[data-toolbar-theme="light"\]\s*\{[^}]*color:\s*hsl\(220 40% 14%\)/s);
  assert.match(css, /\.toolbar-popover-surface\[data-toolbar-theme="dark"\]\s*\{[^}]*background:\s*hsl\(219 40% 12%/s);
  assert.match(css, /\.toolbar-popover-surface\[data-toolbar-theme="dark"\]\s*\{[^}]*color:\s*hsl\(40 28% 91%\)/s);
  assert.match(css, /--secondary:\s*38 22% 91%/);
  assert.match(css, /--secondary:\s*218 32% 17%/);
});

test('toolbar active states stay distinct and popovers fit compact screens', async () => {
  const css = await readFile(resolve(appRoot, 'src/index.css'), 'utf8');
  assert.match(css, /\.toolbar-surface \.toolbar-action:is\(\[aria-pressed="true"\], \[aria-expanded="true"\]\)/);
  assert.match(css, /\.toolbar-surface \.toolbar-action:not\(\[aria-pressed="true"\]\):not\(\[aria-expanded="true"\]\):hover/);
  assert.match(css, /@media \(max-width:\s*520px\)[\s\S]*?\.drawing-options-panel/);
  assert.match(css, /\.toolbar-popover-surface \[data-testid="toolbar-popover-heading"\]/);
});

test('radial option panels are independent of the toolbar background opacity', async () => {
  const source = await readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8');
  assert.match(source, /style=\{\{\s*\.\.\.radialPos,[\s\S]*?'--toolbar-surface-opacity':\s*p\.presentation\.opacity\s*\/\s*100\s*\}\s*as CSSProperties\}/);
  assert.doesNotMatch(source, /opacity:\s*p\.presentation\.opacity\s*\/\s*100/);
  assert.match(source, /open\s*&&\s*fly\s*&&\s*createPortal\([\s\S]*?data-testid="radial-tool-options"[\s\S]*?className=\{cn\([\s\S]*?toolbar-popover-surface fixed/);
  assert.match(source, /data-toolbar-theme=\{p\.presentation\.theme\}/);
  const popupMarkup = source.slice(source.lastIndexOf('data-testid="radial-tool-options"'));
  assert.doesNotMatch(popupMarkup.match(/style=\{\{[^}]+\}\}/)?.[0] ?? '', /opacity\s*:/);
});
