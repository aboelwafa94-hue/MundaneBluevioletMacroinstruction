import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const publicRoot = path.join(root, 'public', 'ocr');
const coreOut = path.join(publicRoot, 'core');
const langOut = path.join(publicRoot, 'lang', '4.0.0_best_int');
await Promise.all([mkdir(coreOut, { recursive: true }), mkdir(langOut, { recursive: true })]);

const packageDirectory = (name, from = import.meta.url) => {
  const fromRequire = createRequire(from);
  let candidate = path.dirname(fromRequire.resolve(name));
  while (candidate !== path.dirname(candidate)) {
    try {
      const metadata = JSON.parse(require('node:fs').readFileSync(path.join(candidate, 'package.json'), 'utf8'));
      if (metadata.name === name) return candidate;
    } catch { /* Continue walking up from a package entry point such as src/index.js. */ }
    candidate = path.dirname(candidate);
  }
  throw new Error(`Could not locate package root for ${name}`);
};
const tesseractDir = packageDirectory('tesseract.js');
const worker = path.join(tesseractDir, 'dist', 'worker.min.js');
const coreDir = packageDirectory('tesseract.js-core', path.join(tesseractDir, 'package.json'));
const englishDir = path.join(packageDirectory('@tesseract.js-data/eng'), '4.0.0_best_int');
const arabicDir = path.join(packageDirectory('@tesseract.js-data/ara'), '4.0.0_best_int');

await copyFile(worker, path.join(publicRoot, 'worker.min.js'));

// Include a SIMD core for current WebView2, relaxed-SIMD where supported, and a
// scalar fallback for older browsers. LSTM-only variants are sufficient for
// the bundled English and Arabic models.
const coreFiles = [
  'tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm',
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-lstm.wasm',
];
await Promise.all(coreFiles.map((file) => copyFile(path.join(coreDir, file), path.join(coreOut, file))));
await Promise.all([
  copyFile(path.join(englishDir, 'eng.traineddata.gz'), path.join(langOut, 'eng.traineddata.gz')),
  copyFile(path.join(arabicDir, 'ara.traineddata.gz'), path.join(langOut, 'ara.traineddata.gz')),
]);

const [coreLicense, enginePackage, englishPackage, arabicPackage] = await Promise.all([
  readFile(path.join(coreDir, 'LICENSE'), 'utf8'),
  readFile(path.join(packageDirectory('tesseract.js'), 'package.json'), 'utf8').then(JSON.parse),
  readFile(path.join(packageDirectory('@tesseract.js-data/eng'), 'package.json'), 'utf8').then(JSON.parse),
  readFile(path.join(packageDirectory('@tesseract.js-data/ara'), 'package.json'), 'utf8').then(JSON.parse),
]);
const licenseNotice = [
  `tesseract.js ${enginePackage.version} — ${enginePackage.license}`,
  `tesseract.js-core ${JSON.parse(await readFile(path.join(coreDir, 'package.json'), 'utf8')).version} — Apache-2.0`,
  `English OCR data ${englishPackage.version} — ${englishPackage.license}`,
  `Arabic OCR data ${arabicPackage.version} — ${arabicPackage.license}`,
  '',
  'The OCR models and runtime are distributed locally with Abu El Wafa Studio.',
  'Model assets are used only on this device and are not sent to a remote service.',
  '',
  'tesseract.js-core license excerpt:',
  coreLicense,
].join('\n');
await writeFile(path.join(publicRoot, 'THIRD-PARTY-LICENSES.txt'), licenseNotice);
