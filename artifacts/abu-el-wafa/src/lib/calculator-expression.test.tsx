import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFile } from 'node:fs/promises';
import { expressionCursorAtClick, fractionNavigationCursor, fractionPartCursor, moveAcrossFractionBoundary, renderMathExpression, replaceExpressionSelection } from '../components/calculator-expression';

const markup = (expression: string, options: Parameters<typeof renderMathExpression>[1] = {}) =>
  renderToStaticMarkup(createElement('div', null, renderMathExpression(expression, options)));

test('division renders numerator and denominator as a stacked fraction', () => {
  const html = markup('3/4');
  assert.match(html, /calc-expression-fraction/);
  assert.match(html, /calc-fraction-numerator[^>]*><span[^>]*data-calc-expression-index="0"[^>]*>3<\/span><\/span>/);
  assert.match(html, /calc-fraction-rule/);
  assert.match(html, /calc-fraction-denominator[^>]*><span[^>]*data-calc-expression-index="2"[^>]*>4<\/span><\/span>/);
  assert.doesNotMatch(html, /3\/4/);
});

test('incomplete and nested division expressions remain renderable', () => {
  assert.match(markup('3/'), /calc-fraction-denominator/);
  assert.match(markup('()/()'), /calc-expression-fraction/);
  assert.match(markup('(1+2)/(3+4)'), /calc-expression-fraction/);
  assert.match(markup('3/4/5'), /calc-expression-fraction/);
});

