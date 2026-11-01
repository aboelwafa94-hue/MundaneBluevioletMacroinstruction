import { openPdf, type PDFDocumentProxy } from '@/lib/pdf';
import { registerPdfCacheInvalidator } from '@/lib/pdf-cache-events';

const MAX_IDLE_DOCUMENTS = 2;
const MAX_IDLE_SOURCE_BYTES = 96 * 1024 * 1024;

type Entry = {
  id: string;
  sourceBytes: number;
  refs: number;
  lastUsed: number;
  cancelled: boolean;
  invalidated: boolean;
  task: ReturnType<typeof openPdf> | null;
  pdf: PDFDocumentProxy | null;
  ready: Promise<PDFDocumentProxy>;
};

export type PdfDocumentLease = { pdf: PDFDocumentProxy; release: () => void };
const cache = new Map<string, Entry>();

function abortError() {
  return new DOMException('PDF loading was cancelled', 'AbortError');
}

function destroy(entry: Entry) {
  if (entry.cancelled) return;
  entry.cancelled = true;
  if (entry.task) void entry.task.destroy().catch(() => undefined);
}

function remove(entry: Entry) {
  if (cache.get(entry.id) === entry) cache.delete(entry.id);
}

function trimIdleCache() {
  const idle = [...cache.values()].filter((entry) => entry.refs === 0).sort((a, b) => a.lastUsed - b.lastUsed);
  let count = idle.length;
  let bytes = idle.reduce((sum, entry) => sum + entry.sourceBytes, 0);
  for (const entry of idle) {
    if (count <= MAX_IDLE_DOCUMENTS && bytes <= MAX_IDLE_SOURCE_BYTES) break;
    remove(entry);
    destroy(entry);
    count--;
    bytes -= entry.sourceBytes;
  }
}

export async function acquirePdfDocument(
  id: string,
  blob: Blob,
  signal: AbortSignal,
): Promise<PdfDocumentLease> {
  if (signal.aborted) throw abortError();

  let entry = cache.get(id);
  if (entry && (entry.invalidated || entry.sourceBytes !== blob.size)) {
    entry.invalidated = true;
    remove(entry);
    if (entry.refs === 0) destroy(entry);
    entry = undefined;
  }

  if (!entry) {
    const created: Entry = {
      id, sourceBytes: blob.size, refs: 0, lastUsed: performance.now(),
      cancelled: false, invalidated: false, task: null, pdf: null,
      ready: Promise.resolve(null as unknown as PDFDocumentProxy),
    };
    created.ready = (async () => {
      const data = await blob.arrayBuffer();
      if (created.cancelled) throw abortError();
      const task = openPdf(data);
      created.task = task;
      const pdf = await task.promise;
      if (created.cancelled) {
        await task.destroy().catch(() => undefined);
        throw abortError();
      }
      created.pdf = pdf;
      created.lastUsed = performance.now();
      return pdf;
    })().catch((error: unknown) => {
      remove(created);
      destroy(created);
      throw error;
    });
    entry = created;
    cache.set(id, created);
  }

  entry.refs++;
  entry.lastUsed = performance.now();
  let released = false;
  const releaseEntry = () => {
    if (released) return;
    released = true;
    signal.removeEventListener('abort', onAbort);
    entry!.refs = Math.max(0, entry!.refs - 1);
    entry!.lastUsed = performance.now();
    if (entry!.refs === 0) {
      if (entry!.invalidated || !entry!.pdf) {
        remove(entry!);
        destroy(entry!);
      } else trimIdleCache();
    }
  };
  const onAbort = () => releaseEntry();
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    const pdf = await entry.ready;
    if (signal.aborted) throw abortError();
    signal.removeEventListener('abort', onAbort);
    return { pdf, release: releaseEntry };
  } catch (error) {
    releaseEntry();
    throw error;
  }
}

export function invalidateCachedPdf(id?: string) {
  const entries = id ? [cache.get(id)].filter((entry): entry is Entry => !!entry) : [...cache.values()];
  for (const entry of entries) {
    entry.invalidated = true;
    remove(entry);
    if (entry.refs === 0) destroy(entry);
  }
}

registerPdfCacheInvalidator(invalidateCachedPdf);
