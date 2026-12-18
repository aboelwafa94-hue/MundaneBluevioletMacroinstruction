import { readJSON, writeJSON } from '@/lib/settings';
import { isAndroidTauriRuntime } from '@/lib/pdf-runtime-diagnostics';

export const ANDROID_KEEP_SCREEN_ON_KEY = 'aew:android-keep-screen-on';
export const ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT = 'aew:android-keep-screen-on-changed';

interface AndroidKeepScreenOnBridge {
  setEnabled(enabled: boolean): void;
}

type WindowWithKeepScreenOnBridge = Window & {
  AewKeepScreenOn?: AndroidKeepScreenOnBridge;
};

export function readAndroidKeepScreenOnPreference(): boolean {
  return readJSON<unknown>(ANDROID_KEEP_SCREEN_ON_KEY, false) === true;
}

export function saveAndroidKeepScreenOnPreference(enabled: boolean): void {
  writeJSON(ANDROID_KEEP_SCREEN_ON_KEY, enabled);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT));
  }
}

export function syncAndroidKeepScreenOnPreference(enabled = readAndroidKeepScreenOnPreference()): boolean {
  if (typeof window === 'undefined' || !isAndroidTauriRuntime()) return false;
  const bridge = (window as WindowWithKeepScreenOnBridge).AewKeepScreenOn;
  if (!bridge || typeof bridge.setEnabled !== 'function') return false;
  try {
    bridge.setEnabled(enabled);
    return true;
  } catch {
    return false;
  }
}
