import { detectRuntimeInputEnvironment } from '@/lib/input-adapters';

/**
 * The Android app's WebView (wry's RustWebChromeClient) answers every element
 * fullscreen request by calling onCustomViewHidden() straight away, so
 * document.requestFullscreen() never enters fullscreen there and
 * document.fullscreenElement stays null. The reader's fullscreen layout is
 * driven by that flag, so the button did nothing on the tablet.
 *
 * On the Android app the reader therefore uses a "soft" fullscreen: the same
 * layout flag, held in this tiny store instead of the Fullscreen API. The app
 * activity already hides the status bar, so the page fills the screen once the
 * header and bars are hidden by the layout.
 */
let soft = false;
const listeners = new Set<() => void>();

export function isAndroidAppRuntime(isTauriRuntime: boolean): boolean {
  return detectRuntimeInputEnvironment(undefined, isTauriRuntime).platform === 'android' && isTauriRuntime;
}

export function getSoftFullscreen(): boolean {
  return soft;
}

export function setSoftFullscreen(on: boolean): void {
  if (soft === on) return;
  soft = on;
  listeners.forEach((listener) => listener());
}

export function subscribeSoftFullscreen(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
