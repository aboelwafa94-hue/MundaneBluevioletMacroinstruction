import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import type { DocMeta, Folder } from './db';
import { buildLibraryIndex } from './library-index';

test('a 600-PDF nested local library indexes, searches, counts, navigates, and moves correctly', async (t) => {
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: new IDBFactory() });
  const db = await import('./db');
  db.resetDbConnection();

  try {
    const database = await db.openDb();
    const tx = database.transaction(['docs', 'folders', 'blobs'], 'readwrite');
    const docStore = tx.objectStore('docs');
    const folderStore = tx.objectStore('folders');
    const blobStore = tx.objectStore('blobs');
    const folders: Folder[] = [];
    const unitIds: string[] = [];
    const subjects = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Arabic', 'English'];

    for (let grade = 1; grade <= 8; grade++) {
      const gradeId = `grade-${grade}`;
      folders.push({ id: gradeId, name: `Grade ${grade}`, createdAt: grade, parentId: null });
      for (const subject of subjects) {
        const subjectId = `${gradeId}-${subject.toLowerCase()}`;
        folders.push({ id: subjectId, name: subject, createdAt: grade, parentId: gradeId });
        for (let unit = 1; unit <= 3; unit++) {
          const unitId = `${subjectId}-unit-${unit}`;
          folders.push({ id: unitId, name: `Unit ${unit}`, createdAt: unit, parentId: subjectId });
          unitIds.push(unitId);
        }
      }
    }

    for (const folder of folders) folderStore.put(folder);
    const pdfBytes = new Uint8Array(512);
    pdfBytes.set(new TextEncoder().encode('%PDF-1.7\n'));
    for (let index = 0; index < 600; index++) {
      const id = `school-pdf-${String(index).padStart(4, '0')}`;
      const folderId = unitIds[index % unitIds.length]!;
      docStore.put({
        id,
        kind: 'pdf',
        title: `Lesson ${index + 1}`,
        createdAt: index,
        updatedAt: index,
        openedAt: index % 4 === 0 ? index : null,
        favorite: index % 7 === 0,
        folderId,
        pageCount: 12,
        size: pdfBytes.byteLength,
        thumbnail: null,
        lastPage: 1,
      } satisfies DocMeta);
      blobStore.put(new Blob([pdfBytes], { type: 'application/pdf' }), id);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    const readStarted = performance.now();
    const [docs, storedFolders] = await Promise.all([db.listDocs(), db.listFolders()]);
    const readMs = performance.now() - readStarted;
    const indexStarted = performance.now();
    const library = buildLibraryIndex(docs, storedFolders);
    const indexMs = performance.now() - indexStarted;

    assert.equal(docs.length, 600);
    assert.equal(storedFolders.length, 200);
    assert.equal(storedFolders.filter((folder) => folder.parentId === 'grade-3').length, 6);
    assert.equal(storedFolders.filter((folder) => folder.parentId === 'grade-3-chemistry').length, 3);
    assert.equal(library.folderDepths.get('grade-3-chemistry-unit-2'), 2);
    assert.equal(library.folderLabels.get('grade-3-chemistry-unit-2'), 'Grade 3 / Chemistry / Unit 2');
    assert.equal(library.folderPreviewDocs.get('grade-3-chemistry-unit-2')?.length, 3);

    const searchStarted = performance.now();
    const chemistryResults = docs.filter((doc) => (library.searchableText.get(doc.id) ?? '').includes('chemistry'));
    const searchMs = performance.now() - searchStarted;
    assert.ok(chemistryResults.length > 0 && chemistryResults.length < docs.length);
    assert.equal(
      library.folderCounts.get('grade-3'),
      docs.filter((doc) => (library.folderLabels.get(doc.folderId ?? '') ?? '').startsWith('Grade 3 /')).length,
    );

    const sample = docs[0]!;
    const original = await db.getDoc(sample.id);
    const originalPdf = await db.getBlob(sample.id);
    await db.updateDoc(sample.id, { folderId: 'grade-3-chemistry-unit-2' });
    const moved = await db.getDoc(sample.id);
    assert.equal(moved?.folderId, 'grade-3-chemistry-unit-2');
    assert.deepEqual({ ...moved, folderId: original?.folderId }, original);
    const movedPdf = await db.getBlob(sample.id);
    assert.ok(originalPdf && movedPdf);
    assert.deepEqual(new Uint8Array(await movedPdf.arrayBuffer()), new Uint8Array(await originalPdf.arrayBuffer()));

    t.diagnostic(`600 local PDFs / 200 folders: IndexedDB read ${readMs.toFixed(1)} ms; library indexing ${indexMs.toFixed(1)} ms; 600-record search ${searchMs.toFixed(1)} ms`);
    database.close();
    db.resetDbConnection();
  } finally {
    db.resetDbConnection();
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});
