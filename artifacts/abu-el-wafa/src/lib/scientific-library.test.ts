import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { Buffer, File as NodeFile } from 'node:buffer';
import { deleteBlob, getBlob, putBlob } from './db';
import {
  countScientificDiagramsByCategory,
  renderScientificDiagramSvg,
  SCIENTIFIC_DIAGRAMS,
} from './scientific-diagram-assets';
import { SCIENTIFIC_CATEGORIES } from './scientific-library-types';
import {
  createScientificLesson,
  createCustomScientificDiagram,
  deleteCustomScientificDiagram,
  duplicateScientificDiagram,
  exportScientificLibraryBackup,
  getScientificDiagramBlob,
  importScientificLibraryBackup,
  inspectScientificLibraryBackup,
  listScientificDiagramEntries,
  listScientificLessons,
  markScientificDiagramOpened,
  saveScientificDiagramMetadata,
  setScientificDiagramFavorite,
} from './scientific-library-store';
import {
  SCIENTIFIC_LIBRARY_BACKUP_MIME,
  saveScientificLibraryBackupFile,
  scientificLibraryBackupFilename,
} from './scientific-library-backup-file';

const storageValues = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => storageValues.get(key) ?? null,
  setItem: (key: string, value: string) => storageValues.set(key, String(value)),
  removeItem: (key: string) => storageValues.delete(key),
  clear: () => storageValues.clear(),
} as Storage;
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, configurable: true });
globalThis.File ??= NodeFile;

async function rewriteBackupManifest(backup: Blob, transform: (manifest: Record<string, any>) => void) {
  const header = new Uint8Array(await backup.slice(0, 12).arrayBuffer());
  const manifestLength = new DataView(header.buffer).getUint32(8, true);
  const manifest = JSON.parse(await backup.slice(12, 12 + manifestLength).text()) as Record<string, any>;
  transform(manifest);
  const encodedManifest = new TextEncoder().encode(JSON.stringify(manifest));
  const newHeader = new Uint8Array(header);
  new DataView(newHeader.buffer).setUint32(8, encodedManifest.byteLength, true);
  return new Blob([newHeader, encodedManifest, await backup.slice(12 + manifestLength).arrayBuffer()], { type: backup.type });
}

function makeAssetFreeBackup(diagramCount: number) {
  const manifest = {
    format: 'abu-el-wafa-scientific-library',
    version: 1,
    exportedAt: new Date(0).toISOString(),
    overrides: {},
    custom: Array.from({ length: diagramCount }, (_, index) => ({
      entry: {
        id: `portable-conflict-${index}`,
        title: { ar: `رسم ${index}`, en: `Diagram ${index}` },
        description: { ar: '', en: '' },
        category: 'biology',
        stage: '',
        grade: '',
        term: '',
        curriculumYear: '',
        chapter: '',
        lesson: '',
        topic: '',
        keywords: [],
        keyPoints: [{ ar: 'نقطة', en: 'Point' }],
        source: { title: 'مصدر', license: 'مرخص', attribution: 'منسوب للمصدر' },
        basedOnId: 'plant-cell',
        favorite: false,
        lastOpenedAt: null,
        createdAt: 1,
        updatedAt: 1,
      },
      asset: null,
    })),
    lessons: [],
  };
  const encoded = new TextEncoder().encode(JSON.stringify(manifest));
  const header = new Uint8Array(12);
  header.set(new TextEncoder().encode('AEWSLIB1'), 0);
  new DataView(header.buffer).setUint32(8, encoded.byteLength, true);
  return new Blob([header, encoded], { type: SCIENTIFIC_LIBRARY_BACKUP_MIME });
}

