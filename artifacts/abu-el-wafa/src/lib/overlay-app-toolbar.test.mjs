import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../components/overlay-app-toolbar.tsx', import.meta.url), 'utf8');
const overlayLib = readFileSync(new URL('./desktop-drawing-overlay.ts', import.meta.url), 'utf8');

test('adapter mounts the real FloatingToolbar with the workspace storage keys', () => {
  assert.match(src, /<FloatingToolbar/);
  for (const key of ["'aew:tools'", "'aew:toolbar-presentation'", 'DRAWING_TOOL_SETTINGS_KEY', 'SHAPE_TOOL_SETTINGS_KEY', 'QUICK_COLORS_KEY', 'SMART_DOCK_KEY']) {
    assert.ok(src.includes(key), key);
  }
});

test('adapter keeps its own toolbar position so the app bar and overlay bar do not fight', () => {
  assert.match(src, /OVERLAY_TB_KEY = 'aew:desktop-overlay:app-toolbar:v1'/);
  assert.match(src, /dock: 'bottom'/);
});

test('document-only features are inert in the overlay', () => {
  assert.match(src, /canUseTeacherTools=\{false\}/);
  assert.match(src, /canExportAnnotatedPdf=\{false\}/);
  assert.match(src, /canUseGeometryTools=\{false\}/);
});

test('overlay accepts shapes and text from the app bar', () => {
  assert.match(overlayLib, /'text', \.\.\.SHAPES/);
});
