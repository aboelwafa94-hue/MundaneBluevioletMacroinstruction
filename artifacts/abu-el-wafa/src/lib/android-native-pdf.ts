import { isAndroidTauriRuntime } from '@/lib/pdf-runtime-diagnostics';
import { annKey, getAnnotations, listAnnotationPageNumbers, mergeAnnotationBatch } from '@/lib/db';
import type { AnnObj, Brush } from '@/lib/annotations';

const TRANSFER_CHUNK_BYTES = 256 * 1024;

export type NativePdfPenStyle = {
  color: string;
  width: number;
  opacity: number;
  brush: Brush;
  brushPresetId?: string | null;
};

export type AndroidNativePdfBridge = {
  beginTransfer(fileName: string, pageNumber: number, byteCount: number, docId: string, penStyleJson: string): string;
  appendTransferChunk(transferId: string, base64Chunk: string): boolean;
  beginAnnotationSnapshot(transferId: string): boolean;
  appendAnnotationSnapshotChunk(transferId: string, base64Chunk: string): boolean;
  finishAnnotationSnapshot(transferId: string): boolean;
  finishTransfer(transferId: string): string;
  cancelTransfer(transferId: string): void;
  getPendingAnnotationJournal(): string;
  acknowledgeAnnotationJournal(idsJson: string): boolean;
};

type WindowWithNativePdfBridge = Window & {
  AewNativePdfReader?: AndroidNativePdfBridge;
};

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const conversionChunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += conversionChunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + conversionChunk));
  }
  return btoa(binary);
}

