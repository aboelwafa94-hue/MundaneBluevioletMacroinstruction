import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

test('the second-tap colour dialog has an inline picker with opacity, presets and thickness', () => {
  assert.match(src, /fly === 'color' && prefix === 'radial'\s*\? <InlineColorPicker/);
  assert.match(src, /data-testid=\{`\$\{testId\}-opacity`\}/);
  assert.match(src, /\{fly === 'color' && <div className="space-y-3">\s*\{colorOptions\('radial'\)\}\s*\{widths\}/);
});

test('the colour and thickness dialog sizes to its content', () => {
  assert.match(src, /\(fly === 'color' \|\| fly === 'width'\) && 'radial-tool-settings-compact'/);
  assert.match(css, /\.radial-tool-settings-compact \{ height: auto;/);
});
