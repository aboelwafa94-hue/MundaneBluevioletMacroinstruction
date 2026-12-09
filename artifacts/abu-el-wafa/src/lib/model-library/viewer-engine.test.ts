import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '../../..');

test('the viewer runs fully offline: no external links, decoder files are bundled in the app', () => {
  const engine = readFileSync(path.join(root, 'src/lib/model-library/viewer-engine.ts'), 'utf8');
  assert.equal(/https?:\/\//.test(engine), false, 'engine must not reference any URL');
  assert.equal(/\b(fetch|XMLHttpRequest|WebSocket)\b/.test(engine), false, 'engine does no network calls itself');
  for (const file of ['draco_wasm_wrapper.js', 'draco_decoder.wasm']) {
    const full = path.join(root, 'public/draco', file);
    assert.ok(existsSync(full) && statSync(full).size > 10_000, `${file} is bundled`);
  }
  assert.ok(existsSync(path.join(root, 'public/draco/THREE-LICENSE.txt')));
});

test('the viewer keeps its light-weight rules for the weak PC', () => {
  const engine = readFileSync(path.join(root, 'src/lib/model-library/viewer-engine.ts'), 'utf8');
  assert.match(engine, /antialias: false/);
  assert.match(engine, /powerPreference: 'low-power'/);
  assert.match(engine, /Math\.min\(typeof devicePixelRatio === 'number' \? devicePixelRatio : 1, 1\.5\)/);
  assert.match(engine, /enableDamping = false/);
  assert.match(engine, /maxPolarAngle = Math\.PI/);
  assert.match(engine, /forceContextLoss\(\)/);
  assert.match(engine, /skeleton\?\.dispose\(\)/);
});

test('the CSP already allows what the viewer needs and no frame or remote source was added', () => {
  const conf = JSON.parse(readFileSync(path.join(root, 'src-tauri/tauri.conf.json'), 'utf8')) as { app: { security: { csp: string } } };
  const csp = conf.app.security.csp;
  assert.match(csp, /worker-src 'self' blob:/);
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.equal(/https?:\/\/(?!tauri\.localhost|ipc\.localhost)/.test(csp), false);
});
