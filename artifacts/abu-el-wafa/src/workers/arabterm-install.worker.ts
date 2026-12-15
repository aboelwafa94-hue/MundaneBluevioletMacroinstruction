import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import {
  activateArabTermStore,
  ARABTERM_DATASET_REVISION,
  ARABTERM_FILES,
  ARABTERM_TERMS_STORES,
  clearArabTermStore,
  createArabTermEntry,
  openArabTermDatabase,
  saveArabTermCatalog,
  writeArabTermBatch,
  type ArabTermCatalog,
  type ArabTermDictionary,
  type ArabTermDomain,
  type ArabTermStoredEntry,
  type ArabTermTermsStore,
} from '@/lib/arabterm';

type InstallRequest = { type: 'install'; requestId: number };
type CancelRequest = { type: 'cancel'; requestId: number };
type WorkerRequest = InstallRequest | CancelRequest;

type WorkerResponse =
  | { type: 'progress'; requestId: number; phase: 'connecting' | 'indexing'; progress: number; processedRows: number; totalRows: number; storedRows: number }
  | { type: 'complete'; requestId: number; storedRows: number; skippedRows: number }
  | { type: 'cancelled'; requestId: number }
  | { type: 'error'; requestId: number; message: string };

const BATCH_SIZE = 4_000;
let currentRequestId: number | null = null;
let cancelRequested = false;
let activeController: AbortController | null = null;

function post(response: WorkerResponse) {
  self.postMessage(response);
}

function isCancelled(signal: AbortSignal) {
  return cancelRequested || signal.aborted;
}

function throwIfCancelled(signal: AbortSignal) {
  if (isCancelled(signal)) throw new DOMException('ArabTerm installation cancelled', 'AbortError');
}

function scalarText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function buildCatalog(
  dictionaryRows: Array<Record<string, unknown>>,
  domainRows: Array<Record<string, unknown>>,
): ArabTermCatalog {
  const domainsBySlug = new Map<string, ArabTermDomain>();
  for (const row of domainRows) {
    const slug = scalarText(row.name_tech);
    if (!slug) continue;
    domainsBySlug.set(slug, {
      slug,
      nameArabic: scalarText(row.name_arabic) || slug,
      nameEnglish: scalarText(row.name_english) || slug,
    });
  }

  const dictionaries: Record<string, ArabTermDictionary> = {};
  for (const row of dictionaryRows) {
    const id = Number(row.id);
    const slug = scalarText(row.name_tech);
    if (!Number.isSafeInteger(id) || id < 1 || !slug) continue;
    const domainSlugs = Array.isArray(row.domains)
      ? row.domains.filter((value): value is string => typeof value === 'string')
      : [];
    dictionaries[String(id)] = {
      id,
      nameArabic: scalarText(row.name_arabic) || slug,
      nameEnglish: scalarText(row.name_english) || slug,
      slug,
      archiveUrl: typeof row.archive_org_url === 'string' && row.archive_org_url.startsWith('https://')
        ? row.archive_org_url
        : null,
      domains: domainSlugs.map((domainSlug) => domainsBySlug.get(domainSlug) ?? {
        slug: domainSlug,
        nameArabic: domainSlug,
        nameEnglish: domainSlug,
      }),
    };
  }
  return { dictionaries };
}

async function openRemoteParquet(
  file: { url: string; bytes: number },
  signal: AbortSignal,
) {
  return asyncBufferFromUrl({
    url: file.url,
    byteLength: file.bytes,
    fetch: (input, init) => fetch(input, { ...init, signal }),
  });
}

async function readSmallCatalogs(signal: AbortSignal): Promise<ArabTermCatalog> {
  const [dictionariesFile, domainsFile] = await Promise.all([
    openRemoteParquet(ARABTERM_FILES.dictionaries, signal),
    openRemoteParquet(ARABTERM_FILES.domains, signal),
  ]);
  throwIfCancelled(signal);
  const [dictionaryRows, domainRows] = await Promise.all([
    parquetReadObjects({ file: dictionariesFile, compressors }),
    parquetReadObjects({ file: domainsFile, compressors }),
  ]);
  if (dictionaryRows.length !== ARABTERM_FILES.dictionaries.rows || domainRows.length !== ARABTERM_FILES.domains.rows) {
    throw new Error('تغيّر عدد سجلات بيانات القواميس أو المجالات في إصدار ArabTerm.');
  }
  return buildCatalog(
    dictionaryRows as Array<Record<string, unknown>>,
    domainRows as Array<Record<string, unknown>>,
  );
}

async function chooseStagingStore(): Promise<{
  activeStore: ArabTermTermsStore | null;
  stagingStore: ArabTermTermsStore;
}> {
  const db = await openArabTermDatabase();
  const transaction = db.transaction('meta', 'readonly');
  const finished = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('تعذر قراءة حالة فهرس ArabTerm.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('أُلغيت قراءة فهرس ArabTerm.'));
  });
  const request = transaction.objectStore('meta').get('active') as IDBRequest<{ storeName?: string } | undefined>;
  const active = await new Promise<{ storeName?: string } | undefined>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('تعذر قراءة حالة فهرس ArabTerm.'));
  });
  await finished;
  const activeStore = active?.storeName && ARABTERM_TERMS_STORES.includes(active.storeName as ArabTermTermsStore)
    ? active.storeName as ArabTermTermsStore
    : null;
  return {
    activeStore,
    stagingStore: activeStore === ARABTERM_TERMS_STORES[0]
      ? ARABTERM_TERMS_STORES[1]
      : ARABTERM_TERMS_STORES[0],
  };
}

