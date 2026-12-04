import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rust = readFileSync(new URL('../../src-tauri/src/lib.rs', import.meta.url), 'utf8');
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');

test('window-creating Tauri commands are async so they never block the main thread', () => {
  for (const name of ['system_bar_open', 'desktop_overlay_open', 'desktop_overlay_refresh', 'system_bar_action']) {
    assert.match(rust, new RegExp(`async fn ${name}\\(`), `${name} must be async`);
  }
});

test('system control bar opens after the first paint, not synchronously at mount', () => {
  assert.match(app, /window\.setTimeout\(\(\) => \{\s*void invoke\('system_bar_open'\)/);
  assert.match(app, /window\.clearTimeout\(timer\)/);
});
