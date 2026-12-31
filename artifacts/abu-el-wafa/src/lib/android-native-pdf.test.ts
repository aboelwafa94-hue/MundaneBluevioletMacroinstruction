import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  resolveAndroidNativePdfFitMode,
  streamAndroidNativePdf,
  type AndroidNativePdfBridge,
} from './android-native-pdf';

function fakeBridge(acceptChunks = true) {
  let nextId = 0;
  const chunks: string[] = [];
  const annotationChunks: string[] = [];
  const cancelled: string[] = [];
  const workspaceFinishes: Array<{
    transferId: string;
    viewportId: string;
    zIndex: number;
    left: number;
    top: number;
    width: number;
    height: number;
    devicePixelRatio: number;
  }> = [];
  const calls: Array<{ fileName: string; pageNumber: number; byteCount: number; docId: string; penStyleJson: string }> = [];
  let annotationSnapshotStarted = false;
  const bridge: AndroidNativePdfBridge = {
    beginTransfer(fileName, pageNumber, byteCount, docId, penStyleJson) {
      calls.push({ fileName, pageNumber, byteCount, docId, penStyleJson });
      nextId += 1;
      return `transfer-${nextId}`;
    },
    appendTransferChunk(id, value) {
      assert.equal(id, 'transfer-1');
      chunks.push(value);
      return acceptChunks;
    },
    beginAnnotationSnapshot() { annotationSnapshotStarted = true; return true; },
    appendAnnotationSnapshotChunk(id, value) {
      assert.equal(id, 'transfer-1');
      annotationChunks.push(value);
      return acceptChunks;
    },
    finishAnnotationSnapshot() { return true; },
    finishTransfer(id) {
      assert.equal(id, 'transfer-1');
      return 'OK';
    },
    finishWorkspaceTransfer(id, viewportId, zIndex, left, top, width, height, devicePixelRatio) {
      workspaceFinishes.push({ transferId: id, viewportId, zIndex, left, top, width, height, devicePixelRatio });
      return 'OK';
    },
    cancelTransfer(id) {
      cancelled.push(id);
    },
    getPendingAnnotationJournal() { return '[]'; },
    acknowledgeAnnotationJournal() { return true; },
  };
  return {
    bridge,
    chunks,
    annotationChunks,
    cancelled,
    calls,
    workspaceFinishes,
    get annotationSnapshotStarted() { return annotationSnapshotStarted; },
  };
}

test('maps Android-native fit modes without collapsing stretch into custom zoom', () => {
  assert.equal(resolveAndroidNativePdfFitMode('width'), 'width');
  assert.equal(resolveAndroidNativePdfFitMode('page'), 'page');
  assert.equal(resolveAndroidNativePdfFitMode('fill'), 'fill');
  assert.equal(resolveAndroidNativePdfFitMode('stretch'), 'stretch');
  assert.equal(resolveAndroidNativePdfFitMode(null), 'custom');
});

test('streams PDF in bounded chunks and preserves every source byte', async () => {
  const source = Uint8Array.from({ length: 700_123 }, (_, index) => index % 251);
  const state = fakeBridge();

  await streamAndroidNativePdf({
    blob: new Blob([source], { type: 'application/pdf' }),
    fileName: 'biology.pdf',
    pageNumber: 9,
  }, state.bridge);

  assert.deepEqual(state.calls, [{
    fileName: 'biology.pdf',
    pageNumber: 9,
    byteCount: source.byteLength,
    docId: '',
    penStyleJson: JSON.stringify({ color: '#176d70', width: 2, opacity: 1, brush: 'pen' }),
  }]);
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

test('streams annotation snapshots separately in bounded UTF-8 chunks', async () => {
  const state = fakeBridge();
  const legacyObject = {
    id: 'old-shape',
    type: 'text',
    text: 'درس عربي',
    editorData: { preserve: true },
  };
  const penStyle = {
    color: '#123456',
    width: 3.5,
    opacity: 1,
    brush: 'fountain' as const,
    pressureModeEnabled: true,
    pressureSensitivity: 150,
    smartShapesEnabled: true,
    smartShapeHoldDelayMs: 700,
    smartShapeSensitivity: 'conservative' as const,
    fitMode: 'page' as const,
    fitPageNumber: 4,
    anchorPage: 3,
    anchorOffset: 0.37,
    zoom: 1,
    shapeStyle: {
      opacity: 0.8,
      color: '#245b70',
      width: 2.4,
      lineStyle: 'dotted' as const,
      strokeOpacity: 0.7,
      filled: true,
      fillColor: '#ffffff',
      fillOpacity: 0.22,
    },
  };

  await streamAndroidNativePdf({
    blob: new Blob([new Uint8Array([37, 80, 68, 70, 45, 49])], { type: 'application/pdf' }),
    fileName: 'biology.pdf',
    pageNumber: 4,
    docId: 'doc-native',
    penStyle,
    annotationPages: (async function* () {
      yield { pageNumber: 2, objects: [legacyObject as never] };
    })(),
  }, state.bridge);

  assert.equal(state.annotationSnapshotStarted, true);
  const jsonLines = state.annotationChunks
    .map((chunk) => Uint8Array.from(atob(chunk), (character) => character.charCodeAt(0)))
    .reduce((all, chunk) => {
      const merged = new Uint8Array(all.length + chunk.length);
      merged.set(all);
      merged.set(chunk, all.length);
      return merged;
    }, new Uint8Array());
  assert.equal(new TextDecoder().decode(jsonLines), `${JSON.stringify({ page: 2, objects: [legacyObject] })}\n`);
  assert.equal(state.calls[0]?.docId, 'doc-native');
  assert.equal(state.calls[0]?.penStyleJson, JSON.stringify(penStyle));
});

test('finishes an Android PDF transfer as an in-workspace viewport when bounds are supplied', async () => {
  const state = fakeBridge();
  await streamAndroidNativePdf({
    blob: new Blob([new Uint8Array([37, 80, 68, 70, 45, 49])], { type: 'application/pdf' }),
    fileName: 'split-pane.pdf',
    pageNumber: 7,
    docId: 'doc-split',
    viewportId: 'secondary-doc-split',
    viewportBounds: { zIndex: 3, left: 12, top: 48, width: 612, height: 740, devicePixelRatio: 2 },
  }, state.bridge);

  assert.deepEqual(state.workspaceFinishes, [{
    transferId: 'transfer-1',
    viewportId: 'secondary-doc-split',
    zIndex: 3,
    left: 12,
    top: 48,
    width: 612,
    height: 740,
    devicePixelRatio: 2,
  }]);
  assert.equal(state.cancelled.length, 0);
});
