import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const remote = readFileSync(new URL('./remote.tsx', import.meta.url), 'utf8');
const ws = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
test('colour shortcut actions 1-6 exist, unbound by default, and are wired to the palette', () => {
  for (let i = 1; i <= 6; i++) {
    assert.match(remote, new RegExp(`id: 'color${i}'`));
    assert.match(remote, new RegExp(`color${i}: null,`));
    assert.match(ws, new RegExp(`color${i}: \\(\\) => pickPaletteColorRef\\.current\\(${i - 1}\\)`));
  }
  assert.match(ws, /const color = palette\[index\]; if \(color\) pickColor\(color\)/);
});