test('a fraction remains visually stacked while its outer input group is unfinished', () => {
  const html = markup('((1.13*10^(5))/(1.1*10^(6))');
  assert.match(html, /calc-expression-fraction/);
  assert.match(html, /calc-fraction-numerator/);
  assert.match(html, /calc-fraction-denominator/);
  assert.match(html, /calc-expression-operator/);
  assert.doesNotMatch(html, /1\.13\*10\^\(5\)\/\(1\.1/);
});

test('powers render with a raised exponent while retaining editable source indexes', () => {
  const html = markup('(1.2*10^(5))/(1.3*10^(-5))');
  assert.equal((html.match(/calc-expression-fraction/g) ?? []).length, 1);
  assert.equal((html.match(/calc-expression-exponent/g) ?? []).length, 2);
  assert.match(html, /<sup class="calc-expression-exponent">/);
  assert.match(html, /calc-fraction-denominator[^"]*has-exponent/);
  assert.match(html, /data-calc-expression-index="9"/);
  assert.match(html, /data-calc-expression-index="22"/);
  assert.doesNotMatch(html, />\^</);
  assert.doesNotMatch(html, />\(<\/span>/);
});

test('square and cube roots use clear radical notation while keeping input indexes', () => {
  const squareRoot = markup('sqrt(9)', { onCharacterSelect: () => undefined });
  assert.match(squareRoot, /calc-expression-root/);
  assert.match(squareRoot, /data-calc-expression-index="0" data-calc-expression-length="4" class="calc-expression-root-sign[^"]*"[^>]*>√<\/span>/);
  assert.match(squareRoot, /calc-expression-radicand[^>]*><span[^>]*data-calc-expression-index="5"[^>]*>9/);
  assert.doesNotMatch(squareRoot, /sqrt\(/);

  const cubeRoot = markup('cbrt(8)');
  assert.match(cubeRoot, /calc-expression-root-sign[^"]*"[^>]*>∛<\/span>/);
  assert.match(markup('sqrt(9', { inputFocused: true, selection: { start: 6, end: 6 } }), /calc-expression-radicand/);
  assert.match(markup('sqrt(9)+2'), /calc-expression-root/);
});

test('fraction and result styles reserve visible space for exponents', async () => {
  const styles = await readFile(new URL('../components/calculator.css', import.meta.url), 'utf8');
  assert.match(styles, /grid-template-rows: minmax\(1\.4em, auto\) 2px minmax\(1\.4em, auto\)/);
  assert.match(styles, /\.calc-fraction-denominator\.has-exponent \{ padding-top: \.32em; \}/);
  assert.match(styles, /\.calc-expression-exponent\s*\{[^}]*font-size:\s*\.68em/s);
  assert.match(styles, /\.calc-expression-radicand\s*\{[^}]*border-top:\s*1px solid currentColor/s);
  assert.match(styles, /text-calc-result"\] \.calc-expression-exponent/);
  assert.match(styles, /\.calc-expression-radicand/);
});

test('scientific result notation renders its exponent as superscript', () => {
  const html = markup('9.2307692308 × 10^9');
  assert.match(html, /calc-expression-exponent/);
  assert.match(html, /<sup class="calc-expression-exponent">/);
});

test('entering a power inside a fraction keeps the denominator stacked and hides grouping parentheses', () => {
  const incomplete = markup('3/(1.5*10^)');
  const complete = markup('3/(1.5*10^2)');
  assert.match(incomplete, /calc-expression-fraction/);
  assert.match(incomplete, /calc-expression-power/);
  assert.match(complete, /calc-fraction-denominator/);
  assert.match(complete, /calc-expression-exponent/);
  assert.doesNotMatch(complete, />\(<\/span>/);
  assert.doesNotMatch(complete, />\^</);
});

test('an unfinished exponent keeps the visible caret inside the superscript', () => {
  const html = markup('10^', { inputFocused: true, selection: { start: 3, end: 3 } });
  assert.match(html, /<sup class="calc-expression-exponent"><span class="calc-expression-empty"><span class="calculator-expression-caret"/);
});

test('click targets inside fraction templates provide caret positions for numerator and denominator', () => {
  const selectable = markup('3/4', {
    activeFraction: { slashIndex: 1, part: 'denominator' },
    onFractionPartSelect: () => undefined,
  });
  assert.match(selectable, /البسط \/ Numerator/);
  assert.match(selectable, /المقام \/ Denominator/);
  assert.match(selectable, /calc-fraction-denominator[^"]*is-active/);
  assert.equal(fractionPartCursor('()', 0, 'numerator'), 1);
  assert.equal(fractionPartCursor('()', 3, 'denominator'), 4);
  assert.deepEqual(moveAcrossFractionBoundary('()/()', 1, 1), { position: 4, slashIndex: 2, part: 'denominator' });
  assert.deepEqual(moveAcrossFractionBoundary('()/()', 4, -1), { position: 1, slashIndex: 2, part: 'numerator' });
  assert.deepEqual(moveAcrossFractionBoundary('3/4', 1, 1), { position: 2, slashIndex: 1, part: 'denominator' });
  assert.deepEqual(moveAcrossFractionBoundary('3/4', 2, -1), { position: 1, slashIndex: 1, part: 'numerator' });
  assert.equal(fractionPartCursor('(3+4)', 0, 'numerator'), 4);
  assert.equal(fractionPartCursor('(5+6)', 6, 'denominator'), 7);
  assert.deepEqual(moveAcrossFractionBoundary('(3+4)/(5+6)', 4, 1), { position: 7, slashIndex: 5, part: 'denominator' });
  assert.deepEqual(moveAcrossFractionBoundary('(3+4)/(5+6)', 7, -1), { position: 4, slashIndex: 5, part: 'numerator' });
});

test('fraction up and down navigation targets numerator and denominator positions', () => {
  assert.equal(fractionNavigationCursor('3/4', 1, 'numerator'), 1);
  assert.equal(fractionNavigationCursor('3/4', 1, 'denominator'), 2);
  assert.equal(fractionNavigationCursor('()/()', 2, 'numerator'), 1);
  assert.equal(fractionNavigationCursor('()/()', 2, 'denominator'), 4);
  assert.equal(fractionNavigationCursor('3+4', 1, 'numerator'), null);
});

test('expression digits expose precise click-to-caret targets and selected text', () => {
  const html = markup('12+3', {
    selection: { start: 1, end: 2 },
    onCharacterSelect: () => undefined,
  });
  assert.match(html, /data-calc-expression-index="0"/);
  assert.match(html, /data-calc-expression-index="1"[^>]*class="calc-expression-char-selected"/);
  assert.match(html, /data-calc-expression-index="3"/);
  assert.equal(expressionCursorAtClick(1, 1, 9.9, 0, 20), 1);
  assert.equal(expressionCursorAtClick(1, 1, 10.1, 0, 20.01), 2);
  assert.equal(expressionCursorAtClick(2, 1, 99, 0, 0), 2);
});

test('keypad replacement and delete edit a selected earlier digit in place', () => {
  assert.deepEqual(replaceExpressionSelection('12+3', 1, 2, '9'), { expression: '19+3', cursor: 2 });
  assert.deepEqual(replaceExpressionSelection('12+3', 1, 2, ''), { expression: '1+3', cursor: 1 });
  assert.deepEqual(replaceExpressionSelection('12+3', -5, 99, '7'), { expression: '7', cursor: 1 });
});

test('calculator connects visible character clicks to the hidden expression input selection', async () => {
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /onCharacterSelect: \(cursor, fraction\)/);
  assert.match(source, /input\.setSelectionRange\(cursor, cursor\)/);
  assert.match(source, /replaceExpressionSelection\(base, start, end, s\)/);
  assert.match(source, /replaceExpressionSelection\(expr, a, b, ''\)/);
  assert.match(source, /dir="ltr"\s+className="calculator-expression-preview"/);
});

test('malformed or excessively complex input falls back to text instead of recursive rendering', () => {
  const deeplyNested = `${'('.repeat(200)}1${')'.repeat(200)}`;
  const longExpression = `1/${'2/'.repeat(400)}3`;
  assert.doesNotThrow(() => markup(deeplyNested));
  assert.doesNotThrow(() => markup(longExpression));
});