test('scientific library backup saver preserves its extension and handles native cancellation', async () => {
  const filename = scientificLibraryBackupFilename(new Date('2026-11-21T10:30:00.000Z'));
  assert.equal(filename, 'abu-el-wafa-scientific-library-2026-11-21.aewlibrary');
  const data = new Blob(['portable library bytes'], { type: SCIENTIFIC_LIBRARY_BACKUP_MIME });
  let selectedOptions: { defaultPath: string; filters: Array<{ extensions: string[] }> } | undefined;
  let writtenPath = '';
  let writtenBytes: Uint8Array | undefined;
  const nativeEnvironment = {
    platform: 'tauri' as const,
    android: true,
    saveNative: async (options: { title: string; defaultPath: string; filters: Array<{ name: string; extensions: string[] }> }) => {
      selectedOptions = options;
      return 'content://downloads/document/backup';
    },
    writeNative: async (path: string, bytes: Uint8Array) => { writtenPath = path; writtenBytes = bytes; },
  };
  assert.equal(await saveScientificLibraryBackupFile(data, nativeEnvironment), 'saved');
  assert.equal(selectedOptions?.defaultPath.endsWith('.aewlibrary'), true);
  assert.deepEqual(selectedOptions?.filters[0]?.extensions, [SCIENTIFIC_LIBRARY_BACKUP_MIME]);
  assert.equal(writtenPath, 'content://downloads/document/backup');
  assert.deepEqual([...writtenBytes ?? []], [...new Uint8Array(await data.arrayBuffer())]);

  let cancelledWriteCalled = false;
  assert.equal(await saveScientificLibraryBackupFile(data, {
    platform: 'tauri',
    saveNative: async () => null,
    writeNative: async () => { cancelledWriteCalled = true; },
  }), 'cancelled');
  assert.equal(cancelledWriteCalled, false);
});

test('scientific library backup saver uses Android sharing and browser downloads when needed', async () => {
  const data = new Blob(['portable library bytes'], { type: SCIENTIFIC_LIBRARY_BACKUP_MIME });
  let sharedFilename = '';
  assert.equal(await saveScientificLibraryBackupFile(data, {
    platform: 'web',
    android: true,
    canShareFile: (file) => file.type === SCIENTIFIC_LIBRARY_BACKUP_MIME,
    shareFile: async (file) => { sharedFilename = file.name; },
  }), 'shared');
  assert.ok(sharedFilename.endsWith('.aewlibrary'));

  let downloaded: { blob: Blob; filename: string } | undefined;
  assert.equal(await saveScientificLibraryBackupFile(data, {
    platform: 'web',
    download: (blob, filename) => { downloaded = { blob, filename }; },
  }), 'downloaded');
  assert.equal(downloaded?.blob, data);
  assert.ok(downloaded?.filename.endsWith('.aewlibrary'));
});

test('scientific catalog contains a useful original diagram for every subject area', () => {
  assert.equal(SCIENTIFIC_DIAGRAMS.length, 37);
  assert.deepEqual(Object.keys(countScientificDiagramsByCategory()).sort(), [...SCIENTIFIC_CATEGORIES].sort());
  for (const category of SCIENTIFIC_CATEGORIES) assert.ok((countScientificDiagramsByCategory()[category] ?? 0) >= 5);

  const ids = new Set<string>();
  for (const diagram of SCIENTIFIC_DIAGRAMS) {
    assert.ok(!ids.has(diagram.id), `duplicate diagram id: ${diagram.id}`);
    ids.add(diagram.id);
    assert.ok(diagram.title.ar && diagram.title.en);
    assert.ok(diagram.description.ar && diagram.description.en);
    assert.ok(diagram.keyPoints.length >= 3);
    assert.ok(diagram.illustration.includes('<'));
    assert.ok(diagram.source.title && diagram.source.license && diagram.source.attribution);
    assert.equal(diagram.source.url, undefined, 'project-authored diagrams must not claim an external source');
  }
});

test('diagram SVG output includes localized labels and a complete SVG wrapper', () => {
  for (const diagram of SCIENTIFIC_DIAGRAMS) {
    const arabic = renderScientificDiagramSvg(diagram, 'ar');
    const english = renderScientificDiagramSvg(diagram, 'en');
    assert.match(arabic, /^<svg\b/);
    assert.match(arabic, /<\/svg>$/);
    assert.ok(arabic.includes(diagram.title.ar));
    assert.ok(english.includes(diagram.title.en));
    assert.ok(!arabic.includes('undefined'));
    assert.ok(!english.includes('undefined'));
  }
});

