import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const appRoot = resolve(import.meta.dirname, '../..');

test('page navigation provides its own numeric keypad without changing calculator input', async () => {
  const [workspace, keypad, calculator, scrubber] = await Promise.all([
    readFile(resolve(appRoot, 'src/pages/workspace.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/components/page-number-input.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/components/calculator.tsx'), 'utf8'),
    readFile(resolve(appRoot, 'src/components/pdf-page-scrubber.tsx'), 'utf8'),
  ]);

  assert.equal((workspace.match(/<PageNumberInput\b/g) ?? []).length, 3,
    'the regular toolbar, compact reader controls, and fullscreen page jump share the keypad');
  assert.match(keypad, /inputMode="none"/);
  assert.match(keypad, /role="dialog"/);
  assert.match(keypad, /toolbarPopoverPosition\(/);
  assert.match(keypad, /document\.fullscreenElement/);
  assert.match(keypad, /input\.form\?\.requestSubmit\(\)/);
  assert.match(keypad, /event\.currentTarget\.select\(\)/);
  assert.match(keypad, /onPointerDown=\{\(event\) => event\.preventDefault\(\)\}/);
  assert.match(keypad, /keyButton\('⌫'/);
  assert.match(keypad, /button-page-number-keypad-submit/);
  assert.doesNotMatch(calculator, /PageNumberInput|page-number-keypad/);
  assert.match(scrubber, /data-testid="pdf-scrubber-page-keypad"/);
  assert.match(scrubber, /data-testid="input-pdf-scrubber-page"/);
  assert.match(scrubber, /data-testid="button-pdf-scrubber-page-submit"/);
  assert.match(scrubber, /openPageInput\(\)/);
  assert.doesNotMatch(workspace, /onRequestPageInput=/);
});
