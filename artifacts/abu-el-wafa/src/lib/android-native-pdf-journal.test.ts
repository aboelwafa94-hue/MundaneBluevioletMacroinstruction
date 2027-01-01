import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AndroidNativePdfBridge } from './android-native-pdf';

test('native journal stays pending until IndexedDB merge succeeds and retries without duplicates', async () => {
  const db = await import('./db');
  const { syncAndroidNativePdfAnnotationJournal } = await import('./android-native-pdf');
  const docId = 'native-journal-recovery';
  await db.createDoc({
    id: docId,
    kind: 'pdf',
    title: 'Journal recovery test',
    createdAt: 1,
    updatedAt: 1,
    openedAt: 1,
    favorite: false,
    folderId: null,
    pageCount: 1,
    size: 8,
    thumbnail: null,
    lastPage: 1,
  }, new Blob(['untouched']));

  const existing = {
    id: 'existing-text',
    type: 'text',
    color: '#000000',
    size: 16,
    x: 1,
    y: 2,
    text: 'Existing',
    width: 90,
    unknownAnnotationMetadata: { keep: true },
  };
  await db.saveAnnotationBatch(docId, [[db.annKey(docId, 'page', 1), [existing as never]]]);
  const nativeStroke = {
    id: 'journaled-stroke',
    type: 'pen',
    color: '#176d70',
    width: 2.5,
    points: [5, 6, 7, 8],
    brush: 'pen',
    unknownStrokeData: { version: 2 },
  };
  const pending = [{ id: nativeStroke.id, docId, page: 1, object: nativeStroke }];
  let acknowledgeCalls = 0;
  const dispatched: Array<{ docId?: string; key?: string; objects?: unknown[] }> = [];
  const fakeBridge = {
    beginTransfer() { return ''; },
    appendTransferChunk() { return false; },
    beginAnnotationSnapshot() { return false; },
    appendAnnotationSnapshotChunk() { return false; },
    finishAnnotationSnapshot() { return false; },
    finishTransfer() { return ''; },
    cancelTransfer() {},
    getPendingAnnotationJournal() { return JSON.stringify(pending); },
    acknowledgeAnnotationJournal(idsJson: string) {
      acknowledgeCalls++;
      assert.deepEqual(JSON.parse(idsJson), [nativeStroke.id]);
      return acknowledgeCalls > 1;
    },
  } satisfies AndroidNativePdfBridge;

  const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const target = new EventTarget() as EventTarget & { AewNativePdfReader?: AndroidNativePdfBridge };
  target.AewNativePdfReader = fakeBridge;
  Object.defineProperty(target, '__TAURI_INTERNALS__', { value: {}, configurable: true });
  Object.defineProperty(target, 'dispatchEvent', {
    configurable: true,
    value: (event: Event) => {
      const detail = (event as CustomEvent<{ docId?: string; key?: string; objects?: unknown[] }>).detail;
      dispatched.push(detail);
      return true;
    },
  });
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Android' },
    configurable: true,
    writable: true,
  });

  try {
    await assert.rejects(syncAndroidNativePdfAnnotationJournal(), /تعذر تأكيد سجلها المحلي/);
    assert.deepEqual(
      await db.getAnnotations(db.annKey(docId, 'page', 1)),
      [existing, nativeStroke],
      'IndexedDB saves the delta while retaining older objects',
    );
    assert.equal(acknowledgeCalls, 1, 'the native journal was not acknowledged after a failed confirmation');

    assert.equal(await syncAndroidNativePdfAnnotationJournal(), 1);
    assert.equal(acknowledgeCalls, 2);
    assert.deepEqual(
      await db.getAnnotations(db.annKey(docId, 'page', 1)),
      [existing, nativeStroke],
      'retry does not add a duplicate stroke',
    );
    assert.equal(dispatched.length, 2, 'both successful IndexedDB merges update the open standard reader');
    assert.equal(await (await db.getBlob(docId))?.text(), 'untouched');
  } finally {
    if (originalWindowDescriptor) Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    else Reflect.deleteProperty(globalThis, 'window');
    if (originalNavigatorDescriptor) Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('native edit and delete journal records update the standard reader atomically', async () => {
  const db = await import('./db');
  const { syncAndroidNativePdfAnnotationJournal } = await import('./android-native-pdf');
  const docId = 'native-edit-journal';
  await db.createDoc({
    id: docId,
    kind: 'pdf',
    title: 'Native edit journal test',
    createdAt: 1,
    updatedAt: 1,
    openedAt: 1,
    favorite: false,
    folderId: null,
    pageCount: 1,
    size: 8,
    thumbnail: null,
    lastPage: 1,
  }, new Blob(['unchanged']));
  const sourceInk = { id: 'source', type: 'pen', color: '#111111', width: 2, points: [1, 1, 2, 2], hidden: true };
  const oldText = {
    id: 'text',
    type: 'text',
    color: '#111111',
    size: 16,
    x: 1,
    y: 2,
    width: 40,
    text: 'old',
    handwritingSourceIds: ['source'],
    keep: 'metadata',
  };
  const key = db.annKey(docId, 'page', 1);
  await db.saveAnnotationBatch(docId, [[key, [sourceInk as never, oldText as never]]]);
  const movedText = { ...oldText, x: 24, text: 'new' };
  const pending = [
    { id: 'upsert-op-1', docId, page: 1, operation: 'upsert', objectId: 'text', object: movedText },
    { id: 'delete-op-1', docId, page: 1, operation: 'delete', objectId: 'text' },
  ];
  let acknowledged: string[] = [];
  const bridge = {
    beginTransfer() { return ''; },
    appendTransferChunk() { return false; },
    beginAnnotationSnapshot() { return false; },
    appendAnnotationSnapshotChunk() { return false; },
    finishAnnotationSnapshot() { return false; },
    finishTransfer() { return ''; },
    cancelTransfer() {},
    getPendingAnnotationJournal() { return JSON.stringify(pending); },
    acknowledgeAnnotationJournal(idsJson: string) {
      acknowledged = JSON.parse(idsJson) as string[];
      return true;
    },
  } satisfies AndroidNativePdfBridge;
  const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const target = new EventTarget() as EventTarget & { AewNativePdfReader?: AndroidNativePdfBridge };
  target.AewNativePdfReader = bridge;
  Object.defineProperty(target, '__TAURI_INTERNALS__', { value: {}, configurable: true });
  Object.defineProperty(target, 'dispatchEvent', { configurable: true, value: () => true });
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Android' }, configurable: true, writable: true });
  try {
    assert.equal(await syncAndroidNativePdfAnnotationJournal(), 2);
    assert.deepEqual(acknowledged, ['upsert-op-1', 'delete-op-1']);
    assert.deepEqual(await db.getAnnotations(key), [{ ...sourceInk, hidden: false }]);
    assert.equal(await (await db.getBlob(docId))?.text(), 'unchanged');
  } finally {
    if (originalWindowDescriptor) Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    else Reflect.deleteProperty(globalThis, 'window');
    if (originalNavigatorDescriptor) Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('native board journal saves into the existing board layer without touching PDF page ink', async () => {
  const db = await import('./db');
  const { syncAndroidNativePdfAnnotationJournal } = await import('./android-native-pdf');
  const docId = 'native-board-journal';
  await db.createDoc({
    id: docId,
    kind: 'pdf',
    title: 'Native board journal test',
    createdAt: 1,
    updatedAt: 1,
    openedAt: 1,
    favorite: false,
    folderId: null,
    pageCount: 1,
    size: 8,
    thumbnail: null,
    lastPage: 1,
  }, new Blob(['untouched']));
  const boardInk = { id: 'board-pen-1', type: 'pen', color: '#112233', width: 3, points: [10, 20, 30, 40] };
  const pending = [{
    id: 'board-operation-1',
    docId,
    layer: 'board',
    page: 1,
    operation: 'upsert',
    objectId: boardInk.id,
    object: boardInk,
  }];
  let acknowledged: string[] = [];
  const fakeBridge = {
    beginTransfer() { return ''; },
    appendTransferChunk() { return false; },
    beginAnnotationSnapshot() { return false; },
    appendAnnotationSnapshotChunk() { return false; },
    finishAnnotationSnapshot() { return false; },
    finishTransfer() { return ''; },
    cancelTransfer() {},
    getPendingAnnotationJournal() { return JSON.stringify(pending); },
    acknowledgeAnnotationJournal(idsJson: string) {
      acknowledged = JSON.parse(idsJson) as string[];
      return true;
    },
  } satisfies AndroidNativePdfBridge;
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const target = new EventTarget() as EventTarget & { AewNativePdfReader?: AndroidNativePdfBridge };
  target.AewNativePdfReader = fakeBridge;
  Object.defineProperty(target, '__TAURI_INTERNALS__', { value: {}, configurable: true });
  Object.defineProperty(target, 'dispatchEvent', { configurable: true, value: () => true });
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Android' }, configurable: true, writable: true,
  });
  try {
    assert.equal(await syncAndroidNativePdfAnnotationJournal(), 1);
    assert.deepEqual(acknowledged, ['board-operation-1']);
    assert.deepEqual(await db.getAnnotations(db.annKey(docId, 'board', 1)), [boardInk]);
    assert.deepEqual(await db.getAnnotations(db.annKey(docId, 'page', 1)), []);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('native Mini Whiteboard journal merges into its existing extension ink key', async () => {
  const db = await import('./db');
  const { miniWhiteboardInkStorageKey } = await import('./mini-whiteboard-storage');
  const { syncAndroidNativePdfAnnotationJournal } = await import('./android-native-pdf');
  const docId = 'native-mini-whiteboard-journal';
  await db.createDoc({
    id: docId,
    kind: 'pdf',
    title: 'Mini Whiteboard journal test',
    createdAt: 1,
    updatedAt: 1,
    openedAt: 1,
    favorite: false,
    folderId: null,
    pageCount: 1,
    size: 8,
    thumbnail: null,
    lastPage: 1,
  }, new Blob(['unchanged']));
  const extensionId = 'mini-board-a';
  const existing = {
    id: 'existing-mini-stroke',
    type: 'pen',
    color: '#334455',
    width: 2,
    points: [1, 2, 3, 4],
    preservedData: { revision: 3 },
  };
  const key = miniWhiteboardInkStorageKey(docId, extensionId);
  await db.saveAnnotationBatch(docId, [[key, [existing as never]]]);
  const next = {
    id: 'native-mini-stroke',
    type: 'pen',
    color: '#176d70',
    width: 3,
    points: [10, 20, 30, 40],
  };
  const pending = [{
    id: 'mini-upsert-operation',
    docId,
    layer: 'mini-whiteboard',
    extensionId,
    page: 1,
    operation: 'upsert',
    objectId: next.id,
    object: next,
  }];
  let acknowledged: string[] = [];
  const bridge = {
    beginTransfer() { return ''; },
    appendTransferChunk() { return false; },
    beginAnnotationSnapshot() { return false; },
    appendAnnotationSnapshotChunk() { return false; },
    finishAnnotationSnapshot() { return false; },
    finishTransfer() { return ''; },
    cancelTransfer() {},
    getPendingAnnotationJournal() { return JSON.stringify(pending); },
    acknowledgeAnnotationJournal(idsJson: string) {
      acknowledged = JSON.parse(idsJson) as string[];
      return true;
    },
  } satisfies AndroidNativePdfBridge;
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const target = new EventTarget() as EventTarget & { AewNativePdfReader?: AndroidNativePdfBridge };
  target.AewNativePdfReader = bridge;
  Object.defineProperty(target, '__TAURI_INTERNALS__', { value: {}, configurable: true });
  Object.defineProperty(target, 'dispatchEvent', { configurable: true, value: () => true });
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Android' }, configurable: true, writable: true,
  });
  try {
    assert.equal(await syncAndroidNativePdfAnnotationJournal(), 1);
    assert.deepEqual(acknowledged, ['mini-upsert-operation']);
    assert.deepEqual(await db.getAnnotations(key), [existing, next]);
    assert.deepEqual(await db.getAnnotations(db.annKey(docId, 'page', 1)), []);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('native board snapshot reads from the shared board id rather than the PDF pane id', async () => {
  const db = await import('./db');
  const { openAndroidNativePdfPreview } = await import('./android-native-pdf');
  const pdfDocId = 'native-board-pane';
  const sharedBoardId = 'native-shared-board';
  const metadata = (id: string) => ({
    id,
    kind: 'pdf' as const,
    title: id,
    createdAt: 1,
    updatedAt: 1,
    openedAt: 1,
    favorite: false,
    folderId: null,
    pageCount: 1,
    size: 8,
    thumbnail: null,
    lastPage: 1,
  });
  await db.createDoc(metadata(pdfDocId), new Blob(['pdf']));
  await db.createDoc(metadata(sharedBoardId), new Blob(['shared']));
  const sharedStroke = { id: 'shared-board-ink', type: 'pen', color: '#223344', width: 2, points: [1, 2, 3, 4] };
  const sharedImage = {
    id: 'shared-board-image',
    type: 'image',
    color: '#13213a',
    assetId: 'shared-board-photo',
    src: '',
    x: 5,
    y: 8,
    width: 40,
    height: 30,
  };
  await db.putBlob('shared-board-photo', new Blob(['board-image'], { type: 'image/png' }));
  await db.saveAnnotationBatch(sharedBoardId, [[
    db.annKey(sharedBoardId, 'board', 1),
    [sharedStroke as never, sharedImage as never],
  ]]);
  const penStyles: string[] = [];
  const annotationChunks: string[] = [];
  const bridge = {
    beginTransfer(_name: string, _page: number, _size: number, _id: string, style: string) {
      penStyles.push(style);
      return 'shared-board-transfer';
    },
    appendTransferChunk() { return true; },
    beginAnnotationSnapshot() { return true; },
    appendAnnotationSnapshotChunk(_id: string, chunk: string) { annotationChunks.push(chunk); return true; },
    finishAnnotationSnapshot() { return true; },
    finishTransfer() { return 'OK'; },
    cancelTransfer() {},
    getPendingAnnotationJournal() { return '[]'; },
    acknowledgeAnnotationJournal() { return true; },
  } satisfies AndroidNativePdfBridge;
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const target = new EventTarget() as EventTarget & { AewNativePdfReader?: AndroidNativePdfBridge };
  target.AewNativePdfReader = bridge;
  Object.defineProperty(target, '__TAURI_INTERNALS__', { value: {}, configurable: true });
  Object.defineProperty(target, 'setTimeout', { value: () => 0, configurable: true });
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Android' }, configurable: true, writable: true,
  });
  Object.defineProperty(globalThis, 'document', {
    value: { visibilityState: 'visible', addEventListener() {} },
    configurable: true,
    writable: true,
  });
  try {
    await openAndroidNativePdfPreview({
      blob: new Blob(['generated board pdf'], { type: 'application/pdf' }),
      fileName: 'board.pdf',
      pageNumber: 1,
      docId: pdfDocId,
      annotationLayer: 'board',
      annotationDocId: sharedBoardId,
      penStyle: { color: '#112233', width: 2, opacity: 1 },
    });
    assert.deepEqual(JSON.parse(penStyles[0]!), {
      color: '#112233',
      width: 2,
      opacity: 1,
      annotationLayer: 'board',
      annotationDocId: sharedBoardId,
    });
    const decodedChunks = annotationChunks.map((chunk) =>
      Uint8Array.from(atob(chunk), (character) => character.charCodeAt(0)));
    const snapshotBytes = new Uint8Array(decodedChunks.reduce((total, chunk) => total + chunk.length, 0));
    let offset = 0;
    for (const chunk of decodedChunks) {
      snapshotBytes.set(chunk, offset);
      offset += chunk.length;
    }
    assert.deepEqual(
      JSON.parse(new TextDecoder().decode(snapshotBytes).trim()),
      {
        page: 1,
        objects: [
          sharedStroke,
          { ...sharedImage, src: `data:image/png;base64,${btoa('board-image')}` },
        ],
      },
    );
  } finally {
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
