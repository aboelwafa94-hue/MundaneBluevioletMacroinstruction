import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { Buffer, File as NodeFile } from 'node:buffer';
import {
  countScientificDiagramsByCategory,
  renderScientificDiagramSvg,
  SCIENTIFIC_DIAGRAMS,
} from './scientific-diagram-assets';
import { SCIENTIFIC_CATEGORIES } from './scientific-library-types';
import {
  createCustomScientificDiagram,
  deleteCustomScientificDiagram,
  duplicateScientificDiagram,
  getScientificDiagramBlob,
  listScientificDiagramEntries,
  markScientificDiagramOpened,
  saveScientificDiagramMetadata,
  setScientificDiagramFavorite,
} from './scientific-library-store';

const storageValues = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => storageValues.get(key) ?? null,
  setItem: (key: string, value: string) => storageValues.set(key, String(value)),
  removeItem: (key: string) => storageValues.delete(key),
  clear: () => storageValues.clear(),
} as Storage;
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, configurable: true });
globalThis.File ??= NodeFile;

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

test('metadata edits reject empty names and unsupported categories', () => {
  assert.throws(() => saveScientificDiagramMetadata('plant-cell', {
    title: { ar: '', en: '' },
  }), /اسم الرسم/);
  assert.throws(() => saveScientificDiagramMetadata('plant-cell', {
    category: 'unsupported' as never,
  }), /فئة علمية/);
});
