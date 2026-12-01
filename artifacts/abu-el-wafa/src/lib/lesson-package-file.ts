import { isTauri } from '@tauri-apps/api/core';

export type LessonSaveOutcome = 'saved' | 'downloaded' | 'cancelled';

/** Saves a lesson file: native save dialog in the desktop/Android app, a download in the browser. */
export async function saveLessonPackageFile(blob: Blob, fileName: string): Promise<LessonSaveOutcome> {
  if (isTauri()) {
    const [{ save }, { writeFile }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/plugin-fs'),
    ]);
    const android = /android/i.test(navigator.userAgent);
    const path = await save({
      title: 'حفظ ملف الدرس',
      defaultPath: fileName,
      filters: [{ name: 'ملف درس', extensions: android ? ['application/json'] : ['json'] }],
    });
    if (!path) return 'cancelled';
    await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    return 'saved';
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
  return 'downloaded';
}
