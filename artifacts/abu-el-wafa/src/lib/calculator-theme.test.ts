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
  const floatingBubbles = await readFile(new URL('../components/floating-bubble-stack.tsx', import.meta.url), 'utf8');
  assert.match(component, /data-calculator-theme=\{st\.theme\}/);
  assert.match(component, /data-testid=\{`calc-setting-theme-\$\{theme\.id\}`\}/);
  assert.match(component, /aria-pressed=\{st\.theme === theme\.id\}/);
  assert.match(component, /theme: theme\.id/);
  assert.match(component, /theme: normalizeCalculatorTheme\(merged\.theme\)/);
  assert.match(component, /localStorage\.setItem\(KEY, JSON\.stringify\(\{\s*\.\.\.st/);
  assert.match(component, /visualTheme: theme/);
  assert.match(component, /setOpen\(false\); setMinimized\(true\)/);
  assert.match(floatingBubbles, /floating-mini-calculator/);
  assert.match(floatingBubbles, /data-calculator-theme=\{bubble\.visualTheme \?\? 'neutral'\}/);
  assert.match(floatingBubbles, /data-bubble-edge=\{bubbleEdge\}/);
  assert.match(floatingBubbles, /data-bubble-kind=\{bubble\.kind\}/);
  assert.match(floatingBubbles, /data-bubble-docked=\{dockedSide\}/);
  assert.match(floatingBubbles, /floating-bubble-shell-calculator/);
  assert.match(floatingBubbles, /!isEdgeBubble && 'theme-chrome'/);
  assert.match(floatingBubbles, /size-12 touch-none place-items-center rounded-full/);
  assert.match(styles, /\.floating-bubble-button\[data-bubble-kind="calculator"\],\s*\.floating-bubble-button\[data-bubble-kind="pdf"\]\s*\{[^}]*background:\s*transparent !important/s);
  assert.match(styles, /\.floating-bubble-button\[data-bubble-kind="calculator"\]\[data-bubble-docked="left"\] \.floating-bubble-shell-calculator/);
  assert.match(styles, /\.floating-bubble-button\[data-bubble-kind="calculator"\]\[data-bubble-docked="right"\] \.floating-bubble-shell-calculator/);
  assert.match(styles, /\.floating-bubble-button\[data-bubble-kind="calculator"\]:hover \.floating-bubble-shell-calculator/);
  assert.match(styles, /\.floating-bubble-shell-calculator\s*\{[^}]*inset:\s*8px[^}]*border:\s*0[^}]*background:\s*transparent[^}]*pointer-events:\s*none/s);

  for (const { id } of CALCULATOR_THEMES) {
    assert.match(styles, new RegExp(`\\.calculator-shell\\[data-calculator-theme="${id}"\\]`));
    assert.match(styles, new RegExp(`\\.floating-mini-calculator\\[data-calculator-theme="${id}"\\]`));
  }
  assert.doesNotMatch(styles, /:root\[data-calculator-theme=/);
});
