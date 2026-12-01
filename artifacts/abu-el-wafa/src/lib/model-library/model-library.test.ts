import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import {
  MODEL_MAX_IMPORT_BYTES,
  imageDimensions,
  normalizeRelativeAssetPath,
  ModelRejectedError,
  bundleGltfFiles,
  cleanModelName,
  inspectModelBytes,
} from './gltf-validate';
import { MODEL_DB_NAME, deleteModel, filterModels, getModelBytes, importModel, listModels, openModelDb, renameModel, resetModelDbForTests, setModelThumbnail } from './model-store';

function glb(json: object, bin = new Uint8Array(0)): Uint8Array {
  const pad = (data: Uint8Array, fill: number) => {
    const size = Math.ceil(data.length / 4) * 4;
    const out = new Uint8Array(size).fill(fill);
    out.set(data);
    return out;
  };
  const jsonBytes = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const binBytes = pad(bin, 0);
  const total = 12 + 8 + jsonBytes.length + (bin.length ? 8 + binBytes.length : 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  if (bin.length) {
    const at = 20 + jsonBytes.length;
    view.setUint32(at, binBytes.length, true);
    view.setUint32(at + 4, 0x004e4942, true);
    out.set(binBytes, at + 8);
  }
  return out;
}

const triangle = (extra: object = {}) => ({
  asset: { version: '2.0' },
  scene: 0,
  scenes: [{ nodes: [0, 1] }],
  nodes: [{ name: 'Nucleus', mesh: 0 }, { name: 'Wall', mesh: 0 }, { name: 'Group' }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
  accessors: [{ count: 3 }, { count: 3 }],
  buffers: [{ byteLength: 12 }],
  materials: [{}],
  ...extra,
});
const BIN = new Uint8Array(12);

test('a valid GLB is accepted and its parts are listed', () => {
  const info = inspectModelBytes(glb(triangle(), BIN), 'cell.glb');
  assert.equal(info.format, 'glb');
  assert.equal(info.triangles, 1);
  assert.deepEqual(info.partNames, ['Nucleus', 'Wall']);
  assert.equal(info.heavy, false);
});

test('corrupt, truncated, wrong and unsupported files are rejected with a reason', () => {
  const good = glb(triangle(), BIN);
  const reason = (bytes: Uint8Array, name = 'a.glb') => {
    try { inspectModelBytes(bytes, name); } catch (error) { return error instanceof ModelRejectedError ? error.reason : 'other'; }
    return 'accepted';
  };
  assert.equal(reason(good.subarray(0, good.length - 8)), 'corrupt');
  assert.equal(reason(new Uint8Array(0)), 'empty');
  assert.equal(reason(new TextEncoder().encode('not a model at all, just text')), 'not-gltf');
  assert.equal(reason(good, 'a.obj'), 'bad-file-name');
  assert.equal(reason(glb({ asset: { version: '1.0' } })), 'unsupported-version');
  assert.equal(reason(glb(triangle({ buffers: [{ uri: 'https://evil.example/x.bin', byteLength: 12 }] }), BIN)), 'external-resources');
  assert.equal(reason(glb(triangle({ images: [{ uri: 'file:///C:/secret.png' }] }), BIN)), 'external-resources');
  assert.equal(reason(glb(triangle({ extensionsRequired: ['EXT_meshopt_compression'] }), BIN)), 'unsupported-extension');
  assert.equal(reason(glb(triangle({ extensionsRequired: ['KHR_draco_mesh_compression'] }), BIN)), 'accepted');
  assert.equal(reason(glb({ asset: { version: '2.0' } })), 'no-geometry');
  assert.equal(reason(glb(triangle({ accessors: [{ count: 3 }, { count: 3 * 5_000_000 }] }), BIN)), 'too-heavy');
  assert.equal(reason(new Uint8Array(MODEL_MAX_IMPORT_BYTES + 1)), 'too-large');
});

test('large triangle counts are flagged heavy for the weak PC but still accepted', () => {
  const info = inspectModelBytes(glb(triangle({ accessors: [{ count: 3 }, { count: 3 * 700_000 }] }), BIN), 'big.glb');
  assert.equal(info.heavy, true);
});

const png = (width: number, height: number) => {
  const out = new Uint8Array(33);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x89504e47);
  view.setUint32(4, 0x0d0a1a0a);
  view.setUint32(8, 13);
  view.setUint32(12, 0x49484452);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return out;
};
const jpeg = (width: number, height: number) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
const webpLossless = (width: number, height: number) => {
  const out = new Uint8Array(30);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x52494646);
  view.setUint32(8, 0x57454250);
  view.setUint32(12, 0x5650384c);
  view.setUint32(21, ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), true);
  return out;
};
const base64 = (data: Uint8Array) => Buffer.from(data).toString('base64');

