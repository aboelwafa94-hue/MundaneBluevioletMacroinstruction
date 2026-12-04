import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../components/overlay-app-toolbar.tsx', import.meta.url), 'utf8');
const overlayLib = readFileSync(new URL('./desktop-drawing-overlay.ts', import.meta.url), 'utf8');

test('adapter mounts the real FloatingToolbar with the workspace storage keys', () => {
  assert.match(src, /<FloatingToolbar/);
  assert.match(src, /<TooltipProvider/);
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

const win = readFileSync(new URL('../components/desktop-drawing-overlay-window.tsx', import.meta.url), 'utf8');

test('overlay window shows the app toolbar in drawing mode and keeps the old bar behind its toggle', () => {
  assert.match(win, /showAppToolbar = !toolbarSettings\.enabled && status\.open && status\.visible && status\.mode === 'drawing'/);
  assert.match(win, /<OverlayAppToolbar/);
  assert.match(win, /<DesktopOverlayFloatingToolbar/);
  assert.match(win, /data-testid="overlay-app-interact"/);
  assert.match(win, /desktop_overlay_set_mode', \{ mode: 'interaction' \}/);
});

test('icon-only buttons show their label as a tooltip', () => {
  const tip = readFileSync(new URL('../components/icon-tooltip-button.tsx', import.meta.url), 'utf8');
  assert.match(tip, /role="tooltip"/);
  assert.match(tip, /group-hover\/tip:opacity-100/);
});
