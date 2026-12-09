import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const toolbar = readFileSync(new URL('../components/floating-toolbar.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

test('radial active tool ring is white + gold, not the dark ring', () => {
  assert.match(css, /Radial active tool: unmistakable white \+ gold ring/);
  assert.match(css, /\[data-radial-modern-3d="true"\]\.radial-tool-button\[data-active="true"\][\s\S]*?hsl\(43 96% 56%\)/);
});

test('an active laser lets other tool taps select and exit pointer mode', () => {
  assert.match(toolbar, /else if \(p\.presenterOn && entry\.id !== 'laser'\)\s*\{\s*entry\.onClick\(\);\s*closeAfterSelection\(\);/);
  assert.match(toolbar, /else if \(entry\.option && entry\.active\) toggleFly\(entry\.option, event\)/);
});

test('tool popup dismisses on an outside pointerdown in the capture phase', () => {
  assert.match(toolbar, /document\.addEventListener\('pointerdown', onDown, true\)/);
  assert.match(toolbar, /document\.removeEventListener\('pointerdown', onDown, true\)/);
});

test('outside-tap dismiss keeps the popup open for taps inside it and its nested portals', () => {
  assert.match(toolbar, /data-testid="radial-tool-options"/);
  assert.match(toolbar, /insideNestedPortal/);
});