test('image headers give decoded size without decoding the image', () => {
  assert.deepEqual(imageDimensions(png(2048, 1024)), { width: 2048, height: 1024, type: 'png' });
  assert.deepEqual(imageDimensions(jpeg(4000, 3000)), { width: 4000, height: 3000, type: 'jpeg' });
  assert.deepEqual(imageDimensions(webpLossless(512, 256)), { width: 512, height: 256, type: 'webp' });
  assert.equal(imageDimensions(new Uint8Array([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), null, 'KTX2 is not decodable here');
});

test('textures are limited by decoded size, not by file size', () => {
  const withImage = (image: Uint8Array, count = 1) => {
    const bin = new Uint8Array(12 + image.length);
    bin.set(image, 12);
    return glb(triangle({
      buffers: [{ byteLength: bin.length }],
      bufferViews: Array.from({ length: count }, () => ({ buffer: 0, byteOffset: 12, byteLength: image.length })),
      images: Array.from({ length: count }, () => ({ bufferView: 0, mimeType: 'image/png' })),
    }), bin);
  };
  const reason = (bytes: Uint8Array) => {
    try { inspectModelBytes(bytes, 'a.glb'); } catch (error) { return error instanceof ModelRejectedError ? error.reason : 'other'; }
    return 'accepted';
  };
  assert.equal(reason(withImage(png(2048, 2048))), 'accepted');
  assert.equal(inspectModelBytes(withImage(png(2048, 1024)), 'a.glb').maxTextureSide, 2048);
  assert.equal(reason(withImage(png(20000, 20000))), 'texture-too-large', 'a 33-byte header can claim 1.6GB of pixels');
  assert.equal(reason(withImage(png(8193, 16))), 'texture-too-large');
  assert.equal(reason(withImage(png(8192, 8192), 3)), 'texture-too-large', 'three 8K textures exceed the memory budget');
  assert.equal(inspectModelBytes(withImage(png(8192, 8192)), 'a.glb').heavy, true);
  assert.equal(reason(withImage(jpeg(30000, 30000))), 'texture-too-large');
  assert.equal(reason(withImage(new Uint8Array(40).fill(7))), 'unsupported-texture');
  const gltf = (uri: string) => new TextEncoder().encode(JSON.stringify({ asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ count: 3 }], images: [{ uri }] }));
  assert.throws(() => inspectModelBytes(gltf(`data:image/png;base64,${base64(png(20000, 20000))}`), 'a.gltf'), (e: unknown) => e instanceof ModelRejectedError && e.reason === 'texture-too-large');
  assert.equal(inspectModelBytes(gltf(`data:image/png;base64,${base64(png(1024, 1024))}`), 'a.gltf').textureBytes > 0, true);
});

test('relative asset paths: ordinary folders work, anything that escapes is refused', () => {
  assert.equal(normalizeRelativeAssetPath('textures/a.png'), 'textures/a.png');
  assert.equal(normalizeRelativeAssetPath('./textures//a%20b.png'), 'textures/a b.png');
  assert.equal(normalizeRelativeAssetPath('textures\\a.png'), 'textures/a.png');
  assert.equal(normalizeRelativeAssetPath('sub/../a.png'), 'a.png');
  for (const bad of ['../a.png', 'sub/../../a.png', '/etc/passwd', 'C:/x.png', 'C:\\x.png', 'https://a.b/x.png', 'file:///x.png', 'data:text/plain,x', '%2e%2e/a.png', '']) {
    assert.equal(normalizeRelativeAssetPath(bad), null, bad);
  }
});

