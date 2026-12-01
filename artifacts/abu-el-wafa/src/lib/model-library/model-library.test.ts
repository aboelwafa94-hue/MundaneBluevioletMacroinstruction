import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import {
  MODEL_MAX_IMPORT_BYTES,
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

test('glTF needs every file the user picked, and nothing else', () => {
  const gltf = { asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ count: 3 }], buffers: [{ uri: 'model.bin', byteLength: 12 }], images: [{ uri: 'tex%20a.png' }] };
  const bytes = new TextEncoder().encode(JSON.stringify(gltf));
  assert.throws(() => inspectModelBytes(bytes, 'm.gltf'), (e: unknown) => e instanceof ModelRejectedError && e.reason === 'external-resources');
  assert.throws(() => bundleGltfFiles(bytes, new Map([['model.bin', BIN]])), (e: unknown) => e instanceof ModelRejectedError && /ناقص/.test(e.message));
  const bundled = bundleGltfFiles(bytes, new Map([['model.bin', BIN], ['Tex A.png', new Uint8Array([137, 80, 78, 71])]]));
  const info = inspectModelBytes(bundled, 'm.gltf');
  assert.equal(info.format, 'gltf');
  for (const bad of ['../model.bin', 'C:/x.bin', 'https://a.b/x.bin', 'sub/model.bin']) {
    const hostile = new TextEncoder().encode(JSON.stringify({ ...gltf, buffers: [{ uri: bad, byteLength: 12 }], images: [] }));
    assert.throws(() => bundleGltfFiles(hostile, new Map([['model.bin', BIN]])), ModelRejectedError, bad);
  }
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
  }
});
