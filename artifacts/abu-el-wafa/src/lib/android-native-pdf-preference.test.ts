import assert from 'node:assert/strict';
import test from 'node:test';
import type { AndroidNativePdfBridge } from './android-native-pdf';

test('Android native reader preference persists and emits a workspace update', async () => {
  let savedPreference = 'native';
  const bridge = {
    beginTransfer: () => '',
    appendTransferChunk: () => false,
    beginAnnotationSnapshot: () => false,
    appendAnnotationSnapshotChunk: () => false,
    finishAnnotationSnapshot: () => false,
    finishTransfer: () => '',
    cancelTransfer: () => {},
    getPendingAnnotationJournal: () => '[]',
    acknowledgeAnnotationJournal: () => true,
    getNativeReaderPreference: () => savedPreference,
    setNativeReaderPreference: (preference: 'native' | 'legacy') => {
      savedPreference = preference;
      return true;
    },
  } satisfies AndroidNativePdfBridge & {
    getNativeReaderPreference(): string;
    setNativeReaderPreference(preference: 'native' | 'legacy'): boolean;
  };
  const target = new EventTarget() as EventTarget & {
    AewNativePdfReader?: AndroidNativePdfBridge;
  };
  target.AewNativePdfReader = bridge;
  Object.defineProperty(target, '__TAURI_INTERNALS__', { value: {}, configurable: true });

  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'Android' },
    configurable: true,
    writable: true,
  });
  const testDocument = new EventTarget() as EventTarget & { visibilityState: string };
  testDocument.visibilityState = 'visible';
  Object.defineProperty(globalThis, 'document', { value: testDocument, configurable: true, writable: true });

  try {
    const {
      ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT,
      getAndroidNativePdfReaderPreference,
      setAndroidNativePdfReaderPreference,
    } = await import('./android-native-pdf-preference');
    assert.equal(getAndroidNativePdfReaderPreference(), 'native');
    let notified = '';
    target.addEventListener(ANDROID_NATIVE_PDF_READER_PREFERENCE_EVENT, (event) => {
      notified = (event as CustomEvent<{ preference: string }>).detail.preference;
    });
    setAndroidNativePdfReaderPreference('legacy');
    assert.equal(savedPreference, 'legacy');
    assert.equal(getAndroidNativePdfReaderPreference(), 'legacy');
    assert.equal(notified, 'legacy');
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
