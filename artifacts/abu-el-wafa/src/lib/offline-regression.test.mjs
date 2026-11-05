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

test('PDF, PowerPoint, and calculator OCR use bundled local code and assets', () => {
  const pdf = source('src/lib/pdf.ts');
  const pptx = source('src/lib/pptx.ts');
  const menu = source('src/lib/library-quick-actions.mjs');
  const calculator = source('src/components/calculator.tsx');
  const scan = source('src/components/calculator-scan-workflow.tsx');
  const assetScript = source('scripts/prepare-ocr-assets.mjs');
  const packageJson = JSON.parse(source('package.json'));
  assert.match(pdf, /pdfjs-dist/);
  assert.match(pdf, /pdfjs\/cmaps/);
  assert.match(pdf, /pdfjs\/standard_fonts/);
  assert.match(pdf, /pdfjs\/wasm/);
  assert.match(pptx, /import\('pptx-browser'\)/);
  assert.doesNotMatch(pptx, /\bfetch\s*\(/);
  assert.match(menu, /SUPPORTED_LIBRARY_ACTIONS = new Set\(\['pdf', 'pptx', 'folder', 'note', 'image'\]\)/);
  assert.doesNotMatch(menu, /'ocr'/);
  assert.equal(packageJson.dependencies['tesseract.js'], '7.0.0');
  assert.equal(packageJson.dependencies['@tesseract.js-data/eng'], '1.0.0');
  assert.equal(packageJson.dependencies['@tesseract.js-data/ara'], '1.0.0');
  assert.match(packageJson.scripts.prebuild, /prepare-ocr-assets/);
  assert.match(packageJson.scripts.predev, /prepare-ocr-assets/);
  assert.match(assetScript, /tesseract-core-simd-lstm\.wasm\.js/);
  assert.match(assetScript, /eng\.traineddata\.gz/);
  assert.match(assetScript, /ara\.traineddata\.gz/);
  assert.match(calculator, /data-testid="calc-tool-scan"/);
  assert.doesNotMatch(calculator, /calc-tool-scan-unavailable/);
  assert.match(scan, /workerPath: `\$\{base\}worker\.min\.js`/);
  assert.match(scan, /corePath: `\$\{base\}core\/`/);
  assert.match(scan, /langPath: `\$\{base\}lang\/4\.0\.0_best_int`/);
  assert.doesNotMatch(scan, /https?:\/\/|cdn\.jsdelivr\.net/);
});