async function runInstall(requestId: number) {
  cancelRequested = false;
  const controller = new AbortController();
  activeController = controller;
  const { signal } = controller;
  let stagingStore: ArabTermTermsStore | null = null;
  let activeStore: ArabTermTermsStore | null = null;
  let committed = false;

  try {
    post({
      type: 'progress',
      requestId,
      phase: 'connecting',
      progress: 2,
      processedRows: 0,
      totalRows: ARABTERM_FILES.terms.rows,
      storedRows: 0,
    });
    const catalog = await readSmallCatalogs(signal);
    const termsFile = await openRemoteParquet(ARABTERM_FILES.terms, signal);
    throwIfCancelled(signal);

    const metadata = await parquetMetadataAsync(termsFile);
    const totalRows = Number(metadata.num_rows);
    if (totalRows !== ARABTERM_FILES.terms.rows || !metadata.row_groups?.length) {
      throw new Error('لم تطابق بنية ملف مصطلحات ArabTerm الإصدار الذي تم فحصه.');
    }

    const storeChoice = await chooseStagingStore();
    stagingStore = storeChoice.stagingStore;
    activeStore = storeChoice.activeStore;
    await clearArabTermStore(stagingStore);
    await saveArabTermCatalog(stagingStore, catalog);

    let processedRows = 0;
    let storedRows = 0;
    let skippedRows = 0;
    let batch: ArabTermStoredEntry[] = [];

    const flushBatch = async () => {
      if (batch.length === 0) return;
      const entries = batch;
      batch = [];
      await writeArabTermBatch(stagingStore!, entries);
      storedRows += entries.length;
      post({
        type: 'progress',
        requestId,
        phase: 'indexing',
        progress: Math.min(98, 5 + Math.floor((processedRows / totalRows) * 93)),
        processedRows,
        totalRows,
        storedRows,
      });
    };

    for (const group of metadata.row_groups) {
      throwIfCancelled(signal);
      const groupRows = Number(group.num_rows);
      const rowStart = processedRows;
      const rowEnd = rowStart + groupRows;
      const rows = await parquetReadObjects({
        file: termsFile,
        metadata,
        rowStart,
        rowEnd,
        columns: ['id', 'arabic', 'english', 'description', 'dictionary_id', 'uri', 'page'],
        compressors,
      });
      throwIfCancelled(signal);

      if (rows.length !== groupRows) {
        throw new Error('تعذر قراءة مجموعة مصطلحات كاملة من ArabTerm.');
      }
      let groupProcessed = 0;
      for (const row of rows) {
        groupProcessed += 1;
        processedRows = rowStart + groupProcessed;
        if (groupProcessed % BATCH_SIZE === 0) throwIfCancelled(signal);
        const entry = createArabTermEntry(row as Record<string, unknown>);
        if (!entry) {
          skippedRows += 1;
          continue;
        }
        batch.push(entry);
        if (batch.length >= BATCH_SIZE) await flushBatch();
      }
      processedRows = rowEnd;
      await flushBatch();
      rows.length = 0;
      await new Promise((resolve) => setTimeout(resolve, 0));
      post({
        type: 'progress',
        requestId,
        phase: 'indexing',
        progress: Math.min(98, 5 + Math.floor((processedRows / totalRows) * 93)),
        processedRows,
        totalRows,
        storedRows,
      });
    }

    throwIfCancelled(signal);
    if (processedRows !== totalRows || storedRows !== 658_262) {
      throw new Error('اكتمل فحص الصفوف بنتيجة غير متوقعة؛ لم يتم تفعيل الفهرس.');
    }
    await activateArabTermStore({
      key: 'active',
      storeName: stagingStore,
      revision: ARABTERM_DATASET_REVISION,
      recordCount: storedRows,
      installedAt: Date.now(),
    });
    committed = true;
    if (activeStore) {
      try {
        await clearArabTermStore(activeStore);
      } catch {
        // The new index is active; retaining the previous copy is safer than undoing it.
      }
    }

    post({ type: 'complete', requestId, storedRows, skippedRows });
  } catch (error) {
    if (stagingStore && !committed) {
      try {
        await clearArabTermStore(stagingStore);
      } catch {
        // The active index pointer is unchanged, so a failed staging cleanup is recoverable.
      }
    }
    if (isCancelled(signal) || (error instanceof DOMException && error.name === 'AbortError')) {
      post({ type: 'cancelled', requestId });
    } else {
      post({
        type: 'error',
        requestId,
        message: error instanceof Error ? error.message : 'تعذر تثبيت بيانات ArabTerm.',
      });
    }
  } finally {
    if (activeController === controller) activeController = null;
    currentRequestId = null;
    self.close();
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (!request || typeof request.requestId !== 'number') return;
  if (request.type === 'cancel') {
    if (currentRequestId === request.requestId) {
      cancelRequested = true;
      activeController?.abort();
    }
    return;
  }
  if (request.type !== 'install' || currentRequestId !== null) return;
  currentRequestId = request.requestId;
  void runInstall(request.requestId);
});
