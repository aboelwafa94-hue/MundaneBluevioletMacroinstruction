import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  clampFloatingBubblePosition,
  floatingBubblesShouldGroup,
  separateFloatingBubblePositions,
  shouldAutoCollapseFloatingWindow,
} from './floating-bubble-layout.mjs';

test('floating bubbles remain reachable inside the viewport', () => {
  assert.deepEqual(
    clampFloatingBubblePosition({ x: -80, y: -10 }, { width: 320, height: 240 }),
    { x: 8, y: 8 },
  );
  assert.deepEqual(
    clampFloatingBubblePosition({ x: 900, y: 900 }, { width: 320, height: 240 }),
    { x: 264, y: 184 },
  );
});

test('bubbles group only when the dragged bubble reaches the merge target', () => {
  assert.equal(floatingBubblesShouldGroup({ x: 100, y: 100 }, { x: 150, y: 100 }), true);
  assert.equal(floatingBubblesShouldGroup({ x: 100, y: 100 }, { x: 160, y: 100 }), false);
  assert.equal(floatingBubblesShouldGroup(null, { x: 100, y: 100 }), false);
});

test('automatic floating-window collapse happens on the primary PDF unless pinned', () => {
  assert.equal(shouldAutoCollapseFloatingWindow({ primaryPdf: true }), true);
  assert.equal(shouldAutoCollapseFloatingWindow({ primaryPdf: true, pinned: true }), false);
  assert.equal(shouldAutoCollapseFloatingWindow({ primaryPdf: true, fullscreen: true }), true);
  assert.equal(shouldAutoCollapseFloatingWindow({ primaryPdf: false }), false);
});

test('primary PDF pointer interaction wires to auto-collapse and both windows expose pin controls', async () => {
  const [workspace, calculator] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/calculator.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /onPrimaryPdfSurfaceInteract=\{pane === 'primary' \? collapseFloatingWindowsFromPrimaryPdf : undefined\}/);
  assert.match(workspace, /meta\?\.kind === 'pdf' && layer === 'page'\) onPrimaryPdfSurfaceInteract\?\.\(\)/);
  assert.match(workspace, /data-testid="button-pin-floating"/);
  assert.match(calculator, /data-testid="button-pin-calculator"/);
  assert.match(calculator, /aew:calculator-bubble-pinned/);
});

test('primary and floating PDFs have separate fullscreen controls and states', async () => {
  const workspace = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(workspace, /data-testid="button-primary-pdf-fullscreen"/);
  assert.match(workspace, /aew:toggle-primary-pdf-fullscreen/);
  assert.match(workspace, /if \(pane !== 'primary'\) return;/);
  assert.match(workspace, /data-testid="button-floating-pdf-fullscreen"/);
  assert.match(workspace, /data-testid="button-floating-pdf-fullscreen-overlay"/);
  assert.match(workspace, /data-floating-fullscreen=\{floatingPdfFullscreen \? 'true' : 'false'\}/);
  assert.match(workspace, /inset: 0, zIndex: 60/);
});

test('ungrouped bubbles are separated and clamped even near a screen edge', () => {
  const [first, second] = separateFloatingBubblePositions(
    { x: 8, y: 100 },
    { width: 320, height: 240 },
  );
  assert.ok(first.x >= 8 && second.x + 48 <= 312);
  assert.ok(Math.abs(second.x - first.x) > 48);
  assert.equal(first.y, second.y);
});
