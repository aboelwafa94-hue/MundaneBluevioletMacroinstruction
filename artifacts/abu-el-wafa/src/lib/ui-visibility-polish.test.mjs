import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

test('fullscreen top-left buttons are opaque with a visible border and white icon', () => {
  const block = css.slice(css.indexOf('Fullscreen top-left utility buttons'));
  assert.match(block, /fullscreen-top-utility-controls/);
  assert.match(block, /opacity: 1 !important/);
  assert.match(block, /color: #fff !important/);
  assert.match(block, /hsl\(0 0% 100% \/ \.38\)/);
});
