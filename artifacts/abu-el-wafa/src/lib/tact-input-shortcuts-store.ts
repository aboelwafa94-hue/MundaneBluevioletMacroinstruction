import { useCallback, useSyncExternalStore } from 'react';
import {
  DEFAULT_TACT_INPUT_SHORTCUTS,
  normalizeTactInputShortcutSettings,
  readTactInputShortcutSettings,
  writeTactInputShortcutSettings,
  type TactInputShortcutSettings,
} from '@/lib/tact-input-shortcuts';

let settingsSnapshot: TactInputShortcutSettings | null = null;
const settingsSubscribers = new Set<() => void>();

function localStorageOrNull(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

function getSettingsSnapshot() {
  if (!settingsSnapshot) {
    settingsSnapshot = readTactInputShortcutSettings(localStorageOrNull());
  }
  return settingsSnapshot;
}

function notifySettings() {
  settingsSubscribers.forEach((subscriber) => subscriber());
}

function subscribeSettings(subscriber: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== 'aew:tact-input-shortcuts') return;
    settingsSnapshot = readTactInputShortcutSettings(localStorageOrNull());
    notifySettings();
  };
  settingsSubscribers.add(subscriber);
  window.addEventListener('storage', onStorage);
  return () => {
    settingsSubscribers.delete(subscriber);
    window.removeEventListener('storage', onStorage);
  };
}

export function useTactInputShortcutSettings(): [
  TactInputShortcutSettings,
  (settings: TactInputShortcutSettings) => void,
  () => void,
] {
  const settings = useSyncExternalStore(subscribeSettings, getSettingsSnapshot, getSettingsSnapshot);
  const setSettings = useCallback((next: TactInputShortcutSettings) => {
    const normalized = normalizeTactInputShortcutSettings(next);
    settingsSnapshot = normalized;
    writeTactInputShortcutSettings(localStorageOrNull(), normalized);
    notifySettings();
  }, []);
  const resetSettings = useCallback(() => setSettings(DEFAULT_TACT_INPUT_SHORTCUTS), [setSettings]);
  return [settings, setSettings, resetSettings];
}
