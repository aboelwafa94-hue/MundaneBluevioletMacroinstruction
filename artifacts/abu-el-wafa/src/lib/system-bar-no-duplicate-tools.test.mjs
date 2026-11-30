import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const bar = readFileSync(new URL('../components/system-control-bar-window.tsx', import.meta.url), 'utf8');
const adapter = readFileSync(new URL('../components/overlay-app-toolbar.tsx', import.meta.url), 'utf8');

test('system bar no longer duplicates the drawing tool block', () => {
  for (const id of ['button-overlay-tool-', 'select-overlay-brush', 'input-overlay-color', 'range-overlay-width']) {
    assert.ok(!bar.includes(id), id);
  }
});

test('system bar keeps windows actions and overlay mode/visibility/undo/clear', () => {
  for (const id of ['button-system-bar-overlay-mode', 'button-system-bar-overlay-visibility', 'button-overlay-undo', 'button-overlay-clear']) {
    assert.ok(bar.includes(id), id);
  }
});

test('overlay tool settings sync from the app bar via the shared overlay tool storage and event', () => {
  const win = readFileSync(new URL('../components/desktop-drawing-overlay-window.tsx', import.meta.url), 'utf8');
  assert.match(win, /writeDesktopOverlayToolSettings\(sync\.tool\)/);
  assert.match(win, /emit\('desktop-overlay-tool-settings', sync\.tool\)/);
  assert.match(adapter, /overlayToolSettingsFromApp/);
});
