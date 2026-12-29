import { androidNativePdfBridge, type AndroidNativePdfBridge } from './android-native-pdf';

export type AndroidNativePdfReaderPreference = 'native' | 'legacy';
export const ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT = 'aew:android-native-pdf-reader-preference';

type ReaderPreferenceBridge = AndroidNativePdfBridge & {
  getNativeReaderPreference?: () => string;
  setNativeReaderPreference?: (preference: AndroidNativePdfReaderPreference) => boolean;
};

let preferenceSyncInstalled = false;

export function getAndroidNativePdfReaderPreference(): AndroidNativePdfReaderPreference {
  const bridge = androidNativePdfBridge() as ReaderPreferenceBridge | null;
  const preference = bridge?.getNativeReaderPreference?.();
  return preference === 'legacy' ? 'legacy' : 'native';
}

export function setAndroidNativePdfReaderPreference(preference: AndroidNativePdfReaderPreference): void {
  const bridge = androidNativePdfBridge() as ReaderPreferenceBridge | null;
  if (!bridge?.setNativeReaderPreference) throw new Error('إعداد اختيار العارض غير متاح في هذا الإصدار.');
  if (!bridge.setNativeReaderPreference(preference)) throw new Error('تعذر حفظ اختيار العارض على الجهاز.');
  window.dispatchEvent(new CustomEvent(ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT, { detail: { preference } }));
}

export function installAndroidNativePdfReaderPreferenceSync(): void {
  if (preferenceSyncInstalled || typeof window === 'undefined') return;
  preferenceSyncInstalled = true;
  const sync = () => {
    if (document.visibilityState !== 'visible') return;
    window.dispatchEvent(new CustomEvent(ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT, {
      detail: { preference: getAndroidNativePdfReaderPreference() },
    }));
  };
  window.addEventListener('focus', sync);
  document.addEventListener('visibilitychange', sync);
  window.setTimeout(sync, 0);
}
