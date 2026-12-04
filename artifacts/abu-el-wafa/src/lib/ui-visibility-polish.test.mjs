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

test('matepad radial arc strokes are transparent in both themes', () => {
  const block = css.slice(css.indexOf('Matepad radial: no dark arc'));
  for (const name of ['radial-matepad-c-track', 'radial-matepad-c-face', 'radial-matepad-fixed-track', 'radial-matepad-fixed-face']) {
    assert.ok(block.includes(`.${name}`), name);
  }
  assert.match(block, /stroke: transparent !important/);
  assert.doesNotMatch(css, /\.radial-closed-half-arc/);
});

test('dark-mode pen panel: swatch borders and stroke previews have contrast', () => {
  const toolbar = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
  assert.match(toolbar, /hover:scale-110 dark:border-white\/45/);
  assert.match(css, /\.dark \[data-stroke-sample\]\[data-sample-tone="dark"\]/);
  assert.match(css, /\.dark \[data-stroke-sample\]\[data-sample-tone="light"\]/);
});
