import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getSoftFullscreen, isAndroidAppRuntime, setSoftFullscreen, subscribeSoftFullscreen } from './soft-fullscreen.ts';

test('soft fullscreen store notifies once per change', () => {
  let calls = 0;
  const off = subscribeSoftFullscreen(() => { calls += 1; });
  setSoftFullscreen(true);
  setSoftFullscreen(true);
  assert.equal(getSoftFullscreen(), true);
  setSoftFullscreen(false);
  off();
  setSoftFullscreen(true);
  setSoftFullscreen(false);
  assert.equal(calls, 2);
});

test('android app detection needs the android user agent and the tauri runtime', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Tablet)' }, configurable: true });
  assert.equal(isAndroidAppRuntime(true), true);
  assert.equal(isAndroidAppRuntime(false), false);
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, configurable: true });
  assert.equal(isAndroidAppRuntime(true), false);
  if (original) Object.defineProperty(globalThis, 'navigator', original);
});

test('the workspace uses the soft mode on the android app and still exits it everywhere', () => {
  const src = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(src, /const isFullscreen = domFullscreen \|\| softFullscreen;/);
  assert.match(src, /if \(isAndroidAppRuntime\(isTauri\(\)\)\) setSoftFullscreen\(true\);/);
  assert.match(src, /if \(getSoftFullscreen\(\)\) \{ setSoftFullscreen\(false\); return; \}/);
  assert.match(src, /setSoftFullscreen\(false\);\n    if \(document\.fullscreenElement\) void document\.exitFullscreen\(\)\.catch\(\(\) => undefined\);\n    navigate\('\/'\);/);
});
