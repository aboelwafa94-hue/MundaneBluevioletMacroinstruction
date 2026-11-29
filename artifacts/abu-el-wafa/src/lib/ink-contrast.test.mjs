import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDarkInkColor } from './annotations.ts';

test('dark ink detection: black/navy yes, red/blue/white no', () => {
  for (const c of ['#000000', '#111', '#0a0a23', '#1a1a2e']) assert.equal(isDarkInkColor(c), true, c);
  for (const c of ['#ff0000', '#2563eb', '#ffffff', '#16a34a', 'not-a-colour', undefined]) assert.equal(isDarkInkColor(c), false, String(c));
});

test('halo is render-only: a data attribute plus CSS on the dark board, nothing stored', () => {
  const layer = readFileSync(new URL('../components/annotation-layer.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  assert.match(layer, /data-ink-dark=\{o\.type === 'pen' && isDarkInkColor/);
  assert.match(css, /\[data-board-background="dark"\] \[data-ink-dark="true"\] \{ filter: drop-shadow/);
  assert.match(css, /\.radial-quick-color-fill \{[^}]*0 0 0 1px hsl\(0 0% 100% \/ \.6\)/);
});