test('favorites, metadata, and recent-open state persist without changing the seed catalog', () => {
  localStorageMock.clear();
  const before = listScientificDiagramEntries().find((entry) => entry.id === 'plant-cell');
  assert.ok(before);
  setScientificDiagramFavorite('plant-cell', true);
  markScientificDiagramOpened('plant-cell', 123456);
  saveScientificDiagramMetadata('plant-cell', {
    title: { ar: 'عنوان محلي', en: 'Local title' },
    topic: 'Lesson-specific topic',
  });

  const after = listScientificDiagramEntries().find((entry) => entry.id === 'plant-cell');
  assert.equal(after?.favorite, true);
  assert.equal(after?.lastOpenedAt, 123456);
  assert.equal(after?.title.en, 'Local title');
  assert.equal(after?.topic, 'Lesson-specific topic');
  assert.equal(before.title.en, 'Plant cell');
});

test('custom diagrams and duplicates persist locally and only remove an unused asset', async () => {
  localStorageMock.clear();
  const metadata = {
    title: { ar: 'رسم من المعلم', en: 'Teacher diagram' },
    description: { ar: 'رسم مخصص', en: 'Custom diagram' },
    category: 'biology' as const,
    stage: 'إعدادي',
    grade: 'الثاني',
    term: '',
    curriculumYear: '',
    chapter: 'الخلية',
    lesson: 'مراجعة',
    topic: 'رسم شخصي',
    keywords: ['خلية', 'custom'],
  };
  const invalidImage = new File([new Uint8Array([1, 2, 3, 4])], 'wrong.png', { type: 'image/png' });
  await assert.rejects(createCustomScientificDiagram(invalidImage, metadata), /لا يطابق صيغة الصورة/);
  const pngBytes = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK3sAAAAASUVORK5CYII=',
    'base64',
  ));
  const image = new File([pngBytes], 'lesson-diagram.png', { type: 'image/png' });
  const customId = await createCustomScientificDiagram(image, metadata);
  const custom = listScientificDiagramEntries().find((entry) => entry.id === customId);
  assert.ok(custom?.isCustom);
  assert.equal(custom.title.en, 'Teacher diagram');
  assert.equal((await getScientificDiagramBlob(custom))?.type, 'image/png');

  const duplicateId = duplicateScientificDiagram(customId);
  const duplicate = listScientificDiagramEntries().find((entry) => entry.id === duplicateId);
  assert.ok(duplicate?.isCustom);
  await deleteCustomScientificDiagram(customId);
  assert.ok(await getScientificDiagramBlob(duplicate), 'shared asset remains while another entry uses it');
  await deleteCustomScientificDiagram(duplicateId);
  assert.equal(await getScientificDiagramBlob(duplicate), undefined);
});

