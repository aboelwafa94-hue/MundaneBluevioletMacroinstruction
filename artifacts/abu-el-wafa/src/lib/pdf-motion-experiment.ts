import { isAndroidTauriRuntime } from './pdf-runtime-diagnostics';

export const ANDROID_FAST_SCROLL_PREVIEW_ONLY_KEY = 'aew:android-fast-scroll-preview-only';

export function readAndroidFastScrollPreviewOnlyExperiment() {
  try {
    return typeof window !== 'undefined'
      && window.localStorage.getItem(ANDROID_FAST_SCROLL_PREVIEW_ONLY_KEY) === '1';
  } catch {
    return false;
  }
}

export function isAndroidFastScrollPreviewOnlyExperimentEnabled() {
  return isAndroidTauriRuntime() && readAndroidFastScrollPreviewOnlyExperiment();
}

export function setAndroidFastScrollPreviewOnlyExperimentEnabled(enabled: boolean) {
  try {
    if (typeof window === 'undefined') return false;
    if (enabled) window.localStorage.setItem(ANDROID_FAST_SCROLL_PREVIEW_ONLY_KEY, '1');
    else window.localStorage.removeItem(ANDROID_FAST_SCROLL_PREVIEW_ONLY_KEY);
    return true;
  } catch {
    return false;
  }
}
