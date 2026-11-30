import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rust = readFileSync(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');

test('closing the main window destroys the system bar and overlays and exits the app (Windows)', () => {
  const start = rust.indexOf('let builder = builder.on_window_event');
  assert.ok(start > 0, 'on_window_event handler exists');
  assert.match(rust.slice(start - 80, start), /#\[cfg\(target_os = "windows"\)\]/);
  const body = rust.slice(start, start + 800);
  assert.match(body, /window\.label\(\) != "main"/);
  assert.match(body, /CloseRequested \{ \.\. \} \| tauri::WindowEvent::Destroyed/);
  assert.match(body, /"system-control-bar"/);
  assert.match(body, /desktop-drawing-overlay-/);
  assert.match(body, /app\.exit\(0\)/);
});
