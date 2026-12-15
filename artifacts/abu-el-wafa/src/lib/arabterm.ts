import { normalizeDictionaryTerm } from './dictionary-text';

export const ARABTERM_DATABASE_NAME = 'abu-el-wafa-arabterm-index';
export const ARABTERM_SETTINGS_KEY = 'aew:arabterm-settings:v1';
export const ARABTERM_SETTINGS_EVENT = 'aew:arabterm-settings-change';
export const ARABTERM_STATUS_EVENT = 'aew:arabterm-status-change';
export const ARABTERM_TERMS_STORES = ['terms-a', 'terms-b'] as const;
export type ArabTermTermsStore = typeof ARABTERM_TERMS_STORES[number];

export const ARABTERM_DATASET_REVISION = '3b05026c72e6e6f530f4d6efc9f43d02fd450b62';
export const ARABTERM_DATASET_URL = 'https://huggingface.co/datasets/forzagreen/arabterm';
export const ARABTERM_REPOSITORY_URL = 'https://github.com/forzagreen/arabterm';
export const ARABTERM_DATASET_REVISION_URL = `${ARABTERM_DATASET_URL}/tree/${ARABTERM_DATASET_REVISION}`;
export const ARABTERM_LICENSE_URL = `${ARABTERM_REPOSITORY_URL}/blob/main/LICENSE`;
export const ARABTERM_FILES = {
  terms: {
    url: `https://huggingface.co/datasets/forzagreen/arabterm/resolve/${ARABTERM_DATASET_REVISION}/data/terms.parquet`,
    bytes: 39_094_553,
    rows: 720_680,
  },
  dictionaries: {
    url: `https://huggingface.co/datasets/forzagreen/arabterm/resolve/${ARABTERM_DATASET_REVISION}/data/dictionaries.parquet`,
    bytes: 17_622,
    rows: 130,
  },
  domains: {
    url: `https://huggingface.co/datasets/forzagreen/arabterm/resolve/${ARABTERM_DATASET_REVISION}/data/domains.parquet`,
    bytes: 3_495,
    rows: 25,
  },
} as const;

export interface ArabTermSettings {
  enabled: boolean;
}

export interface ArabTermDomain {
  slug: string;
  nameArabic: string;
  nameEnglish: string;
}

export interface ArabTermDictionary {
  id: number;
  nameArabic: string;
  nameEnglish: string;
  slug: string;
  archiveUrl: string | null;
  domains: ArabTermDomain[];
}

export interface ArabTermCatalog {
  dictionaries: Record<string, ArabTermDictionary>;
}

export interface ArabTermStoredEntry {
  id: number;
  english: string;
  englishNormalized: string;
  englishTokens: string[];
  arabic: string;
  description: string | null;
  dictionaryId: number;
  sourceUri: string | null;
  sourcePage: string | null;
}

export interface ArabTermReference {
  url: string;
  page: string | null;
}

export interface ArabTermSourceResult {
  dictionaryId: number;
  nameArabic: string;
  nameEnglish: string;
  slug: string;
  archiveUrl: string | null;
  domains: ArabTermDomain[];
  references: ArabTermReference[];
}

export interface ArabTermSearchResult {
  id: string;
  english: string;
  arabic: string;
  descriptions: string[];
  sources: ArabTermSourceResult[];
}

export interface ArabTermInstallMetadata {
  key: 'active';
  storeName: ArabTermTermsStore;
  revision: string;
  recordCount: number;
  installedAt: number;
}

export interface ArabTermInstallStatus {
  installed: boolean;
  recordCount: number;
  revision: string | null;
  installedAt: number | null;
}

const TOKEN_PATTERN = /[\p{L}\p{N}]+/gu;
const MAX_INDEX_MATCHES = 350;
const MAX_SEARCH_RESULTS = 50;
let arabTermDbPromise: Promise<IDBDatabase> | null = null;

export function readArabTermSettings(): ArabTermSettings {
  try {
    const raw = localStorage.getItem(ARABTERM_SETTINGS_KEY);
    if (!raw) return { enabled: false };
    const parsed: unknown = JSON.parse(raw);
    return {
      enabled: Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        && (parsed as Record<string, unknown>).enabled === true),
    };
  } catch {
    return { enabled: false };
  }
}

