import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';
import { whiteboardPhotoLibraryKey } from './whiteboard-state';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

const meta = (id: string, kind: 'pdf' | 'pptx' | 'note', title: string, lastPage: number, folderId: string | null = null) => ({
  id,
  kind,
  title,
  createdAt: 100,
  updatedAt: 200,
  openedAt: 150,
  favorite: true,
  folderId,
  pageCount: kind === 'pdf' ? 12 : kind === 'pptx' ? 5 : 3,
  size: 4,
  thumbnail: null,
  lastPage,
  ...(kind === 'pptx' ? { pageWidth: 960, pageHeight: 540 } : {}),
});

const annotation = (id: string) => [{ id } as unknown as AnnObj];

test('local backup/restore preserves PDF and PPTX bytes, folder tree, per-page annotations, and reading position', async () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const previousFileReader = Object.getOwnPropertyDescriptor(globalThis, 'FileReader');
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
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
    await db.putFolder({ id: 'unit-1', name: 'Unit 1', createdAt: 3, parentId: 'biology' });
    await db.putFolder({ id: 'revision', name: 'Revision', createdAt: 4, parentId: 'unit-1' });
    const pdfBytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55, 0, 1]);
    const pptxBytes = new Uint8Array([80, 75, 3, 4, 0, 1, 2, 3, 4]);
    const largePdfBytes = new Uint8Array(4 * 1024 * 1024).fill(7);
    await db.createDoc(meta('pdf-one', 'pdf', 'Arabic exam', 7, 'revision'), new Blob([pdfBytes], { type: 'application/pdf' }));
    await db.createDoc(
      { ...meta('large-pdf', 'pdf', 'Large exam', 2, 'unit-1'), size: largePdfBytes.byteLength },
      new Blob([largePdfBytes], { type: 'application/pdf' }),
    );
    await db.createDoc(meta('presentation-one', 'pptx', 'Biology lesson', 4, 'biology'), new Blob([pptxBytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
    await db.createDoc(meta('note-one', 'note', 'Study note', 1, 'grade-3'));
    await db.saveStartupPortrait(new Blob(['saved startup portrait'], { type: 'image/jpeg' }));
    await db.saveStartupBackground(new Blob(['saved startup background'], { type: 'image/webp' }));
    const photoBlobKey = 'aew:whiteboard-photo:local-test-photo';
    const photoBytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    await db.putBlob(photoBlobKey, new Blob([photoBytes], { type: 'image/png' }));
    storage.setItem(whiteboardPhotoLibraryKey, JSON.stringify([{
      id: 'local-test-photo', name: 'template background.png', blobKey: photoBlobKey,
      width: 500, height: 700, createdAt: 123,
    }]));
    const sharedBoardOwner = 'workspace-whiteboard:pdf-one:presentation-one';
    const sharedBoardPage = db.annKey(sharedBoardOwner, 'board', 2);
    await db.saveAnnotationBatch(sharedBoardOwner, [[sharedBoardPage, [{
      id: 'shared-board-photo', type: 'image', color: '#13213a', x: 0, y: 0, width: 500, height: 700,
      src: '', assetId: photoBlobKey, opacity: 0.65, placement: 'behind',
    } as unknown as AnnObj]]]);

    const slide1 = db.annKey('presentation-one', 'page', 1);
    const slide4 = db.annKey('presentation-one', 'page', 4);
    const teachingToolsPage = db.annKey('pdf-one', 'page', 6);
    const teachingToolsAnnotations: AnnObj[] = [
      { id: 'question-cutout', type: 'image', color: '#13213a', x: 20, y: 30, width: 180, height: 90, src: 'data:image/png;base64,aGVsbG8=', lockAspectRatio: true },
      { id: 'solution-cover', type: 'solution-cover', color: '#ffffff', width: 2, points: [210, 100, 340, 100, 340, 190, 210, 190], revealed: false },
      { id: 'exam-question', type: 'exam-question', color: '#0f6e73', x: 25, y: 220, width: 300, height: 180, question: 'ما الناتج؟', options: ['٢', '٣'], correctIndex: 1, revealed: false, selectedIndex: 0 },
    ];
    await db.saveAnnotationBatch('pdf-one', [[teachingToolsPage, teachingToolsAnnotations]]);
    await db.saveAnnotationBatch('presentation-one', [[slide1, annotation('slide-1-mark')], [slide4, annotation('slide-4-mark')]]);
    const cleared = await db.clearPresentationAnnotations('presentation-one');
    assert.equal(cleared.clearedCount, 2);
    assert.deepEqual(cleared.entries.map(([key, objects]) => [key, objects.map((item) => item.id)]), [
      [slide1, ['slide-1-mark']],
      [slide4, ['slide-4-mark']],
    ]);
    assert.equal(await db.hasPresentationAnnotationRecovery('presentation-one'), true);
    const recovered = await db.restorePresentationAnnotations('presentation-one');
    assert.equal(recovered.restoredCount, 2);
    assert.deepEqual((await db.getAnnotations(slide4)).map((item) => item.id), ['slide-4-mark']);

    const notePage = db.annKey('note-one', 'page', 1);
    const noteBoard = db.annKey('note-one', 'board', 2);
    await db.saveAnnotationBatch('note-one', [[notePage, annotation('note-page-mark')], [noteBoard, annotation('note-board-mark')]]);
    const clearedNote = await db.clearPresentationAnnotations('note-one');
    assert.equal(clearedNote.clearedCount, 2);
    assert.deepEqual((await db.getAnnotations(notePage)).map((item) => item.id), []);
    assert.deepEqual((await db.getAnnotations(noteBoard)).map((item) => item.id), []);
    const restoredNote = await db.restorePresentationAnnotations('note-one');
    assert.equal(restoredNote.restoredCount, 2);
    assert.deepEqual((await db.getAnnotations(noteBoard)).map((item) => item.id), ['note-board-mark']);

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

    const invalidBase64 = JSON.parse(await backup.text()) as { blobs: Array<{ data: string }> };
    invalidBase64.blobs[0].data = `${invalidBase64.blobs[0].data.slice(0, -1)}!`;
    await assert.rejects(
      db.importLocalBackup(new File([JSON.stringify(invalidBase64)], 'invalid-base64-backup.json', { type: 'application/json' })),
      /بيانات ملف داخل النسخة الاحتياطية غير صالحة/,
    );
    assert.equal((await db.getDoc('large-pdf'))?.size, largePdfBytes.byteLength, 'invalid base64 must not clear current document data');

    const isolatedStorage = new MemoryStorage();
    isolatedStorage.setItem('aew:toolbar', JSON.stringify({ size: 0.2 }));
    isolatedStorage.setItem('aew:target-only', 'remove on restore');
    isolatedStorage.setItem('unrelated-preference', 'keep in target profile');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: isolatedStorage });
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: new IDBFactory() });
    db.resetDbConnection();
    await db.putFolder({ id: 'target-only-folder', name: 'Target only', createdAt: 10, parentId: null });
    await db.createDoc(meta('temporary', 'pdf', 'Temporary', 1), new Blob(['temporary'], { type: 'application/pdf' }));

    await db.importLocalBackup(new File([backup], 'local-backup.json', { type: 'application/json' }));
    assert.equal(await db.getDoc('temporary'), undefined, 'restoring into the isolated profile replaces its previous documents');
    assert.equal((await db.getDoc('pdf-one'))?.lastPage, 7);
    assert.equal((await db.getDoc('pdf-one'))?.folderId, 'revision');
    assert.equal((await db.getDoc('large-pdf'))?.size, largePdfBytes.byteLength);
    assert.equal((await db.getDoc('large-pdf'))?.folderId, 'unit-1');
    assert.equal((await db.getDoc('presentation-one'))?.lastPage, 4);
    assert.equal((await db.getDoc('presentation-one'))?.folderId, 'biology');
    assert.equal((await db.getDoc('note-one'))?.folderId, 'grade-3');
    assert.deepEqual((await db.listFolders()).map(({ id, parentId }) => [id, parentId]).sort(), [
      ['biology', 'grade-3'],
      ['grade-3', null],
      ['revision', 'unit-1'],
      ['unit-1', 'biology'],
    ]);
    assert.deepEqual(new Uint8Array(await (await db.getBlob('pdf-one'))!.arrayBuffer()), pdfBytes);
    assert.deepEqual(new Uint8Array(await (await db.getBlob('large-pdf'))!.arrayBuffer()), largePdfBytes);
    assert.deepEqual(new Uint8Array(await (await db.getBlob('presentation-one'))!.arrayBuffer()), pptxBytes);
    assert.equal(await (await db.getStartupPortrait())?.text(), 'saved startup portrait');
    assert.equal(await (await db.getStartupBackground())?.text(), 'saved startup background');
    assert.equal((await db.getDoc('note-one'))?.kind, 'note');
    assert.deepEqual((await db.getAnnotations(notePage)).map((item) => item.id), ['note-page-mark']);
    assert.deepEqual((await db.getAnnotations(noteBoard)).map((item) => item.id), ['note-board-mark']);
    assert.deepEqual((await db.getAnnotations(slide1)).map((item) => item.id), ['slide-1-mark']);
    assert.deepEqual((await db.getAnnotations(slide4)).map((item) => item.id), ['slide-4-mark']);
    assert.deepEqual(await db.getAnnotations(teachingToolsPage), teachingToolsAnnotations,
      'cropped image data, hidden solution state, and exam answers remain local annotation records through backup restore');
    assert.deepEqual(new Uint8Array(await (await db.getBlob(photoBlobKey))!.arrayBuffer()), photoBytes);
    assert.deepEqual(JSON.parse(storage.getItem(whiteboardPhotoLibraryKey) ?? '[]'), [{
      id: 'local-test-photo', name: 'template background.png', blobKey: photoBlobKey,
      width: 500, height: 700, createdAt: 123,
    }]);
    assert.equal((await db.getAnnotations(sharedBoardPage))[0]?.id, 'shared-board-photo',
      'shared whiteboard images and their local assets remain restorable');
    assert.equal(await db.hasPresentationAnnotationRecovery('presentation-one'), false);
    assert.equal(isolatedStorage.getItem('aew:toolbar'), JSON.stringify({ size: 0.8 }));
    assert.equal(isolatedStorage.getItem('aew:page-settings:presentation-one'), JSON.stringify({ turnMode: 'spread' }));
    assert.equal(isolatedStorage.getItem('aew:target-only'), null);
    assert.equal(isolatedStorage.getItem('unrelated-preference'), 'keep in target profile');

    const legacyBackup = JSON.parse(await backup.text());
    delete legacyBackup.docs.find((doc: { id: string }) => doc.id === 'pdf-one').kind;
    await db.importLocalBackup(new File([JSON.stringify(legacyBackup)], 'older-local-backup.json', { type: 'application/json' }));
    assert.equal((await db.getDoc('pdf-one'))?.kind, 'pdf', 'older v1 backups without a document kind still restore as PDFs');
    assert.deepEqual(new Uint8Array(await (await db.getBlob('pdf-one'))!.arrayBuffer()), pdfBytes);
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (previousFileReader) Object.defineProperty(globalThis, 'FileReader', previousFileReader);
    else Reflect.deleteProperty(globalThis, 'FileReader');
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
    db.resetDbConnection();
  }
});