function yieldToWebView(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

export function androidNativePdfBridge(): AndroidNativePdfBridge | null {
  if (typeof window === 'undefined' || !isAndroidTauriRuntime()) return null;
  const bridge = (window as WindowWithNativePdfBridge).AewNativePdfReader;
  return bridge
    && typeof bridge.beginTransfer === 'function'
    && typeof bridge.appendTransferChunk === 'function'
    && typeof bridge.beginAnnotationSnapshot === 'function'
    && typeof bridge.appendAnnotationSnapshotChunk === 'function'
    && typeof bridge.finishAnnotationSnapshot === 'function'
    && typeof bridge.finishTransfer === 'function'
    && typeof bridge.cancelTransfer === 'function'
    && typeof bridge.getPendingAnnotationJournal === 'function'
    && typeof bridge.acknowledgeAnnotationJournal === 'function'
    ? bridge
    : null;
}

/** Copy a local IndexedDB PDF to Android's private cache without one large IPC/base64 allocation. */
export async function openAndroidNativePdfPreview(input: {
  blob: Blob;
  fileName: string;
  pageNumber: number;
  docId: string;
  penStyle: NativePdfPenStyle;
}): Promise<void> {
  const bridge = androidNativePdfBridge();
  if (!bridge) throw new Error('العارض الأصلي التجريبي غير متاح في هذا الإصدار.');
  installAnnotationJournalSync();
  return streamAndroidNativePdf({
    ...input,
    annotationPages: readPdfAnnotationPages(input.docId),
  }, bridge);
}

type AnnotationPageSnapshot = { pageNumber: number; objects: AnnObj[] };
type StreamInput = {
  blob: Blob;
  fileName: string;
  pageNumber: number;
  docId?: string;
  penStyle?: NativePdfPenStyle;
  annotationPages?: AsyncIterable<AnnotationPageSnapshot>;
};

async function* readPdfAnnotationPages(docId: string): AsyncGenerator<AnnotationPageSnapshot> {
  const pageNumbers = await listAnnotationPageNumbers(docId, 'page');
  for (const pageNumber of pageNumbers) {
    const objects = await getAnnotations(annKey(docId, 'page', pageNumber));
    if (objects.length) yield { pageNumber, objects };
  }
}

export async function streamAndroidNativePdf(
  input: StreamInput,
  bridge: AndroidNativePdfBridge,
): Promise<void> {
  if (!Number.isInteger(input.pageNumber) || input.pageNumber < 1) {
    throw new Error('رقم الصفحة غير صالح.');
  }
  if (!input.blob.size) throw new Error('ملف PDF فارغ.');

  const penStyle = input.penStyle ?? {
    color: '#176d70',
    width: 2,
    opacity: 1,
    brush: 'pen' as const,
  };
  const transferId = bridge.beginTransfer(
    input.fileName,
    input.pageNumber,
    input.blob.size,
    input.docId ?? '',
    JSON.stringify(penStyle),
  );
  if (!transferId || transferId.startsWith('ERROR:')) {
    throw new Error(transferId?.slice('ERROR:'.length) || 'تعذر بدء نقل PDF إلى العارض الأصلي.');
  }

  try {
    for (let offset = 0; offset < input.blob.size; offset += TRANSFER_CHUNK_BYTES) {
      const buffer = await input.blob.slice(offset, offset + TRANSFER_CHUNK_BYTES).arrayBuffer();
      if (!bridge.appendTransferChunk(transferId, encodeBase64(new Uint8Array(buffer)))) {
        throw new Error('توقف نقل PDF إلى العارض الأصلي.');
      }
      if ((offset / TRANSFER_CHUNK_BYTES) % 4 === 3) await yieldToWebView();
    }

    if (input.annotationPages) {
      if (!bridge.beginAnnotationSnapshot(transferId)) {
        throw new Error('تعذر تجهيز نقل التعليقات إلى العارض الأصلي.');
      }
      for await (const page of input.annotationPages) {
        await appendUtf8TextInChunks(
          `${JSON.stringify({ page: page.pageNumber, objects: page.objects })}\n`,
          transferId,
          bridge.appendAnnotationSnapshotChunk.bind(bridge),
        );
      }
      if (!bridge.finishAnnotationSnapshot(transferId)) {
        throw new Error('لم يكتمل نقل التعليقات إلى العارض الأصلي.');
      }
    }

    const result = bridge.finishTransfer(transferId);
    if (result !== 'OK') {
      throw new Error(result.startsWith('ERROR:') ? result.slice('ERROR:'.length) : 'تعذر فتح PDF في العارض الأصلي.');
    }
  } catch (error) {
    bridge.cancelTransfer(transferId);
    throw error;
  }
}

async function appendUtf8TextInChunks(
  text: string,
  transferId: string,
  append: (transferId: string, base64Chunk: string) => boolean,
): Promise<void> {
  const bytes = new TextEncoder().encode(text);
  for (let offset = 0; offset < bytes.length; offset += TRANSFER_CHUNK_BYTES) {
    if (!append(transferId, encodeBase64(bytes.subarray(offset, offset + TRANSFER_CHUNK_BYTES)))) {
      throw new Error('توقف نقل التعليقات إلى العارض الأصلي.');
    }
    if ((offset / TRANSFER_CHUNK_BYTES) % 4 === 3) await yieldToWebView();
  }
}

type NativeAnnotationJournalEntry = {
  id: string;
  docId: string;
  page: number;
  object: AnnObj;
};

let annotationJournalSync: Promise<number> | null = null;
let annotationJournalListenersInstalled = false;

/** Merge journaled native strokes into the existing IndexedDB page records, then acknowledge them. */
export function syncAndroidNativePdfAnnotationJournal(): Promise<number> {
  if (annotationJournalSync) return annotationJournalSync;
  const bridge = androidNativePdfBridge();
  if (!bridge) return Promise.resolve(0);
  annotationJournalSync = (async () => {
    const serialized = bridge.getPendingAnnotationJournal();
    if (serialized.startsWith('ERROR:')) throw new Error(serialized.slice('ERROR:'.length));
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed) || parsed.length === 0) return 0;
    const entries = parsed.filter(isNativeAnnotationJournalEntry);
    if (entries.length !== parsed.length) throw new Error('سجل الكتابة الأصلي يحتوي بيانات غير صالحة.');

    const grouped = new Map<string, Map<number, AnnObj[]>>();
    for (const entry of entries) {
      const pages = grouped.get(entry.docId) ?? new Map<number, AnnObj[]>();
      const objects = pages.get(entry.page) ?? [];
      objects.push(entry.object);
      pages.set(entry.page, objects);
      grouped.set(entry.docId, pages);
    }

    const acknowledgedIds: string[] = [];
    for (const [docId, pages] of grouped) {
      const batch = [...pages.entries()].map(([page, objects]) =>
        [annKey(docId, 'page', page), objects] as [string, AnnObj[]]);
      const saved = await mergeAnnotationBatch(docId, batch);
      for (const [key, objects] of saved) {
        window.dispatchEvent(new CustomEvent('aew:workspace-annotations-updated', {
          detail: { docId, key, objects },
        }));
      }
      for (const entry of entries) if (entry.docId === docId) acknowledgedIds.push(entry.id);
    }
    if (!bridge.acknowledgeAnnotationJournal(JSON.stringify(acknowledgedIds))) {
      throw new Error('حُفظت الكتابة لكن تعذر تأكيد سجلها المحلي؛ ستُراجع المحاولة عند العودة.');
    }
    return acknowledgedIds.length;
  })().finally(() => {
    annotationJournalSync = null;
  });
  return annotationJournalSync;
}

function isNativeAnnotationJournalEntry(value: unknown): value is NativeAnnotationJournalEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<NativeAnnotationJournalEntry>;
  return typeof entry.id === 'string' && entry.id.length > 0
    && typeof entry.docId === 'string' && entry.docId.length > 0
    && Number.isInteger(entry.page) && (entry.page ?? 0) > 0
    && !!entry.object && typeof entry.object === 'object'
    && (entry.object as AnnObj).id === entry.id;
}

function installAnnotationJournalSync(): void {
  if (annotationJournalListenersInstalled || typeof window === 'undefined' || !isAndroidTauriRuntime()) return;
  annotationJournalListenersInstalled = true;
  const sync = () => {
    if (document.visibilityState !== 'visible') return;
    void syncAndroidNativePdfAnnotationJournal().catch((error: unknown) => {
      console.error('Could not merge native PDF annotations:', error);
    });
  };
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('focus', sync);
  window.setTimeout(sync, 0);
}
