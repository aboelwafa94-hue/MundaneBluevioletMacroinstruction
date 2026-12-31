import { isWindowsDesktopRuntime } from '@/lib/system-control-bar';
import { isAndroidTauriRuntime } from '@/lib/pdf-runtime-diagnostics';

/**
 * Mirror fullscreen to the host window on Windows and to Android's immersive
 * system-bar controller. The browser layout remains the source of truth.
 */
export function syncNativeWindowFullscreen(on: boolean): void {
  if (typeof window === 'undefined') return;
  if (isWindowsDesktopRuntime()) {
    void import('@tauri-apps/api/window')
      .then(({ getCurrentWindow }) => getCurrentWindow().setFullscreen(on))
      .catch(() => undefined);
    return;
  }
  if (!isAndroidTauriRuntime()) return;
  const bridge = (window as Window & {
    AewNativePdfReader?: { setWorkspaceFullscreen?: (fullscreen: boolean) => void };
  }).AewNativePdfReader;
  bridge?.setWorkspaceFullscreen?.(on);
}
