import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const workspace = readFileSync(fileURLToPath(new URL('../pages/workspace.tsx', import.meta.url)), 'utf8');

test('active PDF pages keep their shadow without a colored frame', () => {
  assert.match(workspace, /p\.current && !p\.bookMode && !p\.fullBleed && 'shadow-\[0_18px_50px_-18px_hsl\(222_60%_2%\/0\.9\)\]'/);
  assert.match(workspace, /softenAndroidFullscreenPdfEdge[\s\S]*?p\.current[\s\S]*?'0 3px 14px -10px hsl\(222 60% 2% \/ 0\.3\)'/);
  assert.doesNotMatch(workspace, /p\.current && !p\.bookMode && !p\.fullBleed && 'shadow-\[[^\n]*hsl\(var\(--petrol\)/);
});
