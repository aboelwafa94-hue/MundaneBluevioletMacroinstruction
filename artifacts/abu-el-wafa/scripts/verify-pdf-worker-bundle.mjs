import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const assetsDirectory = fileURLToPath(new URL('../dist/public/assets/', import.meta.url));
const workerAssets = readdirSync(assetsDirectory).filter((name) => /^pdf-worker-entry-.+\.js$/.test(name));
assert.equal(workerAssets.length, 1, `Expected one bundled PDF worker, found ${workerAssets.length}`);

const workerSource = readFileSync(join(assetsDirectory, workerAssets[0]), 'utf8');
function verifyCompatibilityPrelude(source, assetName, { worker = false } = {}) {
  const polyfillIndex = source.indexOf('Object.defineProperty(Uint8Array.prototype,"toHex"');
  const fallbackIndex = source.indexOf('padStart(2,"0")');
  const initMatch = polyfillIndex < 0
    ? null
    : /return\s*[\w$]+\(\)\}([\w$]+)\(\);/.exec(source.slice(polyfillIndex, polyfillIndex + 1000));
  const installCallIndex = initMatch ? polyfillIndex + initMatch.index + initMatch[0].lastIndexOf(initMatch[1]) : -1;
  const fingerprintStart = source.indexOf('get fingerprints');

  assert.ok(polyfillIndex >= 0, `${assetName} is missing the Uint8Array.toHex compatibility implementation`);
  assert.ok(fallbackIndex >= 0 && fallbackIndex < polyfillIndex, `${assetName} compatibility implementation is incomplete`);
  assert.ok(installCallIndex > polyfillIndex, `${assetName} does not install the compatibility method before PDF.js initialization`);
  assert.ok(fingerprintStart > installCallIndex, `${assetName} PDF.js code appears before the compatibility initializer`);
  if (worker) {
    const fingerprintCallIndex = source.indexOf('.toHex()', fingerprintStart);
    assert.ok(fingerprintCallIndex > installCallIndex, `${assetName} fingerprint call appears before compatibility initialization`);
  }
}

verifyCompatibilityPrelude(workerSource, workerAssets[0], { worker: true });

function verifyMapCompatibilityPrelude(source, assetName) {
  const install = source.indexOf('Object.defineProperty(Map.prototype,"getOrInsertComputed"');
  const fallback = source.indexOf('Map.prototype.getOrInsertComputed=');
  const pdfjsUsage = source.indexOf('.getOrInsertComputed(', Math.max(install, fallback));
  assert.ok(install >= 0 || fallback >= 0, `${assetName} is missing Map.getOrInsertComputed compatibility`);
  const implementation = install >= 0 ? install : fallback;
  assert.ok(pdfjsUsage > implementation, `${assetName} Map compatibility is not evaluated before PDF.js usage`);
}

function verifyIteratorCompatibility(source, assetName) {
  const iteratorPolyfill = source.indexOf('Abstract class Iterator not directly constructable');
  const iteratorJoin = source.indexOf('Iterator.prototype.join');
  assert.ok(iteratorPolyfill >= 0, `${assetName} is missing the legacy Iterator polyfill`);
  assert.ok(iteratorJoin > iteratorPolyfill, `${assetName} accesses Iterator.prototype.join before the Iterator polyfill`);
}

function verifyPromiseWithResolversCompatibility(source, assetName) {
  const polyfill = source.indexOf('Object.defineProperty(Promise,"withResolvers"');
  const usage = source.indexOf('Promise.withResolvers()', polyfill + 1);
  assert.ok(polyfill >= 0, `${assetName} is missing Promise.withResolvers compatibility`);
  assert.ok(usage > polyfill, `${assetName} uses Promise.withResolvers before its compatibility initializer`);
}

verifyMapCompatibilityPrelude(workerSource, workerAssets[0]);
verifyIteratorCompatibility(workerSource, workerAssets[0]);
verifyPromiseWithResolversCompatibility(workerSource, workerAssets[0]);

// The main-thread entry chunk is hashed from its HTML entry name (main-*.js
// today, index-*.js in older layouts); lazy chunks never carry both markers.
const mainAssets = readdirSync(assetsDirectory).filter((name) => /^(?:index|main)-.+\.js$/.test(name));
const mainCompatibilityAssets = mainAssets.filter((name) => {
  const source = readFileSync(join(assetsDirectory, name), 'utf8');
  return source.includes('Object.defineProperty(Uint8Array.prototype,"toHex"') && source.includes('get fingerprints');
});
assert.ok(mainCompatibilityAssets.length > 0, 'No built PDF.js main bundle contains the compatibility initializer');
for (const assetName of mainCompatibilityAssets) {
  const source = readFileSync(join(assetsDirectory, assetName), 'utf8');
  verifyCompatibilityPrelude(source, assetName);
  verifyMapCompatibilityPrelude(source, assetName);
  verifyIteratorCompatibility(source, assetName);
  verifyPromiseWithResolversCompatibility(source, assetName);
}
console.log(`Verified Promise.withResolvers, Uint8Array.toHex, Map.getOrInsertComputed, and Iterator compatibility in ${mainCompatibilityAssets.join(', ')} and ${workerAssets[0]}`);
