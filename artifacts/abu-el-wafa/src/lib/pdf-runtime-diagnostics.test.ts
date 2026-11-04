import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PDF_RUNTIME_DIAGNOSTICS_KEY,
  pdfRuntimeReport,
  readPdfRuntimeEvents,
  recordPdfImportFailure,
  type PdfRuntimeInfo,
} from './pdf-runtime-diagnostics';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

test('PDF import diagnostics identify the fingerprint byte type without storing filename or file contents', () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldWarn = console.warn;
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  console.warn = () => {};
  try {
    const runtime: PdfRuntimeInfo = {
      appRuntime: 'tauri-desktop',
      appVersion: '1.0.0',
      os: 'Windows NT 10.0',
      engine: 'WebView2 / Edge',
      engineVersion: '125.0.0.0',
      pdfjsVersion: '6.4.299',
      nativeUint8ArrayToHex: false,
      effectiveUint8ArrayToHex: true,
      uint8ArrayToHexWorks: true,
      nativeMapGetOrInsertComputed: false,
      effectiveMapGetOrInsertComputed: true,
      mapGetOrInsertComputedWorks: true,
    };
    recordPdfImportFailure(
      new Error('a.toHex is not a function in confidential-exam.pdf: %PDF-1.7 private bytes'),
      'library-import',
      runtime,
    );
    const raw = storage.getItem(PDF_RUNTIME_DIAGNOSTICS_KEY) ?? '';
    assert.doesNotMatch(raw, /confidential-exam|%PDF-1\.7|private bytes/);
    const events = readPdfRuntimeEvents();
    assert.equal(events.at(-1)?.code, 'pdfjs-fingerprint-tohex-unavailable');
    assert.equal(events.at(-1)?.valueType, 'Uint8Array PDF fingerprint bytes');
    assert.equal(pdfRuntimeReport(runtime).dataPolicy.includes('No filenames'), true);
  } finally {
    console.warn = oldWarn;
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('PDF page-render diagnostics classify the unsupported Map API without storing document data', async () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldWarn = console.warn;
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  console.warn = () => {};
  try {
    const { recordPdfRenderFailure } = await import('./pdf-runtime-diagnostics');
    const runtime: PdfRuntimeInfo = {
      appRuntime: 'tauri-desktop', appVersion: '1.0.0', os: 'Windows NT 10.0',
      engine: 'WebView2 / Edge', engineVersion: '125.0.0.0', pdfjsVersion: '6.4.299',
      nativeUint8ArrayToHex: false, effectiveUint8ArrayToHex: true, uint8ArrayToHexWorks: true,
      nativeMapGetOrInsertComputed: false, effectiveMapGetOrInsertComputed: true, mapGetOrInsertComputedWorks: true,
    };
    recordPdfRenderFailure(
      new TypeError('this[#t].getOrInsertComputed is not a function in private-document-name.pdf'),
      runtime,
    );
    const raw = storage.getItem(PDF_RUNTIME_DIAGNOSTICS_KEY) ?? '';
    assert.doesNotMatch(raw, /private-document-name/);
    const event = readPdfRuntimeEvents().at(-1);
    assert.equal(event?.source, 'page-render');
    assert.equal(event?.code, 'pdfjs-map-get-or-insert-computed-unavailable');
    assert.equal(event?.valueType, 'Map PDF.js cache');
    assert.equal(event?.runtime.nativeMapGetOrInsertComputed, false);
  } finally {
    console.warn = oldWarn;
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
