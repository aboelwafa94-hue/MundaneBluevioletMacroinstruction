import { isAndroidTauriRuntime } from '@/lib/pdf-runtime-diagnostics';

const TRANSFER_CHUNK_BYTES = 256 * 1024;

export type AndroidNativePdfBridge = {
  beginTransfer(fileName: string, pageNumber: number, byteCount: number): string;
  appendTransferChunk(transferId: string, base64Chunk: string): boolean;
  finishTransfer(transferId: string): string;
  cancelTransfer(transferId: string): void;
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
    && typeof bridge.finishTransfer === 'function'
    && typeof bridge.cancelTransfer === 'function'
    ? bridge
    : null;
}

/** Copy a local IndexedDB PDF to Android's private cache without one large IPC/base64 allocation. */
export async function openAndroidNativePdfPreview(input: {
  blob: Blob;
  fileName: string;
  pageNumber: number;
}): Promise<void> {
  const bridge = androidNativePdfBridge();
  if (!bridge) throw new Error('العارض الأصلي التجريبي غير متاح في هذا الإصدار.');
  return streamAndroidNativePdf(input, bridge);
}

export async function streamAndroidNativePdf(
  input: { blob: Blob; fileName: string; pageNumber: number },
  bridge: AndroidNativePdfBridge,
): Promise<void> {
  if (!Number.isInteger(input.pageNumber) || input.pageNumber < 1) {
    throw new Error('رقم الصفحة غير صالح.');
  }
  if (!input.blob.size) throw new Error('ملف PDF فارغ.');

  const transferId = bridge.beginTransfer(input.fileName, input.pageNumber, input.blob.size);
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

    const result = bridge.finishTransfer(transferId);
    if (result !== 'OK') {
      throw new Error(result.startsWith('ERROR:') ? result.slice('ERROR:'.length) : 'تعذر فتح PDF في العارض الأصلي.');
    }
  } catch (error) {
    bridge.cancelTransfer(transferId);
    throw error;
  }
}
