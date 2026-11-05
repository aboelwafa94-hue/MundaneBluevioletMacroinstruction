import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cropVideoSelection,
  enhanceGrayscalePixels,
  estimateDeskewDegrees,
  fitVideoRect,
  moveNormalizedRect,
  normalizeOcrMathText,
  pointInCaptureRect,
  readScanHistory,
  rectFromPoints,
  resizeNormalizedRect,
  saveScanHistory,
  toCaptureCrop,
} from './calculator-scan.ts';
import { evaluate } from './calc.ts';

test('single-pointer selection geometry maps mouse and stylus coordinates equally', () => {
  const screenFit = fitVideoRect(1000, 600, 1920, 1080);
  assert.ok(Math.abs(screenFit.x) < 1e-9);
  assert.equal(screenFit.width, 1000);
  assert.equal(screenFit.height, 562.5);
  assert.equal(screenFit.y, 18.75);
  const start = pointInCaptureRect(100, 118.75, { left: 0, top: 100, width: 1000, height: 562.5 });
  const end = pointInCaptureRect(600, 418.75, { left: 0, top: 100, width: 1000, height: 562.5 });
  assert.deepEqual(rectFromPoints(start, end), { x: 0.1, y: 0.03333333333333333, width: 0.5, height: 0.5333333333333333 });
  // The same pointer coordinates are used for mouse and single-point stylus;
  // no pressure, second touch, or simultaneous pointers are required.
  assert.deepEqual(pointInCaptureRect(600, 418.75, { left: 0, top: 100, width: 1000, height: 562.5 }), end);
});

test('selection movement and corner resizing stay within the captured screen', () => {
  const original = { x: 0.2, y: 0.2, width: 0.4, height: 0.3 };
  assert.deepEqual(moveNormalizedRect(original, 0.5, 0.8), { x: 0.6, y: 0.7, width: 0.4, height: 0.3 });
  const resized = resizeNormalizedRect(original, 'nw', -0.3, -0.3, 0.02, 0.02);
  assert.equal(resized.x, 0);
  assert.equal(resized.y, 0);
  assert.ok(Math.abs(resized.width - 0.6) < 1e-12);
  assert.equal(resized.height, 0.5);
  assert.deepEqual(toCaptureCrop({ x: 0.25, y: 0.1, width: 0.5, height: 0.4 }, 3840, 2160), {
    x: 960, y: 216, width: 1920, height: 864,
  });
});

test('capture draws only the selected screen-video crop, not DOM selection controls', () => {
  const screenVideo = { videoWidth: 2000, videoHeight: 1000 };
  const drawCalls = [];
  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage: (...args) => drawCalls.push(args) }),
  };
  const result = cropVideoSelection(screenVideo, { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }, () => fakeCanvas);
  assert.equal(result, fakeCanvas);
  assert.equal(result.width, 600);
  assert.equal(result.height, 400);
  assert.deepEqual(drawCalls[0], [screenVideo, 200, 200, 600, 400, 0, 0, 600, 400]);
  assert.equal(drawCalls.length, 1);
});

test('Arabic and Western mathematical characters normalize to the calculator format', () => {
  const expression = normalizeOcrMathText('٢ × ٣ + √(٩) + x² + π');
  assert.equal(expression, '2 * 3 + sqrt(9) + x^2 + pi');
  assert.equal(evaluate(normalizeOcrMathText('٢ × ٣ + √(٩) + π'), 'deg', { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 }), 9 + Math.PI);
  assert.equal(normalizeOcrMathText('جتا(٠) + جا(٣٠) + ظا(٤٥)'), 'cos(0) + sin(30) + tan(45)');
  assert.equal(normalizeOcrMathText('٣/٤'), '3/4');
  assert.equal(normalizeOcrMathText('x₁ + y₃'), 'x_1 + y_3');
});

test('image cleanup produces bounded grayscale output and deskew estimate stays conservative', () => {
  const input = new Uint8ClampedArray([
    10, 10, 10, 255, 250, 250, 250, 255,
    100, 100, 100, 255, 200, 200, 200, 255,
  ]);
  const enhanced = enhanceGrayscalePixels(2, 2, input);
  assert.equal(enhanced.length, input.length);
  for (let index = 0; index < enhanced.length; index += 4) {
    assert.equal(enhanced[index], enhanced[index + 1]);
    assert.equal(enhanced[index + 1], enhanced[index + 2]);
    assert.equal(enhanced[index + 3], 255);
  }
  assert.equal(estimateDeskewDegrees(2, 2, enhanced), 0);
});

test('local recognition history stores expression text only and supports safe reuse', () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  const first = saveScanHistory('٢ × ٣', storage, 1000);
  assert.deepEqual(first[0], { id: '1000-5', createdAt: 1000, expression: '2 * 3' });
  const second = saveScanHistory('2 * 3', storage, 2000);
  assert.equal(second.length, 1);
  assert.equal(readScanHistory(storage)[0].createdAt, 2000);
  assert.deepEqual(Object.keys(JSON.parse(store.values().next().value).at(0)).sort(), ['createdAt', 'expression', 'id']);
  for (let index = 0; index < 25; index++) saveScanHistory(`x+${index}`, storage, 3000 + index);
  assert.equal(readScanHistory(storage).length, 20);
});

test('scan workflow is explicitly cancelable and calculator handoff requires confirmation', async () => {
  const { readFile } = await import('node:fs/promises');
  const [component, calculator] = await Promise.all([
    readFile(new URL('../components/calculator-scan-workflow.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(component, /event\.key === 'Escape'/);
  assert.match(component, /data-testid="scan-cancel"/);
  assert.match(component, /data-testid="scan-use-expression"/);
  assert.match(component, /onUseExpression\(cleaned\)/);
  assert.match(component, /data-testid="scan-recapture"/);
  assert.match(component, /calculator-scan-capture-pass/);
  assert.ok(component.indexOf('await waitForPaint()') < component.indexOf('cropVideoSelection(video, selection)'));
  assert.match(calculator, /const calculateScannedExpression = \(source: string\)/);
  assert.match(calculator, /const value = compute\(scanned\)/);
  assert.match(calculator, /onUseExpression=\{calculateScannedExpression\}/);
});