test('scientific library backup round-trips custom diagrams, image files, favorites, and edits without replacing device data', async () => {
  localStorageMock.clear();
  const metadata = {
    title: { ar: 'رسم قابل للنقل', en: 'Portable diagram' },
    description: { ar: 'وصف محلي', en: 'Local description' },
    category: 'biology' as const,
    stage: 'إعدادي',
    grade: 'الثاني الإعدادي',
    term: 'الترم الأول',
    curriculumYear: '2026',
    chapter: 'الخلية',
    lesson: 'مراجعة',
    topic: 'انتقال',
    keywords: ['خلية', 'نقل'],
  };
  const pngBytes = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK3sAAAAASUVORK5CYII=',
    'base64',
  ));
  const image = new File([pngBytes], 'portable.png', { type: 'image/png' });
  assert.equal(createScientificLesson({
    category: 'biology',
    stage: 'إعدادي',
    grade: 'الثاني الإعدادي',
    term: 'الترم الأول',
    name: 'تركيب الخلية',
  }), true);
  assert.equal(createScientificLesson({
    category: 'biology',
    stage: 'إعدادي',
    grade: 'الثاني الإعدادي',
    term: 'الترم الأول',
    name: 'تركيب الخلية',
  }), false, 'duplicate lesson names in the same class scope are not added twice');
  const sourceId = await createCustomScientificDiagram(image, metadata);
  setScientificDiagramFavorite(sourceId, true);
  setScientificDiagramFavorite('plant-cell', true);
  saveScientificDiagramMetadata('plant-cell', { topic: 'مراجعة الخلية' });
  saveScientificDiagramMetadata(sourceId, { term: 'الترم الأول' });
  const sourceEntry = listScientificDiagramEntries().find((entry) => entry.id === sourceId);
  assert.ok(sourceEntry?.assetKey);

  const archive = await exportScientificLibraryBackup();
  assert.equal(archive.type, 'application/vnd.abu-el-wafa.scientific-library');
  const sourceAssetKey = sourceEntry.assetKey;
  await deleteBlob(sourceAssetKey);
  localStorageMock.clear();
  localStorageMock.setItem('aew:settings', 'keep-target-settings');
  const existingDocumentBytes = new Blob(['existing PDF bytes'], { type: 'application/pdf' });
  await putBlob('existing-document-id', existingDocumentBytes);

  const preview = await inspectScientificLibraryBackup(archive);
  assert.equal(preview.diagramCount, 1);
  assert.equal(preview.newDiagrams, 1);
  assert.equal(preview.assetCount, 1);
  assert.equal(preview.overridesToMerge, 1);
  assert.equal(preview.lessonsAdded, 1);
  const imported = await importScientificLibraryBackup(archive);
  assert.equal(imported.importedDiagrams, 1);
  assert.equal(imported.mergedOverrides, 1);
  assert.equal(imported.lessonsAdded, 1);
  assert.equal(localStorageMock.getItem('aew:settings'), 'keep-target-settings');
  assert.deepEqual(await getBlob('existing-document-id'), existingDocumentBytes);
  const received = listScientificDiagramEntries().find((entry) => entry.id === sourceId);
  assert.equal(received?.title.en, 'Portable diagram');
  assert.equal(received?.favorite, true);
  assert.equal((await getScientificDiagramBlob(received!))?.type, 'image/png');
  assert.equal(listScientificDiagramEntries().find((entry) => entry.id === 'plant-cell')?.topic, 'مراجعة الخلية');
  assert.deepEqual(listScientificLessons(), [{
    category: 'biology',
    stage: 'إعدادي',
    grade: 'الثاني الإعدادي',
    term: 'الترم الأول',
    name: 'تركيب الخلية',
  }]);
  assert.equal(listScientificDiagramEntries().find((entry) => entry.id === sourceId)?.term, 'الترم الأول');

  const secondImport = await importScientificLibraryBackup(archive);
  assert.equal(secondImport.newDiagrams, 0);
  assert.equal(secondImport.alreadyPresent, 1);
  assert.equal(secondImport.importedDiagrams, 0);
  assert.equal(secondImport.lessonsAdded, 0);
  assert.equal(listScientificDiagramEntries().filter((entry) => entry.id === sourceId).length, 1);
  await deleteBlob('existing-document-id');
});

