import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFile } from 'node:fs/promises';
import { expressionCursorAtClick, fractionNavigationCursor, fractionPartCursor, moveAcrossFractionBoundary, renderMathExpression, replaceExpressionSelection } from '../components/calculator-expression';
import {
  consumeCalculatorModifier,
  evaluateCalculatorExpression,
  REFERENCE_NUMBER_ROWS,
  resolveCalculatorKeyAction,
  SCIENTIFIC_ALPHA_MAP,
  SCIENTIFIC_ROWS,
  SCIENTIFIC_SHIFT_MAP,
} from './calculator-keypad';
import { evaluate } from './calc';

const markup = (expression: string, options: Parameters<typeof renderMathExpression>[1] = {}) =>
  renderToStaticMarkup(createElement('div', null, renderMathExpression(expression, options)));

test('the fraction representation renders numerator and denominator as a stack', () => {
  const html = markup('3/4');
  assert.match(html, /calc-expression-fraction/);
  assert.match(html, /calc-fraction-numerator[^>]*><span[^>]*data-calc-expression-index="0"[^>]*>3<\/span><\/span>/);
  assert.match(html, /calc-fraction-rule/);
  assert.match(html, /calc-fraction-denominator[^>]*><span[^>]*data-calc-expression-index="2"[^>]*>4<\/span><\/span>/);
  assert.doesNotMatch(html, /3\/4/);
});

test('the division symbol stays inline, including inside a fraction denominator', () => {
  const inlineDivision = markup('1÷2');
  assert.doesNotMatch(inlineDivision, /calc-expression-fraction/);
  assert.match(inlineDivision, />÷</);

  const fractionWithDivisionInDenominator = markup('(3)/(1÷2)');
  assert.equal((fractionWithDivisionInDenominator.match(/calc-expression-fraction/g) ?? []).length, 1);
  assert.match(fractionWithDivisionInDenominator, />÷</);

  const vars = { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 };
  assert.equal(evaluateCalculatorExpression('3÷4', 'deg', vars), 0.75);
  assert.equal(evaluateCalculatorExpression('(3)/(1÷2)', 'deg', vars), 6);
});

