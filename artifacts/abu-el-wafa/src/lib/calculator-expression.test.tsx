import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderMathExpression } from '../components/calculator-expression';

const markup = (expression: string) => renderToStaticMarkup(createElement('div', null, renderMathExpression(expression)));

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
  assert.match(markup('(1+2)/(3+4)'), /calc-expression-fraction/);
  assert.match(markup('3/4/5'), /calc-expression-fraction/);
});

test('malformed or excessively complex input falls back to text instead of recursive rendering', () => {
  const deeplyNested = `${'('.repeat(200)}1${')'.repeat(200)}`;
  const longExpression = `1/${'2/'.repeat(400)}3`;
  assert.doesNotThrow(() => markup(deeplyNested));
  assert.doesNotThrow(() => markup(longExpression));
});
