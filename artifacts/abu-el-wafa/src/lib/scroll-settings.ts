import { useCallback, useSyncExternalStore } from 'react';
import { readJSON, writeJSON } from '@/lib/settings';

export type ScrollPreset = 'slow' | 'normal' | 'fast' | 'turbo';

export interface ScrollSettings {
  preset: ScrollPreset;
  sensitivity: number;
  smooth: boolean;
  acceleration: boolean;
}

export const SCROLL_SETTINGS_KEY = 'aew:scroll-settings';
export const DEFAULT_SCROLL_SETTINGS: ScrollSettings = {
  preset: 'fast',
  sensitivity: 115,
  smooth: true,
  acceleration: true,
};

const PRESET_GAIN: Record<ScrollPreset, number> = {
  slow: 0.72,
  normal: 1,
  fast: 1.35,
  turbo: 1.75,
};

export function normalizeScrollSettings(value: Partial<ScrollSettings> | null | undefined): ScrollSettings {
  const sensitivity = Number(value?.sensitivity);
  return {
    preset: value?.preset === 'slow' || value?.preset === 'normal' || value?.preset === 'turbo' ? value.preset : 'fast',
    sensitivity: Number.isFinite(sensitivity) ? Math.max(50, Math.min(200, sensitivity)) : DEFAULT_SCROLL_SETTINGS.sensitivity,
    smooth: typeof value?.smooth === 'boolean' ? value.smooth : DEFAULT_SCROLL_SETTINGS.smooth,
    acceleration: typeof value?.acceleration === 'boolean' ? value.acceleration : DEFAULT_SCROLL_SETTINGS.acceleration,
  };
}

let snapshot: ScrollSettings | null = null;
const subscribers = new Set<() => void>();

function getSnapshot(): ScrollSettings {
  if (!snapshot) snapshot = normalizeScrollSettings(readJSON<Partial<ScrollSettings>>(SCROLL_SETTINGS_KEY, DEFAULT_SCROLL_SETTINGS));
  return snapshot;
}

function notify() {
  for (const subscriber of subscribers) subscriber();
}

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SCROLL_SETTINGS_KEY) return;
    snapshot = normalizeScrollSettings(readJSON<Partial<ScrollSettings>>(SCROLL_SETTINGS_KEY, DEFAULT_SCROLL_SETTINGS));
    notify();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    subscribers.delete(subscriber);
    window.removeEventListener('storage', onStorage);
  };
}

export function useScrollSettings(): [ScrollSettings, (settings: ScrollSettings) => void] {
  const settings = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const setSettings = useCallback((next: ScrollSettings) => {
    const normalized = normalizeScrollSettings(next);
    const current = getSnapshot();
    if (current.preset === normalized.preset && current.sensitivity === normalized.sensitivity
      && current.smooth === normalized.smooth && current.acceleration === normalized.acceleration) return;
    snapshot = normalized;
    writeJSON(SCROLL_SETTINGS_KEY, normalized);
    notify();
  }, []);
  return [settings, setSettings];
}

export function scrollGain(settings: ScrollSettings): number {
  return PRESET_GAIN[settings.preset] * settings.sensitivity / 100;
}

/** Cap short gesture acceleration to keep fast flicks responsive but predictable. */
export function gestureBoost(delta: number, elapsedMs: number, enabled: boolean, burst = 0): number {
  if (!enabled) return 1;
  const velocity = Math.abs(delta) / Math.max(8, elapsedMs);
  return 1 + Math.min(0.3, velocity / 4.8) + Math.min(0.15, burst / 1600);
}

export function gestureBurst(previous: number, distance: number, elapsedMs: number): number {
  const recent = elapsedMs <= 170 ? previous * 0.78 : 0;
  return Math.min(720, recent + Math.abs(distance));
}