test('selected library export carries only chosen diagrams and merges their assets without touching other data', async () => {
  localStorageMock.clear();
  const pngBytes = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK3sAAAAASUVORK5CYII=',
    'base64',
  ));
  const image = new File([pngBytes], 'selected.png', { type: 'image/png' });
  const makeMetadata = (title: string) => ({
    title: { ar: title, en: title },
    description: { ar: `وصف ${title}`, en: `Description ${title}` },
    category: 'biology' as const,
    stage: '',
    grade: '',
    term: '',
    curriculumYear: '',
    chapter: '',
    lesson: '',
    topic: '',
    keywords: [title],
  });
  const selectedOne = await createCustomScientificDiagram(image, makeMetadata('مختار ١'));
  const selectedTwo = await createCustomScientificDiagram(image, makeMetadata('مختار ٢'));
  const omittedSource = await createCustomScientificDiagram(image, makeMetadata('غير محدد'));
  saveScientificDiagramMetadata('plant-cell', { topic: 'تعديل المصدر' });
  createScientificLesson({
    category: 'biology', stage: 'إعدادي', grade: 'الثاني الإعدادي', term: 'الترم الأول', name: 'درس المصدر',
  });

  await assert.rejects(exportScientificLibraryBackup([]), /حدد رسمًا واحدًا/);
  await assert.rejects(exportScientificLibraryBackup(['plant-cell']), /الرسوم التي أُضيفت/);
  const sourceEntries = listScientificDiagramEntries().filter((entry) => entry.isCustom);
  const sourceAssetKeys = sourceEntries.map((entry) => entry.assetKey).filter((key): key is string => Boolean(key));
  const archive = await exportScientificLibraryBackup([selectedOne, selectedTwo]);
  const header = new Uint8Array(await archive.slice(0, 12).arrayBuffer());
  const manifestLength = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(8, true);
  const manifest = JSON.parse(await archive.slice(12, 12 + manifestLength).text()) as {
    custom: Array<{ entry: { id: string }; asset: { length: number } | null }>;
    overrides: Record<string, unknown>;
    lessons: unknown[];
  };
  assert.deepEqual(manifest.custom.map((diagram) => diagram.entry.id).sort(), [selectedOne, selectedTwo].sort());
  assert.ok(manifest.custom.every((diagram) => diagram.asset?.length === pngBytes.byteLength));
  assert.deepEqual(manifest.overrides, {});
  assert.deepEqual(manifest.lessons, []);
  const selectedSummary = await inspectScientificLibraryBackup(archive);
  assert.equal(selectedSummary.diagramCount, 2);
  assert.equal(selectedSummary.assetCount, 2);
  assert.equal(selectedSummary.overridesToMerge, 0);
  assert.equal(selectedSummary.lessonsAdded, 0);

  await Promise.all(sourceAssetKeys.map((key) => deleteBlob(key)));
  localStorageMock.clear();
  const targetOnly = await createCustomScientificDiagram(image, makeMetadata('موجود على الجهاز الآخر'));
  saveScientificDiagramMetadata('plant-cell', { topic: 'تعديل الجهاز الآخر' });
  createScientificLesson({
    category: 'biology', stage: 'إعدادي', grade: 'الثاني الإعدادي', term: 'الترم الأول', name: 'درس محلي',
  });
  localStorageMock.setItem('aew:settings', 'target-settings');
  const existingDocumentBytes = new Blob(['untouched PDF bytes'], { type: 'application/pdf' });
  await putBlob('selected-export-existing-document', existingDocumentBytes);

  const imported = await importScientificLibraryBackup(archive);
  assert.equal(imported.importedDiagrams, 2);
  assert.equal(imported.mergedOverrides, 0);
  assert.equal(imported.lessonsAdded, 0);
  const receivedEntries = listScientificDiagramEntries().filter((entry) => entry.isCustom);
  assert.deepEqual(new Set(receivedEntries.map((entry) => entry.id)), new Set([selectedOne, selectedTwo, targetOnly]));
  assert.equal(receivedEntries.find((entry) => entry.id === omittedSource), undefined);
  for (const id of [selectedOne, selectedTwo]) {
    const received = receivedEntries.find((entry) => entry.id === id);
    assert.equal((await getScientificDiagramBlob(received!))?.size, pngBytes.byteLength);
  }
  assert.equal(receivedEntries.find((entry) => entry.id === targetOnly)?.title.en, 'موجود على الجهاز الآخر');
  assert.equal(listScientificDiagramEntries().find((entry) => entry.id === 'plant-cell')?.topic, 'تعديل الجهاز الآخر');
  assert.deepEqual(listScientificLessons().map((lesson) => lesson.name), ['درس محلي']);
  assert.equal(localStorageMock.getItem('aew:settings'), 'target-settings');
  assert.deepEqual(await getBlob('selected-export-existing-document'), existingDocumentBytes);

  const repeatedImport = await importScientificLibraryBackup(archive);
  assert.equal(repeatedImport.importedDiagrams, 0);
  assert.equal(repeatedImport.alreadyPresent, 2);
  assert.equal(listScientificDiagramEntries().filter((entry) => entry.id === selectedOne).length, 1);
  saveScientificDiagramMetadata(selectedOne, { topic: 'تعديل محلي يحفظ عند التعارض' });
  const conflict = await inspectScientificLibraryBackup(archive);
  assert.equal(conflict.conflictingDiagrams, 1);
  assert.equal(conflict.alreadyPresent, 1);
  await importScientificLibraryBackup(archive);
  assert.equal(listScientificDiagramEntries().find((entry) => entry.id === selectedOne)?.topic, 'تعديل محلي يحفظ عند التعارض');
  assert.equal(listScientificDiagramEntries().filter((entry) => entry.id === selectedOne).length, 1);
  await deleteBlob('selected-export-existing-document');
});

