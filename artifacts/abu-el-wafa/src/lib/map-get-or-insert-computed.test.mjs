import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  installMapGetOrInsertComputed,
  mapGetOrInsertComputedWorks,
} from './map-get-or-insert-computed.js';

test('Map compatibility fills the missing WebView API and preserves get-or-insert semantics', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Map.prototype, 'getOrInsertComputed');
  try {
    delete Map.prototype.getOrInsertComputed;
    assert.equal(installMapGetOrInsertComputed(), true);

    const map = new Map([['present', undefined]]);
    let calls = 0;
    assert.equal(map.getOrInsertComputed('present', () => {
      calls += 1;
      return 'wrong';
    }), undefined);
    assert.equal(map.getOrInsertComputed('new-key', (key) => {
      calls += 1;
      return `${key}:value`;
    }), 'new-key:value');
    assert.equal(map.get('new-key'), 'new-key:value');
    assert.equal(calls, 1);
    assert.equal(mapGetOrInsertComputedWorks(), true);
  } finally {
    if (descriptor) Object.defineProperty(Map.prototype, 'getOrInsertComputed', descriptor);
    else delete Map.prototype.getOrInsertComputed;
  }
});

test('Map compatibility validates callback and receiver and does not insert after callback throws', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Map.prototype, 'getOrInsertComputed');
  try {
    delete Map.prototype.getOrInsertComputed;
    installMapGetOrInsertComputed();
    const map = new Map();
    assert.throws(() => map.getOrInsertComputed('bad-callback', null), TypeError);
    assert.throws(() => Map.prototype.getOrInsertComputed.call({}, 'invalid-receiver', () => 1), TypeError);
    assert.throws(() => map.getOrInsertComputed('throwing', () => { throw new Error('callback'); }), /callback/);
    assert.equal(map.has('throwing'), false);
  } finally {
    if (descriptor) Object.defineProperty(Map.prototype, 'getOrInsertComputed', descriptor);
    else delete Map.prototype.getOrInsertComputed;
  }
});

test('PDF.js runtime compatibility is installed before the main module and worker', () => {
  const pdfSource = readFileSync(new URL('./pdf.ts', import.meta.url), 'utf8');
  const workerSource = readFileSync(new URL('./pdf-worker-entry.ts', import.meta.url), 'utf8');
  const mainPdfJs = pdfSource.indexOf("from 'pdfjs-dist/legacy/build/pdf.mjs'");
  const pdfWorker = workerSource.indexOf("import 'pdfjs-dist/legacy/build/pdf.worker.min.mjs'");
  assert.ok(mainPdfJs > pdfSource.indexOf("from './map-get-or-insert-computed.js'"));
  assert.ok(mainPdfJs > pdfSource.indexOf("from './uint8array-to-hex.js'"));
  assert.ok(pdfWorker > workerSource.indexOf("import './map-get-or-insert-computed.js'"));
  assert.ok(pdfWorker > workerSource.indexOf("import './uint8array-to-hex.js'"));
});
