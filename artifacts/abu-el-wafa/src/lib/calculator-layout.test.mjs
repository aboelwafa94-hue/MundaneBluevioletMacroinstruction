import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  constrainCalculatorSize,
  fittedCalculatorSize,
  maximumCalculatorSize,
  minimumCalculatorSize,
  resolveCalculatorKeypadMode,
} from './calculator-layout.ts';

test('scientific mode is the slightly narrower compact full-keypad default size', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 1024, height: 576 }, 'scientific'), { w: 420, h: 450 });
});

test('basic mode remains a smaller optional keypad layout', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 1024, height: 576 }, 'basic'), { w: 380, h: 380 });
});

test('fit remains bounded by a smaller viewport', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 390, height: 480 }, 'scientific'), { w: 374, h: 450 });
});

test('scientific keypad can be narrowed modestly without dropping below a usable minimum', () => {
  const viewport = { width: 1024, height: 576 };
  assert.deepEqual(minimumCalculatorSize(viewport, 'scientific'), { w: 360, h: 420 });
  assert.deepEqual(constrainCalculatorSize(viewport, 'scientific', { w: 320, h: 300 }), { w: 360, h: 420 });
  assert.deepEqual(constrainCalculatorSize(viewport, 'scientific', { w: 410, h: 470 }), { w: 410, h: 470 });
});

test('calculator exposes a separate width range for precise narrowing', async () => {
  const viewport = { width: 1024, height: 576 };
  assert.deepEqual(maximumCalculatorSize(viewport), { w: 760, h: 560 });
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /data-testid="calculator-width-setting"/);
  assert.match(source, /setCalculatorDimension\('w', Number\(event\.currentTarget\.value\)\)/);
  assert.match(source, /const current = st\.size \?\? defaultSize;\s+const size = clampSize\(\{ \.\.\.current, \[dimension\]: value \}\)/);
  assert.match(source, /localStorage\.setItem\(KEY, JSON\.stringify\(\{\s+\.\.\.st/);
});

test('narrow scientific calculators keep the keypad in a tall single-column layout', async () => {
  const styles = await readFile(new URL('../components/calculator.css', import.meta.url), 'utf8');
  assert.match(styles, /@container \(min-width: 500px\)/);
  assert.match(styles, /@container \(max-width: 499px\)\s*\{\s*\.calculator-scientific-layout\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
});

test('small screens constrain the keypad minimum to the available viewport', () => {
  const viewport = { width: 390, height: 480 };
  assert.deepEqual(minimumCalculatorSize(viewport, 'scientific'), { w: 360, h: 420 });
  assert.deepEqual(constrainCalculatorSize(viewport, 'scientific', { w: 320, h: 300 }), { w: 360, h: 420 });
});

test('legacy default-basic storage migrates to full scientific, but an explicit basic choice persists', () => {
  assert.equal(resolveCalculatorKeypadMode('basic', false), 'scientific');
  assert.equal(resolveCalculatorKeypadMode('basic', true), 'basic');
  assert.equal(resolveCalculatorKeypadMode('scientific', true), 'scientific');
});

test('keypad layout choices live in calculator settings and preserve saved calculations', async () => {
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /keypadMode: 'scientific'/);
  assert.match(source, /keypadModeExplicit: false/);
  assert.doesNotMatch(source, /data-testid="calculator-tab-(basic|scientific)"/);
  assert.match(source, /data-testid="calc-setting-keypad-basic"/);
  assert.match(source, /data-testid="calc-setting-keypad-scientific"/);
  assert.match(source, /data-testid="button-calc-fit"/);
  assert.doesNotMatch(source, /calculator-fit-hint|calculator-scientific-fit|Adjust the calculator width in settings/);
  assert.match(source, /const merged = \{ \.\.\.defaults, \.\.\.saved, \.\.\.patch \}/);
  assert.match(source, /keypadMode: resolveCalculatorKeypadMode\(merged\.keypadMode, merged\.keypadModeExplicit\)/);
  assert.match(source, /\.\.\.st, expr, result, error, shift, alpha, sto, showHist, selection/);
  assert.match(source, /left: pos\.x, top: pos\.y, width: st\.size\?\.w \?\? defaultSize\.w, height: st\.size\?\.h \?\? defaultSize\.h/);
});
