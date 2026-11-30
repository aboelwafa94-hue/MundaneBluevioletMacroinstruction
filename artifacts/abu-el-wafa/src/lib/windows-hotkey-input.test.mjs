import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rust = readFileSync(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');

test('SendInput struct is 40 bytes on x64 so Windows accepts shortcuts', () => {
  assert.match(rust, /padding: \[u64; 4\]/);
  assert.doesNotMatch(rust, /padding: \[u64; 3\]/);
});

test('Windows shortcut keys are held briefly and the Win key is an extended key', () => {
  assert.match(rust, /from_millis\(60\)/);
  assert.match(rust, /EXTENDED/);
});

test('start, desktop, recent and switch actions are routed through the hotkey sender', () => {
  assert.match(rust, /"start-menu" => send_windows_hotkey\(&\[\], 0x5B\)/);
  assert.match(rust, /"desktop" => send_windows_hotkey\(&\[0x5B\], 0x44\)/);
  assert.match(rust, /"recent-apps" => send_windows_hotkey\(&\[0x5B\], 0x09\)/);
  assert.match(rust, /"switch-app" => send_windows_hotkey\(&\[0x12\], 0x09\)/);
});
