import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  calculatorContentScale,
  constrainCalculatorSize,
  fittedCalculatorSize,
  maximumCalculatorSize,
  minimumCalculatorSize,
  normalizeCalculatorSizePreference,
  resolveCalculatorKeypadMode,
  resolveCalculatorSizePreference,
  resolveCalculatorSizePreferences,
  resizeCalculatorFromDrag,
} from './calculator-layout.ts';

test('scientific mode opens with the full keypad without an oversized empty footer', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 1024, height: 576 }, 'scientific'), { w: 420, h: 560 });
  assert.deepEqual(fittedCalculatorSize({ width: 1440, height: 1080 }, 'scientific'), { w: 420, h: 800 });
});

test('basic mode remains a smaller optional keypad layout while fitting available height', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 1024, height: 576 }, 'basic'), { w: 380, h: 560 });
});

test('fit remains bounded by a smaller viewport', () => {
  assert.deepEqual(fittedCalculatorSize({ width: 390, height: 480 }, 'scientific'), { w: 374, h: 464 });
});

test('saved calculator dimensions validate and retain their exact rounded size', () => {
  assert.deepEqual(normalizeCalculatorSizePreference({ w: 537, h: 642 }), { w: 537, h: 642 });
  assert.deepEqual(normalizeCalculatorSizePreference({ w: 537.4, h: 642.6 }), { w: 537, h: 643 });
  assert.equal(normalizeCalculatorSizePreference({ w: Number.NaN, h: 640 }), null);
  assert.equal(normalizeCalculatorSizePreference(null), null);
});

test('calculator size restores from dedicated storage and migrates older saved dimensions', () => {
  assert.deepEqual(
    resolveCalculatorSizePreference({ size: { w: 537, h: 642 }, customized: true }, null, false),
    { size: { w: 537, h: 642 }, customized: true },
  );
  assert.deepEqual(
    resolveCalculatorSizePreference({}, { w: 500, h: 600 }, undefined),
    { size: { w: 500, h: 600 }, customized: true },
  );
  assert.deepEqual(
    resolveCalculatorSizePreference({}, { w: 500, h: 600 }, false),
    { size: { w: 500, h: 600 }, customized: false },
  );
  assert.deepEqual(resolveCalculatorSizePreference({}, null, false), { size: null, customized: false });
});

test('normal and fullscreen calculator dimensions persist independently per device', async () => {
  const preferences = resolveCalculatorSizePreferences({
    windowed: { size: { w: 420, h: 510 }, customized: true },
    fullscreen: { size: { w: 620, h: 820 }, customized: true },
  }, null, false);
  assert.deepEqual(preferences, {
    windowed: { size: { w: 420, h: 510 }, customized: true },
    fullscreen: { size: { w: 620, h: 820 }, customized: true },
  });
  assert.deepEqual(
    constrainCalculatorSize({ width: 1024, height: 600 }, 'scientific', preferences.fullscreen.size),
    { w: 620, h: 584 },
  );
  assert.deepEqual(preferences.fullscreen.size, { w: 620, h: 820 }, 'temporary viewport limits must not overwrite the saved dimensions');
  assert.deepEqual(resolveCalculatorSizePreferences({}, { w: 500, h: 600 }, true), {
    windowed: { size: { w: 500, h: 600 }, customized: true },
    fullscreen: { size: { w: 500, h: 600 }, customized: true },
  });

  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /fullscreen \? 'fullscreen' : 'windowed'/);
  assert.match(source, /localStorage\.setItem\(SIZE_KEY, JSON\.stringify\(sizePreferences\)\)/);
  assert.match(source, /const requestedSize = activeSizePreference\.size \?\? defaultSize/);
  assert.doesNotMatch(source, /return \{ \.\.\.s, size, pos: bounded \}/);
});

test('scientific keypad can be narrowed modestly without dropping below a usable minimum', () => {
  const viewport = { width: 1024, height: 576 };
  assert.deepEqual(minimumCalculatorSize(viewport, 'scientific'), { w: 280, h: 280 });
  assert.deepEqual(constrainCalculatorSize(viewport, 'scientific', { w: 260, h: 240 }), { w: 280, h: 280 });
  assert.deepEqual(constrainCalculatorSize(viewport, 'scientific', { w: 410, h: 470 }), { w: 410, h: 470 });
  assert.equal(calculatorContentScale({ w: 420, h: 800 }, 'scientific'), 1);
  assert.ok(Math.abs(calculatorContentScale({ w: 280, h: 280 }, 'scientific') - 280 / 800) < 0.001);
  assert.ok(Math.abs(calculatorContentScale({ w: 420, h: 850 }, 'scientific', true) - 850 / 960) < 0.001);
});

