import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const assetsDirectory = fileURLToPath(new URL('../dist/public/assets/', import.meta.url));
const workerAssets = readdirSync(assetsDirectory).filter((name) => /^pdf-worker-entry-.+\.js$/.test(name));
assert.equal(workerAssets.length, 1, `Expected one bundled PDF worker, found ${workerAssets.length}`);

const workerSource = readFileSync(join(assetsDirectory, workerAssets[0]), 'utf8');
const polyfillIndex = workerSource.indexOf('Object.defineProperty(Uint8Array.prototype,"toHex"');
const functionDeclaration = /function\s+([\w$]+)\(\)\{/.exec(workerSource);
const installCallIndex = functionDeclaration
  ? workerSource.indexOf(`${functionDeclaration[1]}();`, functionDeclaration.index + functionDeclaration[0].length)
  : -1;
const fallbackIndex = workerSource.indexOf('padStart(2,"0")');
const fingerprintStart = workerSource.indexOf('get fingerprints');
const fingerprintIndex = fingerprintStart < 0 ? -1 : workerSource.indexOf('.toHex()', fingerprintStart);

assert.ok(polyfillIndex >= 0, 'Bundled worker is missing the Uint8Array.toHex compatibility implementation');
assert.ok(fallbackIndex >= 0 && fallbackIndex < installCallIndex, 'Bundled worker compatibility implementation is incomplete');
assert.ok(installCallIndex > polyfillIndex && fingerprintIndex > installCallIndex, 'PDF.js fingerprint call appears before the compatibility implementation');
console.log(`Verified Uint8Array.toHex compatibility precedes PDF.js fingerprinting in ${workerAssets[0]}`);