export function writeArabTermSettings(settings: ArabTermSettings): ArabTermSettings {
  const normalized = { enabled: settings.enabled === true };
  try {
    localStorage.setItem(ARABTERM_SETTINGS_KEY, JSON.stringify(normalized));
  } catch {
    // The current session still uses this choice if browser storage is unavailable.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ARABTERM_SETTINGS_EVENT, { detail: normalized }));
  }
  return normalized;
}

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function createArabTermEntry(
  row: Record<string, unknown>,
): ArabTermStoredEntry | null {
  const english = typeof row.english === 'string' ? row.english.trim() : '';
  const arabic = typeof row.arabic === 'string' ? row.arabic.trim() : '';
  const dictionaryId = Number(row.dictionary_id);
  const id = Number(row.id);
  const englishNormalized = normalizeDictionaryTerm(english);
  if (!englishNormalized || !arabic || !Number.isSafeInteger(id) || id < 0
    || !Number.isSafeInteger(dictionaryId) || dictionaryId < 1) {
    return null;
  }
  const englishTokens = [...new Set(
    englishNormalized.match(TOKEN_PATTERN)?.filter((token) => token.length > 0) ?? [],
  )];
  return {
    id,
    english,
    englishNormalized,
    englishTokens,
    arabic,
    description: typeof row.description === 'string' && row.description.trim()
      ? row.description.trim()
      : null,
    dictionaryId,
    sourceUri: safeHttpsUrl(row.uri),
    sourcePage: row.page === null || row.page === undefined || row.page === ''
      ? null
      : String(row.page).trim() || null,
  };
}

export function openArabTermDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('التخزين المحلي غير متاح لهذا المتصفح.'));
  }
  if (arabTermDbPromise) return arabTermDbPromise;
  let pending: Promise<IDBDatabase>;
  pending = new Promise((resolve, reject) => {
    const request = indexedDB.open(ARABTERM_DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const storeName of ARABTERM_TERMS_STORES) {
        if (db.objectStoreNames.contains(storeName)) continue;
        const store = db.createObjectStore(storeName, { keyPath: 'id' });
        store.createIndex('englishNormalized', 'englishNormalized');
        store.createIndex('englishTokens', 'englishTokens', { multiEntry: true });
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        if (arabTermDbPromise === pending) arabTermDbPromise = null;
      };
      resolve(request.result);
    };
    request.onerror = () => {
      if (arabTermDbPromise === pending) arabTermDbPromise = null;
      reject(request.error ?? new Error('تعذر فتح فهرس ArabTerm المحلي.'));
    };
    request.onblocked = () => {
      if (arabTermDbPromise === pending) arabTermDbPromise = null;
      reject(new Error('أغلق نافذة التطبيق الأخرى ثم أعد المحاولة.'));
    };
  });
  arabTermDbPromise = pending;
  return pending;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('تعذر قراءة فهرس ArabTerm.'));
  });
}

function transactionFinished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('تعذر حفظ فهرس ArabTerm.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('أُلغيت كتابة فهرس ArabTerm.'));
  });
}

export async function readArabTermStatus(): Promise<ArabTermInstallStatus> {
  const db = await openArabTermDatabase();
  const transaction = db.transaction('meta', 'readonly');
  const finished = transactionFinished(transaction);
  const metadata = await requestResult(
    transaction.objectStore('meta').get('active') as IDBRequest<ArabTermInstallMetadata | undefined>,
  );
  await finished;
  if (!metadata || !ARABTERM_TERMS_STORES.includes(metadata.storeName)) {
    return { installed: false, recordCount: 0, revision: null, installedAt: null };
  }
  return {
    installed: true,
    recordCount: metadata.recordCount,
    revision: metadata.revision,
    installedAt: metadata.installedAt,
  };
}

export async function clearArabTermStore(storeName: ArabTermTermsStore): Promise<void> {
  const db = await openArabTermDatabase();
  const transaction = db.transaction(storeName, 'readwrite');
  const finished = transactionFinished(transaction);
  transaction.objectStore(storeName).clear();
  await finished;
}

export async function writeArabTermBatch(
  storeName: ArabTermTermsStore,
  entries: ArabTermStoredEntry[],
): Promise<void> {
  if (entries.length === 0) return;
  const db = await openArabTermDatabase();
  const transaction = db.transaction(storeName, 'readwrite');
  const finished = transactionFinished(transaction);
  const store = transaction.objectStore(storeName);
  for (const entry of entries) store.put(entry);
  await finished;
}

export async function saveArabTermCatalog(
  storeName: ArabTermTermsStore,
  catalog: ArabTermCatalog,
): Promise<void> {
  const db = await openArabTermDatabase();
  const transaction = db.transaction('meta', 'readwrite');
  const finished = transactionFinished(transaction);
  transaction.objectStore('meta').put({ key: `catalog:${storeName}`, value: catalog });
  await finished;
}

export async function activateArabTermStore(metadata: ArabTermInstallMetadata): Promise<void> {
  const db = await openArabTermDatabase();
  const transaction = db.transaction('meta', 'readwrite');
  const finished = transactionFinished(transaction);
  transaction.objectStore('meta').put(metadata);
  await finished;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ARABTERM_STATUS_EVENT));
}