test('calculator edge handles resize one dimension and the corner preserves proportions', async () => {
  const viewport = { width: 1024, height: 900 };
  const start = { w: 420, h: 450 };
  assert.deepEqual(resizeCalculatorFromDrag({
    viewport, mode: 'scientific', start, deltaX: 80, deltaY: 35, axis: 'horizontal',
  }), { w: 500, h: 450 });
  assert.deepEqual(resizeCalculatorFromDrag({
    viewport, mode: 'scientific', start, deltaX: 80, deltaY: 60, axis: 'vertical',
  }), { w: 420, h: 510 });
  const corner = resizeCalculatorFromDrag({
    viewport, mode: 'scientific', start, deltaX: 42, deltaY: 45, axis: 'corner',
  });
  assert.deepEqual(corner, { w: 462, h: 495 });
  assert.equal(corner.w / corner.h, start.w / start.h);

  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /data-testid="button-calc-resize-width"/);
  assert.match(source, /data-testid="button-calc-resize-height"/);
  assert.match(source, /shouldStartPointerDrag\(\{[\s\S]*?pointerType: e\.pointerType,[\s\S]*?allowNonPrimaryPen: allowWindowsPenFallback/);
  assert.match(source, /const allowWindowsPenFallback = isTauri\(\) && \/windows\/i\.test\(navigator\.userAgent\)/);
  assert.match(source, /onPointerDown=\{\(event\) => startResize\(event, 'corner'\)\}/);
});

test('calculator exposes a separate width range for precise narrowing', async () => {
  const viewport = { width: 1024, height: 576 };
  assert.deepEqual(maximumCalculatorSize(viewport), { w: 760, h: 560 });
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /data-testid="calculator-width-setting"/);
  assert.match(source, /setCalculatorDimension\('w', Number\(event\.currentTarget\.value\)\)/);
  assert.match(source, /const current = activeSizePreference\.size \?\? defaultSize;\s+const size = clampSize\(\{ \.\.\.current, \[dimension\]: value \}\)/);
  assert.match(source, /localStorage\.setItem\(KEY, JSON\.stringify\(\{\s+\.\.\.st/);
});

test('calculator result panel reserves room for raised exponents and is enlarged', async () => {
  const styles = await readFile(new URL('../components/calculator.css', import.meta.url), 'utf8');
  assert.match(styles, /\.calculator-display\s*\{\s*min-height:\s*clamp\(124px, 18dvh, 152px\)/);
  assert.match(styles, /text-calc-result"\]\s*\{[^}]*min-height:\s*54px[^}]*line-height:\s*1\.28/s);
  assert.match(styles, /text-calc-result"\] \.calc-expression-exponent\s*\{[^}]*font-size:\s*\.84em/s);
});

test('narrow scientific calculators keep the keypad in a tall single-column layout', async () => {
  const styles = await readFile(new URL('../components/calculator.css', import.meta.url), 'utf8');
  assert.match(styles, /\.calculator-scientific-layout\s*\{\s*display: flex;\s*flex-direction: column/);
  assert.match(styles, /@container \(max-width: 499px\)\s*\{\s*\.calculator-science\s*\{\s*gap: 4px/);
});

test('small screens constrain the keypad minimum to the available viewport', () => {
  const viewport = { width: 390, height: 480 };
  assert.deepEqual(minimumCalculatorSize(viewport, 'scientific'), { w: 280, h: 280 });
  assert.deepEqual(constrainCalculatorSize(viewport, 'scientific', { w: 260, h: 240 }), { w: 280, h: 280 });
});

test('calculator shrinks below half the screen and scales all contents on both platforms', async () => {
  const viewport = { width: 1024, height: 768 };
  const minimum = minimumCalculatorSize(viewport, 'scientific');
  assert.deepEqual(minimum, { w: 280, h: 280 });
  assert.ok(minimum.w < viewport.width / 2);
  assert.ok(minimum.h < viewport.height / 2);
  assert.deepEqual(
    constrainCalculatorSize(viewport, 'scientific', { w: 260, h: 240 }),
    minimum,
  );
  assert.deepEqual(resizeCalculatorFromDrag({
    viewport,
    mode: 'scientific',
    start: { w: 420, h: 450 },
    deltaX: -180,
    deltaY: -190,
    axis: 'corner',
  }), minimum);
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /width: visibleSize\.w \/ contentScale/);
  assert.match(source, /height: visibleSize\.h \/ contentScale/);
  assert.match(source, /transform: `scale\(\$\{contentScale\}\)`/);
});

test('calculator opens fitted by default and preserves a manually chosen size', async () => {
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /SIZE_KEY_DEFAULT = 'aew:calculator-size'/);
  assert.match(source, /let SIZE_KEY = SIZE_KEY_DEFAULT/);
  assert.match(source, /resolveCalculatorSizePreferences\(\s+readJSON<unknown>\(SIZE_KEY, \{\}\),\s+saved\.size,\s+saved\.sizeCustomized/);
  assert.match(source, /const activeSizePreference = sizePreferences\[sizeMode\]/);
  assert.match(source, /localStorage\.setItem\(SIZE_KEY, JSON\.stringify\(sizePreferences\)\)/);
  assert.match(source, /const wasVisibleRef = useRef\(false\)/);
  assert.match(source, /useLayoutEffect\(\(\) => \{\s+if \(!visible\) \{\s+wasVisibleRef\.current = false;/);
  assert.match(source, /if \(wasVisibleRef\.current\) return;\s+wasVisibleRef\.current = true;\s+setSt/);
  assert.match(source, /const fitToScreen = \(\) => \{\s+const size = fittedCalculatorSize\(viewportSize, st\.keypadMode\);\s+saveActiveSize\(size\)/);
  assert.match(source, /setSizePreferences\(\(current\) => \(\{[\s\S]*?\[sizeMode\]: \{ size, customized: true \}/);
  assert.match(source, /onPointerDown=\{\(event\) => startResize\(event, 'corner'\)\}/);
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
  assert.match(source, /const activeSizePreference = sizePreferences\[sizeMode\]/);
   assert.match(source, /const merged = \{ \.\.\.defaults, \.\.\.persisted, \.\.\.patch \}/);
  assert.match(source, /keypadMode: resolveCalculatorKeypadMode\(merged\.keypadMode, merged\.keypadModeExplicit\)/);
  assert.match(source, /\.\.\.st, expr, result, error, shift, alpha, sto, showHist, selection/);
  assert.match(source, /left: pos\.x, top: pos\.y, width: visibleSize\.w, height: visibleSize\.h/);
});

test('calculator exposes resize and scrollable history on Android and Windows', async () => {
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../components/calculator.css', import.meta.url), 'utf8');
  assert.match(source, /const isAndroidTauri = isTauri\(\) && \/android\/i\.test\(navigator\.userAgent\)/);
  assert.doesNotMatch(source, /minimumSize: isAndroidTauri \? visibleSize/);
  assert.match(source, /data-testid="button-calc-fit"/);
  assert.match(source, /data-testid="calculator-width-setting"/);
  assert.match(source, /data-testid="calculator-height-setting"/);
  assert.match(source, /data-testid="calculator-history-list" tabIndex=\{0\}/);
  assert.match(styles, /\.calculator-history-list\s*\{[^}]*overflow-y:\s*auto[^}]*touch-action:\s*pan-y/s);
  assert.match(source, /data-testid="calculator-inline-history-list"/);
  assert.match(source, /transcriptCalculatorHistory\(st\.history/);
  assert.match(source, /recordCalculatorHistory\(s\.history,\s*\{ expr, value: v \}\)/);
  assert.match(styles, /\.calculator-history-transcript\s*\{[^}]*overflow-y:\s*auto[^}]*touch-action:\s*pan-y/s);
  assert.match(styles, /\.calculator-display--with-history\s*\{[^}]*min-height:/);
  assert.match(styles, /\.calculator-shell\[data-android-tauri="true"\] \.calculator-display\s*\{[^}]*min-height:\s*clamp\(172px, 26dvh, 232px\)/s);
  assert.match(styles, /\.calculator-shell\[data-android-tauri="true"\] \.calculator-display--with-history\s*\{[^}]*min-height:/s);
  assert.match(styles, /\.calculator-shell\[data-android-tauri="true"\] \.calculator-display \[data-testid="text-calc-result"\]\s*\{[^}]*min-height:\s*66px/s);
});
