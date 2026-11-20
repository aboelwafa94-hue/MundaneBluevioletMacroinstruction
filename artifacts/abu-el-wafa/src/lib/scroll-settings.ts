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
export const WHITEBOARD_SCROLL_SETTINGS_KEY = 'aew:whiteboard-scroll-settings';
export const DEFAULT_SCROLL_SETTINGS: ScrollSettings = {
  preset: 'fast',
  sensitivity: 115,
  smooth: true,
  acceleration: true,
};
export const DEFAULT_WHITEBOARD_SCROLL_SETTINGS: ScrollSettings = {
  ...DEFAULT_SCROLL_SETTINGS,
  preset: 'normal',
  sensitivity: 100,
};

const PRESET_GAIN: Record<ScrollPreset, number> = {
  slow: 0.72,
  normal: 1,
  fast: 1.35,
  turbo: 1.75,
};

export function normalizeScrollSettings(
  value: Partial<ScrollSettings> | null | undefined,
  fallback: ScrollSettings = DEFAULT_SCROLL_SETTINGS,
): ScrollSettings {
  const sensitivity = Number(value?.sensitivity);
  return {
    preset: value?.preset === 'slow' || value?.preset === 'normal' || value?.preset === 'fast' || value?.preset === 'turbo'
      ? value.preset : fallback.preset,
    sensitivity: Number.isFinite(sensitivity) ? Math.max(50, Math.min(200, sensitivity)) : fallback.sensitivity,
    smooth: typeof value?.smooth === 'boolean' ? value.smooth : fallback.smooth,
    acceleration: typeof value?.acceleration === 'boolean' ? value.acceleration : fallback.acceleration,
  };
}

const snapshots = new Map<string, ScrollSettings>();
const subscribers = new Map<string, Set<() => void>>();

function getSnapshot(key: string, fallback: ScrollSettings): ScrollSettings {
  if (!snapshots.has(key)) {
    snapshots.set(key, normalizeScrollSettings(readJSON<Partial<ScrollSettings>>(key, fallback), fallback));
  }
  return snapshots.get(key)!;
}

function notify(key: string) {
  subscribers.get(key)?.forEach((subscriber) => subscriber());
}

function subscribe(key: string, subscriber: () => void, fallback: ScrollSettings) {
  let listeners = subscribers.get(key);
  if (!listeners) {
    listeners = new Set();
    subscribers.set(key, listeners);
  }
  listeners.add(subscriber);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== key) return;
    snapshots.set(key, normalizeScrollSettings(readJSON<Partial<ScrollSettings>>(key, fallback), fallback));
    notify(key);
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners?.delete(subscriber);
    if (!listeners?.size) subscribers.delete(key);
    window.removeEventListener('storage', onStorage);
  };
}

function useStoredScrollSettings(key: string, fallback: ScrollSettings): [ScrollSettings, (settings: ScrollSettings) => void] {
  const subscribeForKey = useCallback((subscriber: () => void) => subscribe(key, subscriber, fallback), [key, fallback]);
  const getForKey = useCallback(() => getSnapshot(key, fallback), [key, fallback]);
  const settings = useSyncExternalStore(subscribeForKey, getForKey, getForKey);
  const setSettings = useCallback((next: ScrollSettings) => {
    const normalized = normalizeScrollSettings(next, fallback);
    const current = getSnapshot(key, fallback);
    if (current.preset === normalized.preset && current.sensitivity === normalized.sensitivity
      && current.smooth === normalized.smooth && current.acceleration === normalized.acceleration) return;
    snapshots.set(key, normalized);
    writeJSON(key, normalized);
    notify(key);
  }, [key, fallback]);
  return [settings, setSettings];
}

export function useScrollSettings(): [ScrollSettings, (settings: ScrollSettings) => void] {
  return useStoredScrollSettings(SCROLL_SETTINGS_KEY, DEFAULT_SCROLL_SETTINGS);
}

export function useWhiteboardScrollSettings(): [ScrollSettings, (settings: ScrollSettings) => void] {
  return useStoredScrollSettings(WHITEBOARD_SCROLL_SETTINGS_KEY, DEFAULT_WHITEBOARD_SCROLL_SETTINGS);
}

export function scrollSettingsForLayer(
  layer: 'page' | 'board',
  pdf: ScrollSettings,
  whiteboard: ScrollSettings,
): ScrollSettings {
  return layer === 'board' ? whiteboard : pdf;
}

export function scrollGain(settings: ScrollSettings): number {
  return PRESET_GAIN[settings.preset] * settings.sensitivity / 100;
}

export const GESTURE_BURST_WINDOW_MS = 260;
export const MAX_GESTURE_BURST_DISTANCE = 720;

/** Carry only a recent burst into a separate quick swipe. */
export function carryGestureBurst(previous: number, idleMs: number): number {
  if (!Number.isFinite(previous) || !Number.isFinite(idleMs) || idleMs < 0 || idleMs > GESTURE_BURST_WINDOW_MS) return 0;
  return Math.max(0, Math.min(MAX_GESTURE_BURST_DISTANCE, previous));
}

/** Keep slow drags precise while letting fast and repeated swipes travel several pages. */
export function gestureBoost(delta: number, elapsedMs: number, enabled: boolean, burst = 0, maxBoost = 3.2): number {
  if (!enabled) return 1;
  if (![delta, elapsedMs, burst, maxBoost].every(Number.isFinite)) return 1;
  const velocity = Math.abs(delta) / Math.max(8, elapsedMs);
  const speedBoost = Math.min(1.5, Math.max(0, velocity - 0.25) * 1.2);
  const burstBoost = Math.min(0.5, Math.max(0, Math.min(MAX_GESTURE_BURST_DISTANCE, burst)) / 900);
  return Math.min(Math.max(1, Math.min(2.8, maxBoost)), 1 + speedBoost + burstBoost);
}

export function gestureBurst(previous: number, distance: number, elapsedMs: number): number {
  if (![previous, distance, elapsedMs].every(Number.isFinite) || elapsedMs < 0) return 0;
  const recent = carryGestureBurst(previous, elapsedMs) * Math.exp(-elapsedMs / GESTURE_BURST_WINDOW_MS);
  return Math.min(MAX_GESTURE_BURST_DISTANCE, recent + Math.abs(distance));
}
