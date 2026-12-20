import { WebviewWindow } from '@tauri-apps/api/webviewWindow';

export const EXTERNAL_PDF_WINDOW_LABEL = 'external-pdf';

export function isExternalPdfTaskWindow(): boolean {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return false;
  try {
    return WebviewWindow.getCurrent().label === EXTERNAL_PDF_WINDOW_LABEL;
  } catch {
    return false;
  }
}