test('the fraction key stays separate from the division key and typed slash', async () => {
  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /case 'fraction': \{[\s\S]*fractionTemplateForInsertion/);
  assert.match(source, /if \(s === '\(\)\/\(\)'\) return \{ slashIndex: start \+ 2/);
  assert.match(source, /if \(s === '\(\(\)\/\(\)\)'\) return \{ slashIndex: start \+ 3/);
  assert.match(source, /'\/': '÷'/);
  assert.match(source, /if \(e\.key === '\/'\) \{ e\.preventDefault\(\); insert\('÷'\); return; \}/);
});

test('incomplete and nested division expressions remain renderable', () => {
  assert.match(markup('3/'), /calc-fraction-denominator/);
  assert.match(markup('()/()'), /calc-expression-fraction/);
  assert.match(markup('(1+2)/(3+4)'), /calc-expression-fraction/);
  assert.match(markup('3/4/5'), /calc-expression-fraction/);
});

test('multiplication keeps its fraction visually separate without changing grouping', () => {
  const html = markup('1*((2)/(3))');
  assert.equal((html.match(/calc-expression-fraction/g) ?? []).length, 1);
  assert.doesNotMatch(html, /calc-expression-group/);
  assert.match(html, /1<\/span>.*calc-expression-operator.*×.*calc-fraction-numerator/s);

  const groupedArithmetic = markup('2*(((1)/(2)+3))');
  assert.match(groupedArithmetic, /calc-expression-group/);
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
  assert.match(styles, /text-calc-result"\] \.calc-expression-exponent\s*\{[^}]*transform:\s*translateY\(\.28em\)/s);
  assert.match(styles, /\.calculator-inline-history-result \.calc-expression-exponent,\s*\.calculator-history-result \.calc-expression-exponent \{ transform: translateY\(\.28em\); \}/);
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

test('approved scientific keypad keeps the exact control, function, and number row order', async () => {
  assert.deepEqual(SCIENTIFIC_ROWS.map((row) => row.map((key) => key.label)), [
    ['CALC', '∫dx', '↑', '↓', 'x⁻¹', 'Logₓy'],
    ['x/y', '√x', 'x²', 'xʸ', 'Log', 'Ln'],
    ['(−)', '° ′ ″', 'hyp', 'Sin', 'Cos', 'Tan'],
    ['RCL', 'ENG', '(', ')', 'S⇔D', 'M+'],
  ]);
  assert.deepEqual(REFERENCE_NUMBER_ROWS.map((row) => row.map((key) => key.label)), [
    ['7', '8', '9', 'DEL', 'AC'],
    ['4', '5', '6', '×', '÷'],
    ['1', '2', '3', '+', '−'],
    ['0', '.', 'Exp', 'Ans', '='],
  ]);
  assert.deepEqual(REFERENCE_NUMBER_ROWS.map((row) => row.map((key) => key.shift ?? '')), [
    ['CONST', 'CONV', 'SI', '', ''],
    ['MATRIX', 'VECTOR', 'FUNC', 'nPr', 'nCr'],
    ['STAT', 'CMPLX', 'DISTR', '', ''],
    ['COPY', 'PASTE', 'π', 'PreAns', 'History'],
  ]);
  assert.deepEqual(SCIENTIFIC_ROWS[2].map((key) => key.alpha ?? ''), ['a', 'b', 'c', 'd', '', '']);
  assert.equal(resolveCalculatorKeyAction('up', 'primary'), 'up');
  assert.equal(resolveCalculatorKeyAction('down', 'primary'), 'down');
  assert.deepEqual(consumeCalculatorModifier(true, false), { modifier: 'shift', shift: false, alpha: false });
  assert.deepEqual(consumeCalculatorModifier(false, true), { modifier: 'alpha', shift: false, alpha: false });
  assert.equal(resolveCalculatorKeyAction('0', 'shift'), 'copy');
  assert.equal(resolveCalculatorKeyAction('.', 'shift'), 'paste');
  assert.equal(resolveCalculatorKeyAction('=', 'shift'), 'history');
  assert.equal(resolveCalculatorKeyAction('exp', 'shift'), 'pi');
  assert.equal(resolveCalculatorKeyAction('7', 'shift'), 'constants');
  assert.equal(resolveCalculatorKeyAction('mr', 'shift'), 'sto');
  assert.equal(resolveCalculatorKeyAction('mr', 'alpha'), 'mc');
  assert.equal(resolveCalculatorKeyAction('m+', 'shift'), 'm-');
  assert.equal(resolveCalculatorKeyAction('integral', 'shift'), 'derivative');
  assert.equal(resolveCalculatorKeyAction('hyp', 'alpha'), 'C');
  assert.equal(resolveCalculatorKeyAction('sin', 'alpha'), 'D');
  assert.equal(SCIENTIFIC_ALPHA_MAP.cos, undefined);
  assert.equal(SCIENTIFIC_ALPHA_MAP.tan, undefined);
  assert.equal(SCIENTIFIC_SHIFT_MAP.fraction, undefined);
  assert.equal(SCIENTIFIC_SHIFT_MAP.del, undefined);
  assert.equal(SCIENTIFIC_SHIFT_MAP.ac, undefined);
  assert.equal(SCIENTIFIC_SHIFT_MAP['+'], undefined);
  assert.equal(SCIENTIFIC_SHIFT_MAP['-'], undefined);
  assert.ok([...Object.values(SCIENTIFIC_SHIFT_MAP), ...Object.values(SCIENTIFIC_ALPHA_MAP)]
    .every((action) => !action.startsWith('unsupported-')));
  assert.equal(resolveCalculatorKeyAction('left', 'primary'), 'left');
  assert.equal(resolveCalculatorKeyAction('right', 'primary'), 'right');
  for (const key of [...SCIENTIFIC_ROWS.flat(), ...REFERENCE_NUMBER_ROWS.flat()]) {
    assert.equal(resolveCalculatorKeyAction(key.id, 'primary'), key.id, `primary ${key.label}`);
    if (key.shift) {
      assert.ok(SCIENTIFIC_SHIFT_MAP[key.id], `SHIFT+${key.label} has an action`);
      assert.equal(resolveCalculatorKeyAction(key.id, 'shift'), SCIENTIFIC_SHIFT_MAP[key.id], `SHIFT+${key.label}`);
    }
    if (key.alpha) {
      assert.ok(SCIENTIFIC_ALPHA_MAP[key.id], `ALPHA+${key.label} has an action`);
      assert.equal(resolveCalculatorKeyAction(key.id, 'alpha'), SCIENTIFIC_ALPHA_MAP[key.id], `ALPHA+${key.label}`);
    }
  }

  const source = await readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8');
  assert.match(source, /data-testid="calc-key-mode"[\s\S]*?>MODE<\/button>/);
  assert.match(source, /data-testid="calc-key-second"[\s\S]*?disabled[^>]*>2nd<\/button>/);
  assert.match(source, /data-calculator-theme=\{st\.theme\}/);
  assert.match(source, /onClick=\{\(\) => moveCaret\(-1\)\}/);
  assert.match(source, /onClick=\{\(\) => moveCaret\(1\)\}/);
  assert.match(source, /case 'up': moveFractionPart\('numerator'\)/);
  assert.match(source, /case 'down': moveFractionPart\('denominator'\)/);
  assert.match(source, /{ROWS\.map\(\(r, i\) =>/);
  assert.doesNotMatch(source, /calculator-scientific-side/);
});

test('derivative key uses the existing evaluator without replacing its engine', () => {
  const vars = { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 };
  assert.ok(Math.abs(evaluateCalculatorExpression('d/dx(x^2, 3)', 'rad', vars) - 6) < 1e-7);
  assert.ok(Math.abs(evaluateCalculatorExpression('d/dx(ln(x), 2)', 'rad', vars) - 0.5) < 1e-7);
  assert.equal(evaluateCalculatorExpression('sin(30)', 'deg', vars), evaluate('sin(30)', 'deg', vars));
  assert.throws(() => evaluateCalculatorExpression('d/dx(x^2)', 'rad', vars), /d\/dx/);
  assert.throws(() => evaluateCalculatorExpression('d/dx(x^2, 1, 2)', 'rad', vars), /فاصلة واحدة/);
  assert.throws(() => evaluateCalculatorExpression(`d/dx(${'.'.repeat(2001)}, 1)`, 'rad', vars), /الحد المسموح/);
});

test('existing advanced-menu examples execute through the current evaluator', () => {
  const vars = { Ans: 0, M: 0, A: 0, B: 0, C: 0, D: 0 };
  const examples: Array<[string, number]> = [
    ['det([[1,2],[3,4]])', -2],
    ['trace([[1,2],[3,4]])', 5],
    ['dot([1,2],[3,4])', 11],
    ['norm([3,4])', 5],
    ['mean([1,2,3,4])', 2.5],
    ['median([1,2,3,4])', 2.5],
    ['std([1,2,3,4])', 1.2909944487358056],
    ['abs(complex(3,4))', 5],
    ['re(complex(3,4))', 3],
    ['im(complex(3,4))', 4],
    ['normalcdf(1.96,0,1)', 0.9750021738917761],
    ['binompdf(10,5,0.5)', 0.24609375],
    ['degToRad(180)', Math.PI],
    ['radToDeg(pi)', 180],
    ['cmToIn(2.54)', 1],
    ['inToCm(1)', 2.54],
    ['gcd(24,18)', 6],
    ['lcm(6,8)', 24],
    ['nPr(5,2)', 20],
    ['nCr(5,2)', 10],
    ['integral(x^2,0,1)', 1 / 3],
    ['3/4', 0.75],
  ];
  for (const [expression, expected] of examples) {
    assert.ok(Math.abs(evaluate(expression, 'deg', vars) - expected) < 1e-10, expression);
  }
});
