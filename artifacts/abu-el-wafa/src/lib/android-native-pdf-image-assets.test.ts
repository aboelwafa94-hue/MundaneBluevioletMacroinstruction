import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { deleteBlob, putBlob } from './db';
import {
  closeAndroidNativePdfViewport,
  updateAndroidNativePdfViewportPageAnnotations,
  type AndroidNativePdfBridge,
} from './android-native-pdf';

test('removing and restoring a local image requeues its native asset transfer', async () => {
  const assetId = 'native-image-asset-requeue-test';
  const viewportId = 'native-image-viewport-requeue-test';
  await putBlob(assetId, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));

  const began: string[] = [];
  const appended: string[] = [];
  const finished: string[] = [];
  const cancelled: string[] = [];
  let finishTransfer!: () => void;
  const transferFinished = new Promise<void>((resolve) => { finishTransfer = resolve; });
  const bridge: AndroidNativePdfBridge = {
    beginTransfer() { return 'unused-pdf-transfer'; },
    appendTransferChunk() { return true; },
    beginAnnotationSnapshot() { return true; },
    appendAnnotationSnapshotChunk() { return true; },
    finishAnnotationSnapshot() { return true; },
    finishTransfer() { return 'OK'; },
    cancelTransfer() {},
    getPendingAnnotationJournal() { return '[]'; },
    acknowledgeAnnotationJournal() { return true; },
    updateWorkspacePageAnnotations() { return true; },
    beginWorkspaceImageTransfer(_viewport, id) {
      began.push(id);
      return `image-transfer-${began.length}`;
    },
    appendWorkspaceImageChunk(id, chunk) {
      appended.push(`${id}:${chunk}`);
      return true;
    },
    finishWorkspaceImageTransfer(id) {
      finished.push(id);
      finishTransfer();
      return true;
    },
    cancelWorkspaceImageTransfer(id) { cancelled.push(id); },
    closeWorkspaceViewport() {},
  };

  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const testWindow = Object.assign(new EventTarget(), {
    __TAURI_INTERNALS__: {},
    AewNativePdfReader: bridge,
    setTimeout: globalThis.setTimeout.bind(globalThis),
  });
  Object.defineProperty(globalThis, 'window', { configurable: true, writable: true, value: testWindow });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (Android 12; Tablet)' },
  });

  try {
    const image = {
      id: 'image-object-requeue-test',
      type: 'image' as const,
      src: '',
      assetId,
      x: 0,
      y: 0,
      width: 20,
      height: 20,
      color: '#000000',
      crop: { left: 0, top: 0, right: 0, bottom: 0 },
      rotation: 0,
    };
    assert.equal(updateAndroidNativePdfViewportPageAnnotations(viewportId, 1, [image]), true);
    assert.equal(updateAndroidNativePdfViewportPageAnnotations(viewportId, 1, []), true);
    assert.equal(updateAndroidNativePdfViewportPageAnnotations(viewportId, 1, [image]), true);

    await transferFinished;
    assert.deepEqual(began, [assetId]);
    assert.equal(appended.length, 1);
    assert.deepEqual(finished, ['image-transfer-1']);
    assert.deepEqual(cancelled, []);
  } finally {
    closeAndroidNativePdfViewport(viewportId);
    await deleteBlob(assetId);
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});
