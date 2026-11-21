import { isTauri } from '@tauri-apps/api/core';

export const SCIENTIFIC_LIBRARY_BACKUP_MIME = 'application/vnd.abu-el-wafa.scientific-library';

export type ScientificLibraryBackupSaveOutcome = 'saved' | 'shared' | 'downloaded' | 'cancelled';

export type ScientificLibraryBackupSavePicker = (options: {
  suggestedName: string;
  types: Array<{ description: string; accept: Record<string, string[]> }>;
}) => Promise<{
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
    abort?: () => Promise<void>;
  }>;
}>;

export type ScientificLibraryBackupSaveEnvironment = {
  platform: 'tauri' | 'web';
  android?: boolean;
  saveNative?: (options: {
    title: string;
    defaultPath: string;
    filters: Array<{ name: string; extensions: string[] }>;
  }) => Promise<string | null>;
  writeNative?: (path: string, bytes: Uint8Array) => Promise<void>;
  showSaveFilePicker?: ScientificLibraryBackupSavePicker;
  canShareFile?: (file: File) => boolean;
  shareFile?: (file: File) => Promise<void>;
  download?: (blob: Blob, filename: string) => void;
};

export function scientificLibraryBackupFilename(date = new Date()): string {
  return `abu-el-wafa-scientific-library-${date.toISOString().slice(0, 10)}.aewlibrary`;
}

function browserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

async function defaultEnvironment(): Promise<ScientificLibraryBackupSaveEnvironment> {
  if (isTauri()) {
    const [{ save }, { writeFile }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/plugin-fs'),
    ]);
    return {
      platform: 'tauri',
      android: /android/i.test(navigator.userAgent),
      saveNative: async (options) => await save(options),
      writeNative: async (path, bytes) => await writeFile(path, bytes),
    };
  }

  const browserWindow = window as Window & { showSaveFilePicker?: ScientificLibraryBackupSavePicker };
  const browserNavigator = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };
  return {
    platform: 'web',
    android: /android/i.test(navigator.userAgent),
    showSaveFilePicker: browserWindow.showSaveFilePicker?.bind(window),
    canShareFile: (file) => !!browserNavigator.canShare?.({ files: [file] }),
    shareFile: async (file) => await browserNavigator.share?.({ files: [file], title: file.name }),
  };
}

function isUserCancellation(reason: unknown): boolean {
  return !!reason && typeof reason === 'object' && 'name' in reason && (reason as { name?: unknown }).name === 'AbortError';
}

export async function saveScientificLibraryBackupFile(
  blob: Blob,
  environment?: ScientificLibraryBackupSaveEnvironment,
): Promise<ScientificLibraryBackupSaveOutcome> {
  const runtime = environment ?? await defaultEnvironment();
  const filename = scientificLibraryBackupFilename();

  if (runtime.platform === 'tauri') {
    if (!runtime.saveNative || !runtime.writeNative) throw new Error('ميزة حفظ النسخة غير متاحة في هذا التطبيق.');
    const path = await runtime.saveNative({
      title: 'حفظ نسخة المكتبة العلمية',
      defaultPath: filename,
      filters: [{
        name: 'نسخة المكتبة العلمية',
        extensions: runtime.android ? [SCIENTIFIC_LIBRARY_BACKUP_MIME] : ['aewlibrary'],
      }],
    });
    if (!path) return 'cancelled';
    await runtime.writeNative(path, new Uint8Array(await blob.arrayBuffer()));
    return 'saved';
  }

  if (runtime.android && runtime.canShareFile && runtime.shareFile) {
    const file = new File([blob], filename, { type: SCIENTIFIC_LIBRARY_BACKUP_MIME });
    if (runtime.canShareFile(file)) {
      try {
        await runtime.shareFile(file);
        return 'shared';
      } catch (reason) {
        if (isUserCancellation(reason)) return 'cancelled';
        throw reason;
      }
    }
  }

  if (runtime.showSaveFilePicker) {
    try {
      const handle = await runtime.showSaveFilePicker({
        suggestedName: filename,
        types: [{
          description: 'Scientific library backup',
          accept: { [SCIENTIFIC_LIBRARY_BACKUP_MIME]: ['.aewlibrary'] },
        }],
      });
      const writable = await handle.createWritable();
      try {
        await writable.write(blob);
        await writable.close();
      } catch (reason) {
        if (writable.abort) await writable.abort().catch(() => undefined);
        throw reason;
      }
      return 'saved';
    } catch (reason) {
      if (isUserCancellation(reason)) return 'cancelled';
      throw reason;
    }
  }

  (runtime.download ?? browserDownload)(blob, filename);
  return 'downloaded';
}
