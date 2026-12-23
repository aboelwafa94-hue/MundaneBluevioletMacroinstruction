import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const workspace = readFileSync(fileURLToPath(new URL('../pages/workspace.tsx', import.meta.url)), 'utf8');

test('PDF page surfaces render without a frame or drop shadow', () => {
  assert.match(workspace, /const isPdfPageSurface = p\.kind === 'pdf' && p\.layer === 'page'/);
  assert.match(workspace, /: isPdfPageSurface\s*\? 'rounded-\[2px\] shadow-none'/);
  assert.match(workspace, /boxShadow: isPdfPageSurface \? 'none' : undefined/);
  assert.match(workspace, /p\.current && !isPdfPageSurface && !p\.bookMode && !p\.fullBleed/);
  assert.doesNotMatch(workspace, /softenAndroidFullscreenPdfEdge/);
});
