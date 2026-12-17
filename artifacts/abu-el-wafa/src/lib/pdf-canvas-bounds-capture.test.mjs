import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('./pdf-canvas-bounds-capture.ts', import.meta.url), 'utf8');

test('page-boundary diagnostics observe scroll passively without changing input or layout', () => {
  assert.match(source, /document\.addEventListener\('scroll', onScrollCapture, \{ capture: true, passive: true \}\)/);
  assert.doesNotMatch(source, /\.preventDefault\s*\(|\.stopPropagation\s*\(|\.scrollTo\s*\(|\.scrollTop\s*=/);
  assert.doesNotMatch(source, /\.style\s*\.\s*[A-Za-z]+\s*=|\.setAttribute\s*\(/);
});

test('page-boundary diagnostics are throttled and inspect only intersecting PDF page slots', () => {
  assert.match(source, /ACTIVE_SAMPLE_INTERVAL_MS\s*=\s*160/);
  assert.match(source, /IDLE_BASELINE_INTERVAL_MS\s*=\s*500/);
  assert.match(source, /MAX_VISIBLE_PAGES_PER_SAMPLE\s*=\s*4/);
  assert.match(source, /slot\.dataset\.documentKind !== 'pdf' \|\| slot\.dataset\.pageLayer !== 'page'/);
});