test('glTF with companion files: flat pick, folder pick, case, missing, ambiguous and hostile paths', () => {
  const base = { asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ count: 3 }] };
  const make = (buffers: string, images: string[] = []) => new TextEncoder().encode(JSON.stringify({ ...base, buffers: [{ uri: buffers, byteLength: 12 }], images: images.map((uri) => ({ uri })) }));
  const reasonOf = (fn: () => unknown) => { try { fn(); } catch (error) { return error instanceof ModelRejectedError ? error.reason : 'other'; } return 'accepted'; };
  const pngBytes = png(64, 64);

  // folder layout: model.gltf, buffers/model.bin, textures/Tex A.png
  const folder = new Map([['buffers/model.bin', BIN], ['textures/Tex A.png', pngBytes]]);
  const bundled = bundleGltfFiles(make('buffers/model.bin', ['textures/Tex%20A.png']), folder);
  assert.equal(inspectModelBytes(bundled, 'm.gltf').format, 'gltf');
  // flat pick (names only) still resolves by unique file name
  assert.equal(reasonOf(() => bundleGltfFiles(make('buffers/model.bin', ['textures/Tex%20A.png']), new Map([['model.bin', BIN], ['tex a.png', pngBytes]]))), 'accepted');
  // two files with the same name in different folders and no exact path match
  assert.equal(reasonOf(() => bundleGltfFiles(make('model.bin'), new Map([['a/model.bin', BIN], ['b/model.bin', BIN]]))), 'external-resources');
  assert.equal(reasonOf(() => bundleGltfFiles(make('model.bin'), new Map())), 'external-resources');
  for (const bad of ['../model.bin', 'C:/x.bin', 'https://a.b/x.bin', '/abs/model.bin', 'file:///x.bin']) {
    assert.equal(reasonOf(() => bundleGltfFiles(make(bad), new Map([['model.bin', BIN]]))), 'external-resources', bad);
  }
  assert.equal(reasonOf(() => bundleGltfFiles(make('model.bin', ['t.tga']), new Map([['model.bin', BIN], ['t.tga', pngBytes]]))), 'unsupported-texture');
});

test('names are cleaned', () => {
  assert.equal(cleanModelName('  خلية/نباتية: v2.GLB '), 'خلية نباتية v2');
  assert.equal(cleanModelName('..\\..\\evil.glb'), '.. .. evil');
});

test('store: import, list, rename, thumbnail, read back and delete, in its own database', async () => {
  resetModelDbForTests();
  const factory = new IDBFactory();
  await openModelDb(factory);
  const bytes = glb(triangle(), BIN);
  const record = await importModel({ fileName: 'Plant Cell.glb', bytes, category: 'cell', source: 'Grab3D (CC0)', license: 'CC0' });
  assert.equal(record.name, 'Plant Cell');
  assert.equal(record.byteSize, bytes.byteLength);
  assert.equal((await listModels()).length, 1);
  assert.deepEqual(Array.from((await getModelBytes(record.id))!), Array.from(bytes));
  assert.equal((await renameModel(record.id, 'خلية نباتية'))?.name, 'خلية نباتية');
  assert.equal(await setModelThumbnail(record.id, 'javascript:alert(1)'), null);
  assert.equal((await setModelThumbnail(record.id, 'data:image/jpeg;base64,/9j/4AAQ'))?.thumbnail?.startsWith('data:image/jpeg'), true);
  assert.equal(filterModels(await listModels(), 'نباتية', 'cell').length, 1);
  assert.equal(filterModels(await listModels(), '', 'physics').length, 0);
  await assert.rejects(importModel({ fileName: 'bad.glb', bytes: bytes.subarray(0, 40), category: 'cell', source: '', license: '' }), ModelRejectedError);
  assert.equal((await listModels()).length, 1, 'a rejected file leaves nothing behind');
  await deleteModel(record.id);
  assert.equal((await listModels()).length, 0);
  assert.equal(await getModelBytes(record.id), null);
  const db = await openModelDb(factory);
  assert.equal(db.name, MODEL_DB_NAME);
  assert.notEqual(db.name, 'abu-el-wafa-studio');
  assert.deepEqual([...db.objectStoreNames].sort(), ['files', 'models']);
});

test('real downloaded models parse when present (Grab3D cells, NASA Bennu)', { skip: !existsSync('/tmp/cells/plant-cell-light.glb') }, () => {
  for (const file of ['/tmp/cells/plant-cell-light.glb', '/tmp/cells/human-cell-light.glb', '/tmp/glb/1999_RQ36_asteroid.glb']) {
    if (!existsSync(file)) continue;
    const info = inspectModelBytes(new Uint8Array(readFileSync(file)), file.split('/').pop()!);
    assert.ok(info.triangles > 1000, file);
    if (info.textureCount) assert.ok(info.maxTextureSide >= 256 && info.textureBytes > 0, `${file} texture ${info.maxTextureSide}px`);
  }
});
