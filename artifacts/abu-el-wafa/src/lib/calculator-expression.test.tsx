import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fractionNavigationCursor, fractionPartCursor, moveAcrossFractionBoundary, renderMathExpression } from '../components/calculator-expression';

const markup = (expression: string, options: Parameters<typeof renderMathExpression>[1] = {}) =>
  renderToStaticMarkup(createElement('div', null, renderMathExpression(expression, options)));

test('division renders numerator and denominator as a stacked fraction', () => {
  const html = markup('3/4');
  assert.match(html, /calc-expression-fraction/);
  assert.match(html, /calc-fraction-numerator[^>]*>3<\/span>/);
  assert.match(html, /calc-fraction-rule/);
  assert.match(html, /calc-fraction-denominator[^>]*>4<\/span>/);
  assert.doesNotMatch(html, /3\/4/);
});

test('incomplete and nested division expressions remain renderable', () => {
  assert.match(markup('3/'), /calc-fraction-denominator/);
  assert.match(markup('()/()'), /calc-expression-fraction/);
  assert.match(markup('(1+2)/(3+4)'), /calc-expression-fraction/);
  assert.match(markup('3/4/5'), /calc-expression-fraction/);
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

test('malformed or excessively complex input falls back to text instead of recursive rendering', () => {
  const deeplyNested = `${'('.repeat(200)}1${')'.repeat(200)}`;
  const longExpression = `1/${'2/'.repeat(400)}3`;
  assert.doesNotThrow(() => markup(deeplyNested));
  assert.doesNotThrow(() => markup(longExpression));
});
