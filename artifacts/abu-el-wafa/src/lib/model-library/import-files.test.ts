import assert from 'node:assert/strict';
import test from 'node:test';
import { ModelRejectedError, inspectModelBytes } from './gltf-validate';
import { prepareModelFromPickedFiles, type PickedFile } from './import-files';

const file = (relativePath: string, data: Uint8Array | string, size?: number): PickedFile => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return { name: relativePath.split('/').pop()!, relativePath, size: size ?? bytes.length, read: async () => bytes };
};
const png = (() => {
  const out = new Uint8Array(33);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x89504e47);
  view.setUint32(4, 0x0d0a1a0a);
  view.setUint32(12, 0x49484452);
  view.setUint32(16, 32);
  view.setUint32(20, 32);
  return out;
})();
const gltf = JSON.stringify({
  asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ name: 'Part', mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ count: 3 }],
  buffers: [{ uri: 'bin/model.bin', byteLength: 12 }], images: [{ uri: 'textures/a.png' }],
});

test('a picked folder with the model one level down resolves its relative asset folders', async () => {
  const result = await prepareModelFromPickedFiles([
    file('Cell/scene/model.gltf', gltf),
    file('Cell/scene/bin/model.bin', new Uint8Array(12)),
    file('Cell/scene/textures/a.png', png),
    file('Cell/readme.txt', 'ignored, outside the model folder'),
  ]);
  assert.equal(result.fileName, 'model.gltf');
  assert.equal(inspectModelBytes(result.bytes, result.fileName).format, 'gltf');
});

test('a flat multi-file pick works, and one missing file is named', async () => {
  const flat = [file('model.gltf', gltf), file('model.bin', new Uint8Array(12)), file('a.png', png)];
  assert.equal((await prepareModelFromPickedFiles(flat)).fileName, 'model.gltf');
  await assert.rejects(prepareModelFromPickedFiles(flat.slice(0, 2)), (e: unknown) => e instanceof ModelRejectedError && /a\.png/.test(e.message));
});

test('only one model per import, nothing else is accepted, oversize is refused before reading', async () => {
  await assert.rejects(prepareModelFromPickedFiles([file('a.glb', 'x'), file('b.glb', 'x')]), ModelRejectedError);
  await assert.rejects(prepareModelFromPickedFiles([file('a.obj', 'x')]), ModelRejectedError);
  let read = false;
  const big: PickedFile = { name: 'big.glb', relativePath: '', size: 101 * 1024 * 1024, read: async () => { read = true; return new Uint8Array(1); } };
  await assert.rejects(prepareModelFromPickedFiles([big]), (e: unknown) => e instanceof ModelRejectedError && e.reason === 'too-large');
  assert.equal(read, false);
});

test('the 3D models route hides the floating tip card and restores it on leaving', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../../pages/scientific-models.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
  assert.match(page, /setAttribute\('data-hide-floating-tips', 'true'\)/);
  assert.match(page, /removeAttribute\('data-hide-floating-tips'\)/);
  assert.match(css, /data-hide-floating-tips="true"\] \[data-testid="startup-advice-notice"\]/);
});
