import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { listDictionaryEntries, openDb, putDictionaryEntry } from './db';
import {
  activateArabTermStore,
  createArabTermEntry,
  openArabTermDatabase,
  readArabTermSearch,
  readArabTermStatus,
  saveArabTermCatalog,
  writeArabTermBatch,
  type ArabTermStoredEntry,
} from './arabterm';

function storedEntry(
  id: number,
  english: string,
  arabic: string,
  description: string | null,
  dictionaryId: number,
): ArabTermStoredEntry {
  return {
    id,
    english,
    englishNormalized: english.toLowerCase(),
    englishTokens: english.toLowerCase().split(/\s+/u),
    arabic,
    description,
    dictionaryId,
    sourceUri: null,
    sourcePage: null,
  };
}

test('filters unusable bilingual rows and indexes English headwords', () => {
  assert.equal(createArabTermEntry({
    id: 1,
    english: '',
    arabic: 'ماء',
    dictionary_id: 2,
  }), null);
  assert.equal(createArabTermEntry({
    id: 2,
    english: 'water',
    arabic: '  ',
    dictionary_id: 2,
  }), null);

  const entry = createArabTermEntry({
    id: 7,
    english: '  Water Supply  ',
    arabic: 'إمدادات المياه',
    description: '  شبكة لتزويد المياه  ',
    dictionary_id: 4,
  });
  assert.equal(entry?.english, 'Water Supply');
  assert.equal(entry?.englishNormalized, 'water supply');
  assert.deepEqual(entry?.englishTokens, ['water', 'supply']);
  assert.equal(entry?.arabic, 'إمدادات المياه');
  assert.equal(entry?.description, 'شبكة لتزويد المياه');
  assert.equal(createArabTermEntry({
    id: 8,
    english: 'Water',
    arabic: 'ماء',
    dictionary_id: 4,
    uri: 'javascript:alert(1)',
  })?.sourceUri, null);
  assert.equal(createArabTermEntry({
    id: 9,
    english: 'Water',
    arabic: 'ماء',
    dictionary_id: 4,
    uri: 'https://example.org/term',
    page: 12,
  })?.sourcePage, '12');
});

test('keeps distinct meanings and source metadata while grouping normalized duplicates', async () => {
  const personal = {
    id: 'arabterm-protection-marker',
    source: 'مفردة شخصية',
    sourceLanguage: 'ar' as const,
    meanings: ['personal meaning'],
    favorite: true,
    updatedAt: 123,
  };
  await putDictionaryEntry(personal);
  const personalBefore = await listDictionaryEntries();
  const appDbBefore = await openDb();
  const appVersionBefore = appDbBefore.version;
  const appStoresBefore = [...appDbBefore.objectStoreNames];
  appDbBefore.close();

  const arabTermDb = await openArabTermDatabase();
  assert.equal(arabTermDb.name, 'abu-el-wafa-arabterm-index');
  assert.notEqual(arabTermDb.name, 'abu-el-wafa-studio');

  const entries = [
    storedEntry(1, 'Water', 'ماء', 'A common liquid', 4),
    storedEntry(2, 'water', 'مَاء', 'A common liquid', 5),
    storedEntry(3, 'water', 'ماء', 'A liquid used in engineering', 6),
    storedEntry(4, 'Water engineering', 'هندسة المياه', null, 6),
  ];
  await writeArabTermBatch('terms-a', entries);
  await saveArabTermCatalog('terms-a', {
    dictionaries: {
      '4': {
        id: 4,
        nameArabic: 'مسرد الهندسة',
        nameEnglish: 'Engineering Glossary',
        slug: 'engineering-glossary',
        archiveUrl: null,
        domains: [{ slug: 'engineering', nameArabic: 'هندسة', nameEnglish: 'Engineering' }],
      },
      '5': {
        id: 5,
        nameArabic: 'مسرد الطاقة',
        nameEnglish: 'Energy Glossary',
        slug: 'energy-glossary',
        archiveUrl: null,
        domains: [{ slug: 'energy', nameArabic: 'طاقة', nameEnglish: 'Energy' }],
      },
      '6': {
        id: 6,
        nameArabic: 'مسرد المياه',
        nameEnglish: 'Water Glossary',
        slug: 'water-glossary',
        archiveUrl: null,
        domains: [{ slug: 'water', nameArabic: 'مياه', nameEnglish: 'Water' }],
      },
    },
  });
  await activateArabTermStore({
    key: 'active',
    storeName: 'terms-a',
    revision: 'test-revision',
    recordCount: entries.length,
    installedAt: 123,
  });

  const results = await readArabTermSearch('water');
  const water = results.find((result) => result.arabic === 'ماء');
  assert.ok(water);
  assert.equal(water.english, 'Water');
  assert.deepEqual(water.descriptions, ['A common liquid', 'A liquid used in engineering']);
  assert.equal(water.sources.length, 3);
  assert.deepEqual(
    water.sources.map((source) => source.nameEnglish).sort(),
    ['Energy Glossary', 'Engineering Glossary', 'Water Glossary'],
  );
  assert.equal((await readArabTermSearch('engineering'))[0]?.arabic, 'هندسة المياه');
  assert.equal((await readArabTermStatus()).recordCount, 4);

  const appDbAfter = await openDb();
  assert.equal(appDbAfter.version, appVersionBefore);
  assert.deepEqual([...appDbAfter.objectStoreNames], appStoresBefore);
  appDbAfter.close();
  assert.deepEqual(await listDictionaryEntries(), personalBefore);
});
