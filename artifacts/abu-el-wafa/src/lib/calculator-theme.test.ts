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
  assert.match(floatingBubbles, /floating-mini-calculator-topline/);
  assert.match(floatingBubbles, /floating-mini-calculator-mode/);
  assert.match(floatingBubbles, /floating-mini-calculator-reading/);
  assert.match(floatingBubbles, /MINI_CALCULATOR_KEYS\.map/);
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
    const miniTheme = styles.match(
      new RegExp(`\\.floating-mini-calculator\\[data-calculator-theme="${id}"\\]\\s*\\{([^}]*)\\}`),
    );
    assert.ok(miniTheme, `floating calculator icon has a ${id} palette`);
    for (const detail of [
      '--mini-body:',
      '--mini-edge:',
      '--mini-screen:',
      '--mini-screen-ink:',
      '--mini-function-top:',
      '--mini-function-bottom:',
      '--mini-number-top:',
      '--mini-number-bottom:',
      '--mini-operator:',
      '--mini-clear:',
      '--mini-equal-top:',
      '--mini-equal-bottom:',
    ]) {
      assert.ok(miniTheme[1].includes(detail), `${id} palette includes ${detail}`);
    }
  }
  assert.equal(
    new Set(CALCULATOR_THEMES.map(({ id }) => {
      const [, palette = ''] = styles.match(
        new RegExp(`\\.floating-mini-calculator\\[data-calculator-theme="${id}"\\]\\s*\\{([^}]*)\\}`),
      ) ?? [];
      return palette;
    })).size,
    CALCULATOR_THEMES.length,
    'each calculator theme has its own mini-icon details',
  );
  assert.doesNotMatch(styles, /:root\[data-calculator-theme=/);
});

test('the minimized calculator restores, while closing it removes the restore bubble', async () => {
  const component = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  const bubbles = await readFile(new URL('../components/floating-bubble-stack.tsx', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../components/calculator.css', import.meta.url), 'utf8');

  assert.match(component, /<CalculatorRestoreBubble visible=\{minimized && !open\} onOpen=\{restore\} theme=\{bubbleTheme\}/);
  assert.match(component, /const restore = useCallback\(\(\) => \{ setOpen\(true\); setMinimized\(false\); \}/);
  assert.match(component, /onClose=\{\(\) => \{ setOpen\(false\); setMinimized\(false\); \}\}/);
  assert.match(component, /onMinimize=\{\(\) => \{ setOpen\(false\); setMinimized\(true\); \}\}/);
  assert.match(component, /aria-label=\{t\('إغلاق الحاسبة مع الاحتفاظ بالعمليات', 'Close calculator, keep calculations'\)\}/);
  assert.match(bubbles, /const BUBBLE_SIZE = 48/);
  assert.match(bubbles, /size-12 touch-none place-items-center/);
  assert.match(bubbles, /onClick=\{\(\) => \{\s*if \(ignoreClickRef\.current\) return;\s*restoreBubble\(bubble\);/);
  assert.match(styles, /\.floating-bubble-shell-calculator\s*\{[^}]*pointer-events:\s*none/s);
  assert.match(styles, /\.floating-bubble-button\[data-bubble-kind="calculator"\]\[data-bubble-docked="left"\] \.floating-bubble-shell-calculator\s*\{[^}]*translateX\(-24px\)/);
  assert.match(styles, /\.floating-bubble-button\[data-bubble-kind="calculator"\]:active \.floating-bubble-shell-calculator\s*\{[^}]*translateX\(0\)/);
});