export async function readArabTermSearch(
  query: string,
  limit = MAX_SEARCH_RESULTS,
): Promise<ArabTermSearchResult[]> {
  const normalizedQuery = normalizeDictionaryTerm(query);
  if (!normalizedQuery) return [];

  const db = await openArabTermDatabase();
  const metaTransaction = db.transaction('meta', 'readonly');
  const metaFinished = transactionFinished(metaTransaction);
  const metaStore = metaTransaction.objectStore('meta');
  const activeRequest = requestResult(
    metaStore.get('active') as IDBRequest<ArabTermInstallMetadata | undefined>,
  );
  const catalogsRequest = requestResult(
    metaStore.getAll() as IDBRequest<Array<{ key: string; value?: ArabTermCatalog }>>,
  );
  const [active, catalogRows] = await Promise.all([activeRequest, catalogsRequest]);
  await metaFinished;
  if (!active || !ARABTERM_TERMS_STORES.includes(active.storeName)) return [];
  const catalogRecord = catalogRows.find((record) => record.key === `catalog:${active.storeName}`);

  const termsTransaction = db.transaction(active.storeName, 'readonly');
  const termsStore = termsTransaction.objectStore(active.storeName);
  const range = IDBKeyRange.bound(normalizedQuery, `${normalizedQuery}\uffff`);
  const indexedReads: Promise<ArabTermStoredEntry[]>[] = [
    requestResult(termsStore.index('englishNormalized')
      .getAll(range, MAX_INDEX_MATCHES) as IDBRequest<ArabTermStoredEntry[]>),
  ];
  if (!/\s/u.test(normalizedQuery)) {
    indexedReads.push(
      requestResult(termsStore.index('englishTokens')
        .getAll(range, MAX_INDEX_MATCHES) as IDBRequest<ArabTermStoredEntry[]>),
    );
  }
  const resultRows = await Promise.all(indexedReads);
  await transactionFinished(termsTransaction);

  const records = new Map<number, ArabTermStoredEntry>();
  for (const rows of resultRows) {
    for (const entry of rows) records.set(entry.id, entry);
  }
  const dictionaries = catalogRecord?.value?.dictionaries ?? {};
  const grouped = new Map<string, {
    id: string;
    english: string;
    arabic: string;
    rank: number;
    descriptions: Map<string, string>;
    sources: Map<number, ArabTermSourceResult>;
  }>();

  for (const entry of records.values()) {
    const pairKey = `${entry.englishNormalized}\u0000${normalizeDictionaryTerm(entry.arabic)}`;
    const rank = entry.englishNormalized === normalizedQuery
      ? 0
      : entry.englishNormalized.startsWith(normalizedQuery) ? 1 : 2;
    let result = grouped.get(pairKey);
    if (!result) {
      result = {
        id: `arabterm:${entry.id}`,
        english: entry.english,
        arabic: entry.arabic,
        rank,
        descriptions: new Map(),
        sources: new Map(),
      };
      grouped.set(pairKey, result);
    } else if (rank < result.rank) {
      result.rank = rank;
    }
    if (entry.description) {
      const descriptionKey = normalizeDictionaryTerm(entry.description);
      if (!result.descriptions.has(descriptionKey)) result.descriptions.set(descriptionKey, entry.description);
    }
    const dictionary = dictionaries[String(entry.dictionaryId)];
    if (dictionary && !result.sources.has(entry.dictionaryId)) {
      result.sources.set(entry.dictionaryId, {
        dictionaryId: entry.dictionaryId,
        nameArabic: dictionary.nameArabic,
        nameEnglish: dictionary.nameEnglish,
        slug: dictionary.slug,
        archiveUrl: dictionary.archiveUrl,
        domains: dictionary.domains,
        references: [],
      });
    }
    const source = result.sources.get(entry.dictionaryId);
    if (source && entry.sourceUri) {
      const referenceKey = `${entry.sourceUri}\u0000${entry.sourcePage ?? ''}`;
      if (!source.references.some((reference) => `${reference.url}\u0000${reference.page ?? ''}` === referenceKey)) {
        source.references.push({ url: entry.sourceUri, page: entry.sourcePage });
      }
    }
  }

  return [...grouped.values()]
    .sort((a, b) => a.rank - b.rank || a.english.localeCompare(b.english))
    .slice(0, Math.max(1, Math.min(limit, MAX_SEARCH_RESULTS)))
    .map(({ id, english, arabic, descriptions, sources }) => ({
      id,
      english,
      arabic,
      descriptions: [...descriptions.values()],
      sources: [...sources.values()].sort((a, b) =>
        a.nameEnglish.localeCompare(b.nameEnglish) || a.dictionaryId - b.dictionaryId),
    }));
}
