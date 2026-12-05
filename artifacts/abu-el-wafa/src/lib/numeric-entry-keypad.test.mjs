import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('the application keypad covers numeric inputs and prevents the native onscreen keyboard', async () => {
  const component = await readFile(new URL('../components/numeric-entry-keypad.tsx', import.meta.url), 'utf8');
  const app = await readFile(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(component, /input\[type=\"number\"\], input\[inputmode=\"numeric\"\], input\[inputmode=\"decimal\"\]/);
  assert.match(component, /input\.inputMode = 'none'/);
  assert.match(component, /data-testid=\"numeric-entry-keypad\"/);
  assert.match(component, /document\.addEventListener\('focusin', onFocusIn, true\)/);
  assert.match(app, /<NumericEntryKeypad \/>/);
});

test('selected-page fields opt into comma and range-separator keys', async () => {
  const pdf = await readFile(new URL('../components/pdf-annotation-export-dialog.tsx', import.meta.url), 'utf8');
  const board = await readFile(new URL('../components/whiteboard-export-dialog.tsx', import.meta.url), 'utf8');
  assert.match(pdf, /data-numeric-keypad-mode=\"page-list\"/);
  assert.match(board, /data-numeric-keypad-mode=\"page-list\"/);
});
