import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { CALCULATOR_THEMES, normalizeCalculatorTheme } from './calculator-theme';

test('calculator themes are limited to the four supplied visual directions', () => {
  assert.deepEqual(CALCULATOR_THEMES.map(({ id }) => id), [
    'neutral',
    'violet',
    'clear-teal',
    'indigo-charcoal',
  ]);
  for (const { id } of CALCULATOR_THEMES) {
    assert.equal(normalizeCalculatorTheme(id), id);
  }
  assert.equal(normalizeCalculatorTheme(undefined), 'neutral');
  assert.equal(normalizeCalculatorTheme('system-dark'), 'neutral');
});

test('each calculator theme is selectable and scoped to the calculator', async () => {
  const component = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../components/calculator.css', import.meta.url), 'utf8');
  assert.match(component, /data-calculator-theme=\{st\.theme\}/);
  assert.match(component, /data-testid=\{`calc-setting-theme-\$\{theme\.id\}`\}/);
  assert.match(component, /aria-pressed=\{st\.theme === theme\.id\}/);
  assert.match(component, /theme: theme\.id/);
  assert.match(component, /theme: normalizeCalculatorTheme\(merged\.theme\)/);
  assert.match(component, /localStorage\.setItem\(KEY, JSON\.stringify\(\{\s*\.\.\.st/);

  for (const { id } of CALCULATOR_THEMES) {
    assert.match(styles, new RegExp(`\\.calculator-shell\\[data-calculator-theme="${id}"\\]`));
  }
  assert.doesNotMatch(styles, /:root\[data-calculator-theme=/);
});
