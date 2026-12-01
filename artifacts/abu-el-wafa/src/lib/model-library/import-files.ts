// Turns what the user picked (one GLB, or a .gltf with its companion files or folder) into one model file ready for validation.

import { MODEL_MAX_IMPORT_BYTES, ModelRejectedError, bundleGltfFiles, detectModelFormat } from './gltf-validate';

export type PickedFile = {
  name: string;
  /** webkitRelativePath when a folder was picked, otherwise empty. */
  relativePath: string;
  size: number;
  read: () => Promise<Uint8Array>;
};

export const MODEL_MAX_COMPANION_BYTES = 150 * 1024 * 1024;

export function pickedFilesFrom(list: FileList | File[]): PickedFile[] {
  return Array.from(list).map((file) => ({
    name: file.name,
    relativePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '',
    size: file.size,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  }));
}

const dirOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

export async function prepareModelFromPickedFiles(files: PickedFile[]): Promise<{ fileName: string; bytes: Uint8Array }> {
  const models = files.filter((file) => detectModelFormat(file.name));
  if (models.length === 0) throw new ModelRejectedError('bad-file-name', 'اختار ملف GLB أو glTF');
  if (models.length > 1) throw new ModelRejectedError('bad-file-name', 'اختار مجسم واحد في كل مرة');
  const main = models[0];
  if (main.size > MODEL_MAX_IMPORT_BYTES) throw new ModelRejectedError('too-large', 'حجم الملف أكبر من الحد المسموح');
  if (detectModelFormat(main.name) === 'glb') return { fileName: main.name, bytes: await main.read() };

  const root = dirOf((main.relativePath || main.name).replace(/\\/g, '/'));
  const companions = files.filter((file) => file !== main);
  const total = companions.reduce((sum, file) => sum + file.size, 0);
  if (total > MODEL_MAX_COMPANION_BYTES) throw new ModelRejectedError('too-large', 'ملفات glTF المرفقة أكبر من الحد المسموح');
  const map = new Map<string, Uint8Array>();
  for (const file of companions) {
    const full = (file.relativePath || file.name).replace(/\\/g, '/');
    const key = root && full.startsWith(`${root}/`) ? full.slice(root.length + 1) : root ? full : full;
    map.set(key, await file.read());
  }
  const bundled = bundleGltfFiles(await main.read(), map);
  if (bundled.byteLength > MODEL_MAX_IMPORT_BYTES) throw new ModelRejectedError('too-large', 'النموذج بعد دمج الملفات أكبر من الحد المسموح');
  return { fileName: main.name, bytes: bundled };
}

export function rejectionMessage(error: unknown): string {
  if (error instanceof ModelRejectedError) return error.message;
  return 'تعذر استيراد الملف';
}
