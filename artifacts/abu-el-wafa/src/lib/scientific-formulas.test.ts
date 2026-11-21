import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateScientificFormula,
  FormulaCalculationError,
  formulaCalculationErrorMessage,
  SCIENTIFIC_FORMULAS,
} from './scientific-formulas';

function assertClose(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-10, Math.abs(expected) * 1e-10), `${actual} is not close to ${expected}`);
}

function assertFormulaError(action: () => unknown, code: FormulaCalculationError['code']) {
  assert.throws(action, (error: unknown) => error instanceof FormulaCalculationError && error.code === code);
}

test('catalog entries are bilingual, sourced, and have units and a solution for each variable', () => {
  assert.ok(SCIENTIFIC_FORMULAS.length >= 10);
  assert.equal(new Set(SCIENTIFIC_FORMULAS.map((formula) => formula.id)).size, SCIENTIFIC_FORMULAS.length);
  for (const formula of SCIENTIFIC_FORMULAS) {
    assert.ok(formula.title.ar && formula.title.en, formula.id);
    assert.ok(formula.explanation.ar && formula.explanation.en, formula.id);
    assert.ok(formula.relatedTopic.ar && formula.relatedTopic.en, formula.id);
    assert.ok(formula.source.url.startsWith('https://openstax.org/'), formula.id);
    assert.ok(formula.levels.length > 0, formula.id);
    for (const entry of formula.variables) {
      assert.ok(entry.symbol && entry.unit.ar && entry.unit.en, `${formula.id}:${entry.id}`);
      assert.ok(formula.solutions[entry.id], `${formula.id}:${entry.id} has no solver`);
    }
  }
});

test('all catalog examples calculate the reviewed answer and retain the expected unit', () => {
  for (const formula of SCIENTIFIC_FORMULAS) {
    const result = calculateScientificFormula(formula.id, formula.example.target, formula.example.values);
    assertClose(result.value, formula.example.answer);
    assert.equal(result.target.id, formula.example.target);
    assert.equal(result.target.unit.ar.length > 0, true);
    assert.ok(result.rearrangedExpression.length > 0);
    assert.ok(result.substitutionExpression.length > 0);
  }
});

test('each rearrangement solves back to the original values for every catalog formula', () => {
  for (const formula of SCIENTIFIC_FORMULAS) {
    const allValues = {
      ...formula.example.values,
      [formula.example.target]: formula.example.answer,
    };
    for (const target of formula.variables) {
      const originalValue = allValues[target.id];
      const knownValues = { ...allValues };
      delete knownValues[target.id];
      const recovered = calculateScientificFormula(formula.id, target.id, knownValues);
      assertClose(recovered.value, originalValue);
    }
  }
});

test('Arabic and Persian digits and decimal separators are accepted', () => {
  assertClose(calculateScientificFormula('average-speed', 'speed', { distance: '١٠٠', time: '۲۰' }).value, 5);
  assertClose(calculateScientificFormula('molarity', 'molarity', { moles: '۰٫۵', volume: '٢' }).value, 0.25);
});

test('calculator rejects missing, malformed, non-finite, and out-of-domain values', () => {
  assertFormulaError(() => calculateScientificFormula('average-speed', 'speed', { distance: 100 }), 'missing-value');
  assertFormulaError(() => calculateScientificFormula('average-speed', 'speed', { distance: 'one hundred', time: 20 }), 'invalid-value');
  assertFormulaError(() => calculateScientificFormula('average-speed', 'speed', { distance: Number.POSITIVE_INFINITY, time: 20 }), 'invalid-value');
  assertFormulaError(() => calculateScientificFormula('average-speed', 'speed', { distance: 100, time: 0 }), 'value-out-of-range');
  assertFormulaError(() => calculateScientificFormula('average-speed', 'time', { distance: 100, speed: 0 }), 'undefined-result');
  assertFormulaError(() => calculateScientificFormula('density', 'density', { mass: -1, volume: 2 }), 'value-out-of-range');
});

test('solver reports unknown formulas and unsupported unknowns in Arabic and English', () => {
  assertFormulaError(() => calculateScientificFormula('not-a-formula', 'speed', {}), 'formula-not-found');
  assertFormulaError(() => calculateScientificFormula('average-speed', 'mass', {}), 'unsupported-unknown');
  assert.ok(formulaCalculationErrorMessage('invalid-value', 'ar').includes('أرقام'));
  assert.ok(formulaCalculationErrorMessage('invalid-value', 'en').includes('number'));
});