test('older library backups without term or lesson fields remain importable', async () => {
  localStorageMock.clear();
  const metadata = {
    title: { ar: 'رسم قديم', en: 'Older diagram' },
    description: { ar: '', en: '' },
    category: 'biology' as const,
    stage: '',
    grade: '',
    term: '',
    curriculumYear: '',
    chapter: '',
    lesson: '',
    topic: '',
    keywords: [],
  };
  const pngBytes = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK3sAAAAASUVORK5CYII=',
    'base64',
  ));
  const id = await createCustomScientificDiagram(new File([pngBytes], 'older.png', { type: 'image/png' }), metadata);
  const archive = await exportScientificLibraryBackup();
  const sourceEntry = listScientificDiagramEntries().find((entry) => entry.id === id);
  assert.ok(sourceEntry?.assetKey);
  await deleteBlob(sourceEntry.assetKey);
  const legacyArchive = await rewriteBackupManifest(archive, (manifest) => {
    delete manifest.lessons;
    delete manifest.custom[0].entry.term;
  });
  localStorageMock.clear();
  const result = await importScientificLibraryBackup(legacyArchive);
  assert.equal(result.importedDiagrams, 1);
  assert.equal(result.lessonsAdded, 0);
  assert.equal(listScientificDiagramEntries().find((entry) => entry.id === id)?.term, '');
  assert.deepEqual(listScientificLessons(), []);
});

test('scientific library imports skip conflicting IDs and reject corrupted images before changing storage', async () => {
  localStorageMock.clear();
  const metadata = {
    title: { ar: 'رسم تعارض', en: 'Conflict diagram' },
    description: { ar: '', en: '' },
    category: 'physics' as const,
    stage: '',
    grade: '',
    term: '',
    curriculumYear: '',
    chapter: '',
    lesson: '',
    topic: '',
    keywords: [],
  };
  const pngBytes = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK3sAAAAASUVORK5CYII=',
    'base64',
  ));
  const id = await createCustomScientificDiagram(new File([pngBytes], 'conflict.png', { type: 'image/png' }), metadata);
  saveScientificDiagramMetadata('plant-cell', { topic: 'تعديل من الجهاز المصدر' });
  const archive = await exportScientificLibraryBackup();
  const saved = JSON.parse(localStorageMock.getItem('aew:scientific-library:v1')!);
  saved.custom[0].topic = 'تعديل محلي لا يستبدل';
  localStorageMock.setItem('aew:scientific-library:v1', JSON.stringify(saved));
  saveScientificDiagramMetadata('plant-cell', { topic: 'تعديل محلي مختلف' });
  const conflict = await inspectScientificLibraryBackup(archive);
  assert.equal(conflict.newDiagrams, 0);
  assert.equal(conflict.conflictingDiagrams, 1);
  assert.equal(conflict.conflictingOverrides, 1);
  assert.deepEqual(
    conflict.conflictingItems.map((item) => item.title.ar).sort(),
    ['الخلية النباتية', 'رسم تعارض'].sort(),
  );
  const before = localStorageMock.getItem('aew:scientific-library:v1');
  const result = await importScientificLibraryBackup(archive);
  assert.equal(result.importedDiagrams, 0);
  assert.equal(localStorageMock.getItem('aew:scientific-library:v1'), before);
  assert.equal(listScientificDiagramEntries().find((entry) => entry.id === id)?.topic, 'تعديل محلي لا يستبدل');
  assert.equal(listScientificDiagramEntries().find((entry) => entry.id === 'plant-cell')?.topic, 'تعديل محلي مختلف');

  const bytes = new Uint8Array(await archive.arrayBuffer());
  const manifestBytes = new DataView(bytes.buffer).getUint32(8, true);
  bytes[12 + manifestBytes] = 0;
  const corrupted = new Blob([bytes], { type: archive.type });
  const storageBeforeCorruptionCheck = localStorageMock.getItem('aew:scientific-library:v1');
  await assert.rejects(importScientificLibraryBackup(corrupted), /لا يطابق صيغتها/);
  assert.equal(localStorageMock.getItem('aew:scientific-library:v1'), storageBeforeCorruptionCheck);
});

