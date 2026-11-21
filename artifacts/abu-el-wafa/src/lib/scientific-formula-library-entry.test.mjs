import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path) => readFile(resolve(import.meta.dirname, path), 'utf8');
const app = await read('../App.tsx');
const scientificLibrary = await read('../pages/scientific-library.tsx');
const formulaPage = await read('../pages/scientific-formula-library.tsx');

test('formula library is routed and reachable from the scientific library', () => {
  assert.ok(app.includes('<Route path="/scientific-formulas" component={ScientificFormulaLibrary} />'));
  assert.match(scientificLibrary, /data-testid="button-open-scientific-formulas"[^]*navigate\('\/scientific-formulas'\)/);
});

test('formula page uses the vetted catalog, solver, and existing math renderer', () => {
  assert.ok(formulaPage.includes('SCIENTIFIC_FORMULAS'));
  assert.ok(formulaPage.includes('calculateScientificFormula'));
  assert.ok(formulaPage.includes('renderMathExpression'));
});
