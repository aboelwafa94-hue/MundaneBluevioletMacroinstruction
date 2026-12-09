import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rust = readFileSync(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');

test('closing the main window destroys the system bar and overlays and exits the app (Windows)', () => {
  const start = rust.indexOf('let builder = builder.on_window_event');
  assert.ok(start > 0, 'on_window_event handler exists');
  assert.match(rust.slice(start - 80, start), /#\[cfg\(target_os = "windows"\)\]/);
  const setup = rust.indexOf('let builder = builder.setup', start);
  const body = rust.slice(start, setup);
  assert.match(body, /window\.label\(\) != "main"/);
  assert.match(body, /WindowEvent::CloseRequested \{ api, \.\. \}/);
  assert.match(body, /window\.emit\("app-close-flush", \(\)\)/);
  assert.match(body, /Duration::from_millis\(1500\)/);
  assert.match(body, /matches!\(event, tauri::WindowEvent::CloseRequested \{ \.\. \} \| tauri::WindowEvent::Destroyed\)/);
  const cleanupStart = rust.indexOf('fn exit_whole_app');
  const cleanupEnd = rust.indexOf('#[tauri::command]', cleanupStart);
  const cleanup = rust.slice(cleanupStart, cleanupEnd);
  assert.match(cleanup, /"system-control-bar"/);
  assert.match(cleanup, /desktop-drawing-overlay-/);
  assert.match(cleanup, /app\.exit\(0\)/);
});
