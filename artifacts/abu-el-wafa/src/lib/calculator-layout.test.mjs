import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { fittedCalculatorSize } from './calculator-layout.ts';

test('fit keeps the basic calculator compact and fully on a short desktop viewport', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 1024, height: 576 }, 'basic'), { w: 420, h: 560 });
});

test('fit widens scientific mode for the side-by-side keypad layout', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 1024, height: 576 }, 'scientific'), { w: 680, h: 560 });
});

test('fit remains bounded by a smaller viewport', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 390, height: 480 }, 'scientific'), { w: 374, h: 464 });
});

test('layout tabs and fit control keep saved position, size, and calculations intact', async () => {
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /keypadMode: 'basic'/);
  assert.match(source, /data-testid="calculator-tab-basic"/);
  assert.match(source, /data-testid="calculator-tab-scientific"/);
  assert.match(source, /data-testid="button-calc-fit"/);
  assert.match(source, /const merged = \{ \.\.\.defaults, \.\.\.saved, \.\.\.patch \}/);
  assert.match(source, /keypadMode: merged\.keypadMode === 'scientific' \? 'scientific' : 'basic'/);
  assert.match(source, /\.\.\.st, expr, result, error, shift, alpha, sto, showHist, selection/);
  assert.match(source, /left: pos\.x, top: pos\.y, width: st\.size\?\.w, height: st\.size\?\.h/);
});
