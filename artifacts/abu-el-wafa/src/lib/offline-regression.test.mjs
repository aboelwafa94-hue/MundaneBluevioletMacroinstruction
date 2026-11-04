import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const source = (path) => readFileSync(new URL(path, root), 'utf8');

test('desktop core document flows have no unrestricted network connection policy', () => {
  const tauri = JSON.parse(source('src-tauri/tauri.conf.json'));
  const csp = tauri.app.security.csp;
  const connect = csp.split(';').map((directive) => directive.trim()).find((directive) => directive.startsWith('connect-src '));
  assert.ok(connect);
  assert.doesNotMatch(connect, /https?:\/\/(?!ipc\.localhost|tauri\.localhost)[^ ]+|\*/);
  assert.match(connect, /'self'/);
  assert.match(connect, /ipc:/);
});

test('PDF and PowerPoint rendering use bundled local modules and a missing OCR engine stays unavailable', () => {
  const pdf = source('src/lib/pdf.ts');
  const pptx = source('src/lib/pptx.ts');
  const menu = source('src/lib/library-quick-actions.mjs');
  assert.match(pdf, /pdfjs-dist/);
  assert.match(pdf, /pdfjs\/cmaps/);
  assert.match(pdf, /pdfjs\/standard_fonts/);
  assert.match(pdf, /pdfjs\/wasm/);
  assert.match(pptx, /import\('pptx-browser'\)/);
  assert.doesNotMatch(pptx, /\bfetch\s*\(/);
  assert.match(menu, /SUPPORTED_LIBRARY_ACTIONS = new Set\(\['pdf', 'pptx', 'folder', 'note', 'image'\]\)/);
  assert.doesNotMatch(menu, /'ocr'/);
});
