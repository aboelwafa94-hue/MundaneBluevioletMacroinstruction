import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  streamAndroidNativePdf,
  type AndroidNativePdfBridge,
} from './android-native-pdf';

function fakeBridge(acceptChunks = true) {
  let nextId = 0;
  const chunks: string[] = [];
  const cancelled: string[] = [];
  const calls: Array<{ fileName: string; pageNumber: number; byteCount: number }> = [];
  const bridge: AndroidNativePdfBridge = {
    beginTransfer(fileName, pageNumber, byteCount) {
      calls.push({ fileName, pageNumber, byteCount });
      nextId += 1;
      return `transfer-${nextId}`;
    },
    appendTransferChunk(id, value) {
      assert.equal(id, 'transfer-1');
      chunks.push(value);
      return acceptChunks;
    },
    finishTransfer(id) {
      assert.equal(id, 'transfer-1');
      return 'OK';
    },
    cancelTransfer(id) {
      cancelled.push(id);
    },
  };
  return { bridge, chunks, cancelled, calls };
}

test('streams PDF in bounded chunks and preserves every source byte', async () => {
  const source = Uint8Array.from({ length: 700_123 }, (_, index) => index % 251);
  const state = fakeBridge();

  await streamAndroidNativePdf({
    blob: new Blob([source], { type: 'application/pdf' }),
    fileName: 'biology.pdf',
    pageNumber: 9,
  }, state.bridge);

  assert.deepEqual(state.calls, [{ fileName: 'biology.pdf', pageNumber: 9, byteCount: source.byteLength }]);
  const decodedChunks = state.chunks.map((chunk) =>
    Uint8Array.from(atob(chunk), (character) => character.charCodeAt(0)));
  const recovered = new Uint8Array(decodedChunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of decodedChunks) {
    recovered.set(chunk, offset);
    offset += chunk.length;
  }
  assert.deepEqual(recovered, source);
  assert.equal(state.cancelled.length, 0);
});

test('cancels the native temporary transfer when a chunk is rejected', async () => {
  const state = fakeBridge(false);

  await assert.rejects(
    streamAndroidNativePdf({
      blob: new Blob([new Uint8Array(300_000)], { type: 'application/pdf' }),
      fileName: 'biology.pdf',
      pageNumber: 1,
    }, state.bridge),
    /توقف نقل PDF/,
  );
  assert.deepEqual(state.cancelled, ['transfer-1']);
});
