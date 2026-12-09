import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const r = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
test('overlay toolbar calculator button opens the real calculator', () => {
  const tb = r('../components/overlay-app-toolbar.tsx');
  assert.match(tb, /calculatorOpen=\{calculator\.open\} onToggleCalculator=\{calculator\.toggle\}/);
  assert.doesNotMatch(tb, /calculatorOpen=\{false\}/);
});
test('overlay is wrapped in CalculatorProvider with its own storage scope', () => {
  const main = r('../desktop-drawing-overlay-main.tsx');
  assert.match(main, /initOverlayCalculatorStorage\(\);/);
  assert.match(main, /<CalculatorProvider>[\s\S]*DesktopDrawingOverlayWindow[\s\S]*<\/CalculatorProvider>/);
  const calc = r('../components/calculator.tsx');
  assert.match(calc, /`\$\{MAIN_KEY\}:overlay`/);
  assert.match(calc, /let KEY = MAIN_KEY;/);
});
