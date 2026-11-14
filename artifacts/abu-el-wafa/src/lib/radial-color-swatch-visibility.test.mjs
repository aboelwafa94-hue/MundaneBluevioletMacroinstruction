import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('quick-color opacity affects only the swatch fill, not its radial button or selection ring', async () => {
  const [component, css] = await Promise.all([
    readFile(resolve(appRoot, 'src/components/floating-toolbar.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/index.css'), 'utf8'),
  ]);

  const openButtonStyle = component.match(
    /data-testid=\{`radial-fixed-color-\$\{index \+ 1\}`\}[\s\S]*?style=\{\{([^}]+)\}\}>/,
  )?.[1];
  const closedButtonStyle = component.match(
    /data-testid=\{`radial-closed-color-\$\{colorIndex \+ 1\}`\}[\s\S]*?style=\{\{([^}]+)\}\}>/,
  )?.[1];

  assert.ok(openButtonStyle, 'open Huawei radial color button should have inline position only');
  assert.ok(closedButtonStyle, 'closed Huawei radial color button should have inline position only');
  assert.doesNotMatch(openButtonStyle, /opacity:/);
  assert.doesNotMatch(closedButtonStyle, /opacity:/);
  assert.match(component, /className="radial-quick-color-fill"\s+style=\{\{ backgroundColor: color, opacity: p\.quickColorOpacities\[index\]/);
  assert.match(component, /className="radial-quick-color-fill"\s+style=\{\{ backgroundColor: color, opacity: p\.quickColorOpacities\[colorIndex\]/);
  assert.match(css, /\.radial-quick-color-fill\s*\{[^}]*inset:\s*2px;[^}]*border-radius:\s*9999px;[^}]*box-shadow:/s);
  assert.match(css, /\.radial-closed-color\s*\{[^}]*background:\s*hsl\(0 0% 98% \/ \.97\)/s);
});
