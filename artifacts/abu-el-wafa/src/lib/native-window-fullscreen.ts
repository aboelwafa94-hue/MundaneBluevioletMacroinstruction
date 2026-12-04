import { isWindowsDesktopRuntime } from '@/lib/system-control-bar';

/**
 * The in-app fullscreen button uses the browser Fullscreen API, which only
 * makes the page fill the window. On the Windows desktop app the native frame
 * (title bar, taskbar) stayed visible, so mirror the state onto the real window.
 * No-op everywhere else (browser, Android).
 */
export function syncNativeWindowFullscreen(on: boolean): void {
  if (typeof window === 'undefined' || !isWindowsDesktopRuntime()) return;
  void import('@tauri-apps/api/window')
    .then(({ getCurrentWindow }) => getCurrentWindow().setFullscreen(on))
    .catch(() => undefined);
}