test('scientific library conflict preview caps long lists and reports the full number', async () => {
  localStorageMock.clear();
  const archive = makeAssetFreeBackup(120);
  const imported = await importScientificLibraryBackup(archive);
  assert.equal(imported.importedDiagrams, 120);

  const saved = JSON.parse(localStorageMock.getItem('aew:scientific-library:v1')!);
  saved.custom = saved.custom.map((entry: { topic: string }) => ({ ...entry, topic: 'تعديل محلي' }));
  localStorageMock.setItem('aew:scientific-library:v1', JSON.stringify(saved));

  const summary = await inspectScientificLibraryBackup(archive);
  assert.equal(summary.conflictingDiagrams, 120);
  assert.equal(summary.conflictingItemCount, 120);
  assert.equal(summary.conflictingItems.length, 100);
  assert.equal(summary.conflictingItemsTruncated, true);
  assert.equal(summary.conflictingItems[0]?.title.ar, 'رسم 0');
});

test('scientific library export refuses to create a package with a missing image file', async () => {
  localStorageMock.clear();
  const metadata = {
    title: { ar: 'رسم بلا ملف', en: 'Diagram without a file' },
    description: { ar: '', en: '' },
    category: 'biology' as const,
    stage: '',
    grade: '',
    term: '',
    curriculumYear: '',
    chapter: '',
    lesson: '',
    topic: '',
    keywords: [],
  };
  const pngBytes = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK3sAAAAASUVORK5CYII=',
    'base64',
  ));
  const id = await createCustomScientificDiagram(new File([pngBytes], 'missing.png', { type: 'image/png' }), metadata);
  const entry = listScientificDiagramEntries().find((item) => item.id === id);
  assert.ok(entry?.assetKey);
  await deleteBlob(entry.assetKey);
  await assert.rejects(exportScientificLibraryBackup(), /لم تُنشأ نسخة ناقصة/);
});

test('failed library metadata commit removes staged image blobs and preserves local preferences', async () => {
  localStorageMock.clear();
  const metadata = {
    title: { ar: 'رسم التراجع', en: 'Rollback diagram' },
    description: { ar: '', en: '' },
    category: 'geology' as const,
    stage: '',
    grade: '',
    term: '',
    curriculumYear: '',
    chapter: '',
    lesson: '',
    topic: '',
    keywords: [],
  };
  const pngBytes = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK3sAAAAASUVORK5CYII=',
    'base64',
  ));
  const id = await createCustomScientificDiagram(new File([pngBytes], 'rollback.png', { type: 'image/png' }), metadata);
  const archive = await exportScientificLibraryBackup();
  const sourceEntry = listScientificDiagramEntries().find((item) => item.id === id);
  assert.ok(sourceEntry?.assetKey);
  await deleteBlob(sourceEntry.assetKey);
  localStorageMock.clear();
  localStorageMock.setItem('aew:settings', 'keep-on-rollback');
  const originalSetItem = localStorageMock.setItem.bind(localStorageMock);
  localStorageMock.setItem = (key: string, value: string) => {
    if (key === 'aew:scientific-library:v1') throw new Error('simulated local storage failure');
    originalSetItem(key, value);
  };
  try {
    await assert.rejects(importScientificLibraryBackup(archive), /simulated local storage failure/);
  } finally {
    localStorageMock.setItem = originalSetItem;
  }
  assert.equal(await getBlob(`aew:science-library:asset:${id}`), undefined);
  assert.equal(localStorageMock.getItem('aew:scientific-library:v1'), null);
  assert.equal(localStorageMock.getItem('aew:settings'), 'keep-on-rollback');
});

test('metadata edits reject empty names and unsupported categories', () => {
  assert.throws(() => saveScientificDiagramMetadata('plant-cell', {
    title: { ar: '', en: '' },
  }), /اسم الرسم/);
  assert.throws(() => saveScientificDiagramMetadata('plant-cell', {
    category: 'unsupported' as never,
  }), /فئة علمية/);
});
