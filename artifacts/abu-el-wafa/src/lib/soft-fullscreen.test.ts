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
  assert.match(src, /if \(isAndroidAppRuntime\(isTauri\(\)\)\) \{\s*setSoftFullscreen\(true\);\s*syncNativeWindowFullscreen\(true\);/);
  assert.match(src, /if \(getSoftFullscreen\(\)\) \{\s*setSoftFullscreen\(false\);\s*syncNativeWindowFullscreen\(false\);\s*return;/);
  assert.match(src, /setSoftFullscreen\(false\);\s*syncNativeWindowFullscreen\(false\);\s*if \(document\.fullscreenElement\) void document\.exitFullscreen\(\)\.catch\(\(\) => undefined\);\s*navigate\('\/'\);/);
});

import { readFileSync as readSrc } from 'node:fs';
test('PowerPoint slide arrows sit against both screen edges, partly tucked', () => {
  const src = readSrc(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  const prev = src.slice(src.indexOf('button-pptx-previous-slide-edge'), src.indexOf('button-pptx-previous-slide-edge') + 900);
  const next = src.slice(src.indexOf('button-pptx-next-slide-edge'), src.indexOf('button-pptx-next-slide-edge') + 900);
  assert.match(prev, /translate-x-3/);
  assert.doesNotMatch(prev, /mr-14/);
  assert.match(next, /-translate-x-3/);
});
