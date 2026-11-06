import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

const meta = (id: string, kind: 'pdf' | 'pptx', title: string, lastPage: number, folderId: string | null = null) => ({
  id,
  kind,
  title,
  createdAt: 100,
  updatedAt: 200,
  openedAt: 150,
  favorite: true,
  folderId,
  pageCount: kind === 'pdf' ? 12 : 5,
  size: 4,
  thumbnail: null,
  lastPage,
  ...(kind === 'pptx' ? { pageWidth: 960, pageHeight: 540 } : {}),
});

const annotation = (id: string) => [{ id } as unknown as AnnObj];

test('local backup/restore preserves PDF and PPTX bytes, folder tree, per-page annotations, and reading position', async () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const previousFileReader = Object.getOwnPropertyDescriptor(globalThis, 'FileReader');
  const storage = new MemoryStorage();
  class TestFileReader {
    result: string | ArrayBuffer | null = null;
    error: DOMException | null = null;
    onload: ((this: FileReader, event: ProgressEvent<FileReader>) => unknown) | null = null;
    onerror: ((this: FileReader, event: ProgressEvent<FileReader>) => unknown) | null = null;
    readAsDataURL(blob: Blob) {
      void blob.arrayBuffer().then((bytes) => {
        this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`;
        this.onload?.call(this as unknown as FileReader, new Event('load') as ProgressEvent<FileReader>);
      }).catch((error: unknown) => {
        this.error = new DOMException(error instanceof Error ? error.message : 'read failed');
        this.onerror?.call(this as unknown as FileReader, new Event('error') as ProgressEvent<FileReader>);
      });
    }
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader });
  const db = await import('./db');

  try {
    storage.setItem('aew:page-settings:presentation-one', JSON.stringify({ turnMode: 'spread' }));
    storage.setItem('aew:toolbar', JSON.stringify({ size: 0.8 }));
    storage.setItem('unrelated-preference', 'keep');

    await db.putFolder({ id: 'grade-3', name: 'Third Secondary', createdAt: 1, parentId: null });
    await db.putFolder({ id: 'biology', name: 'Biology', createdAt: 2, parentId: 'grade-3' });
    const pdfBytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55, 0, 1]);
    const pptxBytes = new Uint8Array([80, 75, 3, 4, 0, 1, 2, 3, 4]);
    await db.createDoc(meta('pdf-one', 'pdf', 'Arabic exam', 7, 'biology'), new Blob([pdfBytes], { type: 'application/pdf' }));
    await db.createDoc(meta('presentation-one', 'pptx', 'Biology lesson', 4, 'biology'), new Blob([pptxBytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));

    const whiteboardStorage = await import('./whiteboard-storage');
    const whiteboardModel = await import('./whiteboard-model');
    const sourceDoc = await db.getDoc('pdf-one');
    assert.ok(sourceDoc);
    const legacyBoardKey = db.annKey('pdf-one', 'board', 7);
    await db.saveAnnotationBatch('pdf-one', [[legacyBoardKey, annotation('legacy-board-mark')]]);
    const sourceSizes = Array.from({ length: 12 }, () => ({ width: 595, height: 842 }));
    const { project: linkedBoard } = await whiteboardStorage.openOrCreatePdfWhiteboard(sourceDoc, 7, sourceSizes);
    const firstBoardPage = (await db.getWhiteboardPages(linkedBoard.id))[0];
    assert.ok(firstBoardPage);
    assert.deepEqual((await db.getWhiteboardAnnotations(linkedBoard.id, firstBoardPage.id)).map((item) => item.id), ['legacy-board-mark']);
    assert.deepEqual((await db.getAnnotations(legacyBoardKey)).map((item) => item.id), ['legacy-board-mark'], 'migration keeps the original annotation data intact');
    const secondBoardPage = whiteboardModel.createWhiteboardPage(
      linkedBoard.id, whiteboardModel.WHITEBOARD_TEMPLATES.find((item) => item.id === 'cornell')!,
      'board-page-two', { docId: 'pdf-one', page: 8 },
    );
    firstBoardPage.images = [{ id: 'board-image-one', assetId: 'board-asset-one', x: 24, y: 36, width: 180, height: 120 }];
    firstBoardPage.solutionCovers = [{
      id: 'solution-cover-one', kind: 'freeform', x: 50, y: 60, width: 90, height: 48,
      points: [50, 60, 140, 62, 136, 108, 50, 105], revealed: false,
    }];
    firstBoardPage.examCard = {
      question: 'اختبر فهمك', choices: ['الإجابة أ', 'الإجابة ب'], correctIndex: 1,
      selectedIndex: 0, revealed: false,
    };
    const boardProject = {
      ...linkedBoard,
      pageIds: [...linkedBoard.pageIds, secondBoardPage.id],
      activePageId: secondBoardPage.id,
      scrollTop: 432,
      scrollLeft: 19,
      swipeToAdd: false,
      customTemplates: [{ ...whiteboardModel.WHITEBOARD_TEMPLATES[0], id: 'custom-board', title: 'Custom lesson', userCreated: true }],
    };
    await db.saveWhiteboardProject(boardProject, [firstBoardPage, secondBoardPage]);
    await db.saveWhiteboardAsset(linkedBoard.id, 'board-asset-one', new Blob([new Uint8Array([137, 80, 78, 71, 1])], { type: 'image/png' }));
    await db.saveWhiteboardAnnotations(linkedBoard.id, firstBoardPage.id, [...annotation('legacy-board-mark'), ...annotation('board-page-one-mark')]);
    await db.saveWhiteboardAnnotations(linkedBoard.id, secondBoardPage.id, annotation('board-page-two-mark'));

    const slide1 = db.annKey('presentation-one', 'page', 1);
    const slide4 = db.annKey('presentation-one', 'page', 4);
    await db.saveAnnotationBatch('presentation-one', [[slide1, annotation('slide-1-mark')], [slide4, annotation('slide-4-mark')]]);
    const cleared = await db.clearPresentationAnnotations('presentation-one');
    assert.equal(cleared.clearedCount, 2);
    assert.equal(await db.hasPresentationAnnotationRecovery('presentation-one'), true);
    const recovered = await db.restorePresentationAnnotations('presentation-one');
    assert.equal(recovered.restoredCount, 2);
    assert.deepEqual((await db.getAnnotations(slide4)).map((item) => item.id), ['slide-4-mark']);

    const backup = await db.exportLocalBackup();
    const backupObject = JSON.parse(await backup.text()) as {
      docs: Array<{ id: string; kind?: string }>;
      folders: Array<{ id: string; name: string; parentId?: string | null }>;
    };
    const cyclic = {
      ...JSON.parse(await backup.text()),
      folders: [
        ...backupObject.folders,
        { id: 'cycle-a', name: 'A', createdAt: 3, parentId: 'cycle-b' },
        { id: 'cycle-b', name: 'B', createdAt: 4, parentId: 'cycle-a' },
      ],
    };
    await assert.rejects(
      db.importLocalBackup(new File([JSON.stringify(cyclic)], 'invalid-backup.json', { type: 'application/json' })),
      /دورة بين المجلدات/,
    );
    assert.equal((await db.getDoc('pdf-one'))?.lastPage, 7, 'invalid backup must not clear current document data');

    await db.deleteDoc('pdf-one');
    await db.deleteDoc('presentation-one');
    await db.deleteFolder('biology');
    await db.deleteFolder('grade-3');
    await db.createDoc(meta('temporary', 'pdf', 'Temporary', 1), new Blob(['temporary'], { type: 'application/pdf' }));
    storage.setItem('aew:toolbar', JSON.stringify({ size: 0.2 }));

    await db.importLocalBackup(new File([backup], 'local-backup.json', { type: 'application/json' }));
    assert.equal((await db.getDoc('pdf-one'))?.lastPage, 7);
    assert.equal((await db.getDoc('presentation-one'))?.lastPage, 4);
    assert.equal((await db.getDoc('presentation-one'))?.folderId, 'biology');
    assert.deepEqual((await db.listFolders()).map(({ id, parentId }) => [id, parentId]).sort(), [
      ['biology', 'grade-3'],
      ['grade-3', null],
    ]);
    assert.deepEqual(new Uint8Array(await (await db.getBlob('pdf-one'))!.arrayBuffer()), pdfBytes);
    assert.deepEqual(new Uint8Array(await (await db.getBlob('presentation-one'))!.arrayBuffer()), pptxBytes);
    assert.deepEqual((await db.getAnnotations(slide1)).map((item) => item.id), ['slide-1-mark']);
    assert.deepEqual((await db.getAnnotations(slide4)).map((item) => item.id), ['slide-4-mark']);
    const restoredBoard = await db.getWhiteboardProject(linkedBoard.id);
    assert.equal(restoredBoard?.activePageId, 'board-page-two');
    assert.equal(restoredBoard?.scrollTop, 432);
    assert.equal(restoredBoard?.scrollLeft, 19);
    assert.equal(restoredBoard?.swipeToAdd, false);
    assert.equal(restoredBoard?.sourceDocId, 'pdf-one');
    assert.deepEqual(restoredBoard?.pageIds, [firstBoardPage.id, 'board-page-two']);
    assert.equal((await db.getDoc('pdf-one'))?.whiteboardProjectId, linkedBoard.id);
    const restoredBoardPages = await db.getWhiteboardPages(linkedBoard.id);
    const restoredFirstPage = restoredBoardPages.find((item) => item.id === firstBoardPage.id);
    assert.equal(restoredFirstPage?.width, 595);
    assert.equal(restoredFirstPage?.sourcePage, 7);
    assert.equal(restoredFirstPage?.images[0].assetId, 'board-asset-one');
    assert.deepEqual(restoredFirstPage?.solutionCovers?.[0], firstBoardPage.solutionCovers[0]);
    assert.deepEqual(restoredFirstPage?.examCard, firstBoardPage.examCard, 'exam answer visibility and selected response remain part of the lesson page');
    assert.deepEqual((await db.getWhiteboardAnnotations(linkedBoard.id, firstBoardPage.id)).map((item) => item.id), ['legacy-board-mark', 'board-page-one-mark']);
    assert.deepEqual((await db.getAnnotations(legacyBoardKey)).map((item) => item.id), ['legacy-board-mark']);
    assert.deepEqual((await db.getWhiteboardAnnotations(linkedBoard.id, 'board-page-two')).map((item) => item.id), ['board-page-two-mark']);
    assert.deepEqual(new Uint8Array(await (await db.getWhiteboardAsset(linkedBoard.id, 'board-asset-one'))!.arrayBuffer()), new Uint8Array([137, 80, 78, 71, 1]));
    assert.equal(await db.hasPresentationAnnotationRecovery('presentation-one'), false);
    assert.equal(storage.getItem('aew:toolbar'), JSON.stringify({ size: 0.8 }));
    assert.equal(storage.getItem('aew:page-settings:presentation-one'), JSON.stringify({ turnMode: 'spread' }));
    assert.equal(storage.getItem('unrelated-preference'), 'keep');

    const legacyBackup = JSON.parse(await backup.text());
    delete legacyBackup.docs.find((doc: { id: string }) => doc.id === 'pdf-one').kind;
    await db.importLocalBackup(new File([JSON.stringify(legacyBackup)], 'older-local-backup.json', { type: 'application/json' }));
    assert.equal((await db.getDoc('pdf-one'))?.kind, 'pdf', 'older v1 backups without a document kind still restore as PDFs');
    assert.deepEqual(new Uint8Array(await (await db.getBlob('pdf-one'))!.arrayBuffer()), pdfBytes);

    let editableFile: Blob | null = null;
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const previousCreateObjectUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const previousRevokeObjectUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { createElement: () => ({ click: () => undefined, href: '', download: '' }) },
    });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { setTimeout: () => 0 } });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: (blob: Blob) => { editableFile = blob; return 'blob:whiteboard-test'; } });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => undefined });
    try {
      const whiteboardExport = await import('./whiteboard-export');
      await whiteboardExport.exportEditableWhiteboard(linkedBoard.id);
      assert.ok(editableFile, 'editable board export should produce a downloadable archive');
      const importedBoard = await whiteboardExport.importEditableWhiteboard(new File([editableFile!], 'lesson.aewboard'));
      const importedProject = await db.getWhiteboardProject(importedBoard.id);
      assert.equal(importedProject?.sourceDocId, 'pdf-one');
      assert.equal(importedProject?.pageIds.length, 2);
      const importedPages = await db.getWhiteboardPages(importedBoard.id);
      const importedFirst = importedPages.find((page) => page.sourcePage === 7);
      assert.ok(importedFirst);
      assert.equal(importedFirst.images.length, 1);
       assert.deepEqual(importedFirst.solutionCovers?.[0], firstBoardPage.solutionCovers[0]);
       assert.deepEqual(importedFirst.examCard, firstBoardPage.examCard);
      assert.deepEqual((await db.getWhiteboardAnnotations(importedBoard.id, importedFirst.id)).map((item) => item.id), ['legacy-board-mark', 'board-page-one-mark']);
      const importedAsset = await db.getWhiteboardAsset(importedBoard.id, importedFirst.images[0].assetId);
      assert.equal(importedAsset?.type, 'image/png');
      assert.deepEqual(new Uint8Array(await importedAsset!.arrayBuffer()), new Uint8Array([137, 80, 78, 71, 1]));
      await db.deleteDoc(importedBoard.id);
    } finally {
      if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
      else Reflect.deleteProperty(globalThis, 'document');
      if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
      else Reflect.deleteProperty(globalThis, 'window');
      if (previousCreateObjectUrl) Object.defineProperty(URL, 'createObjectURL', previousCreateObjectUrl);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (previousRevokeObjectUrl) Object.defineProperty(URL, 'revokeObjectURL', previousRevokeObjectUrl);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (previousFileReader) Object.defineProperty(globalThis, 'FileReader', previousFileReader);
    else Reflect.deleteProperty(globalThis, 'FileReader');
  }
});
