import { readJSON, writeJSON } from '@/lib/settings';
import { isAndroidTauriRuntime } from './pdf-runtime-diagnostics';

/**
 * One place for the reader's performance preferences. They are stored next to
 * each other so the settings page and the open document never disagree about a
 * key name, and so a change can reach an already-open document.
 */
export type RenderQuality = 'economy' | 'balanced';

export interface PerformanceSettings {
  renderQuality: RenderQuality;
  renderNeighbors: boolean;
  /** A lightweight local sampler runs only while the reader is scrolling. */
  frameTiming: boolean;
}

export const PERFORMANCE_SETTINGS_KEY = 'aew:performance';
const FRAME_TIMING_SETTINGS_VERSION = 2;

/** Fired after a write so an open document picks the change up without a reload. */
export const PERFORMANCE_SETTINGS_EVENT = 'aew:performance-settings';

export const DEFAULT_PERFORMANCE_SETTINGS: PerformanceSettings = {
  renderQuality: 'economy',
  /** On by default: adjacent pages pre-render so page turns never flash blank. */
  renderNeighbors: true,
  frameTiming: true,
};

/** Android uses the higher-quality default without changing web or Windows behavior. */
export function defaultPerformanceSettingsForRuntime(androidApp = isAndroidTauriRuntime()): PerformanceSettings {
  return {
    ...DEFAULT_PERFORMANCE_SETTINGS,
    renderQuality: androidApp ? 'balanced' : 'economy',
  };
}

export function normalizePerformanceSettings(
  value: unknown,
  defaults: PerformanceSettings = DEFAULT_PERFORMANCE_SETTINGS,
): PerformanceSettings {
  const candidate = value && typeof value === 'object'
    ? value as Partial<PerformanceSettings> & { frameTimingSettingsVersion?: number }
    : {};
  const hasCurrentFrameTimingPreference = candidate.frameTimingSettingsVersion === FRAME_TIMING_SETTINGS_VERSION;
  return {
    renderQuality: candidate.renderQuality === 'balanced' || candidate.renderQuality === 'economy'
      ? candidate.renderQuality
      : defaults.renderQuality,
    renderNeighbors: candidate.renderNeighbors !== false,
    // Upgrade older installs to local scroll sampling once. A current-version
    // explicit opt-out remains respected on subsequent launches.
    frameTiming: hasCurrentFrameTimingPreference ? candidate.frameTiming !== false : true,
  };
}

/**
 * Raster sharpness cap per quality mode: never above the device's own pixel
 * ratio, so low-DPR screens do not render oversized bitmaps. Balanced Android
 * devices can use up to 2.5x; other balanced screens remain capped at 2x.
 */
export function renderMaxDprForQuality(
  quality: RenderQuality,
  devicePixelRatio: number,
  androidApp = isAndroidTauriRuntime(),
): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const qualityLimit = quality === 'balanced' ? (androidApp ? 2.5 : 2) : 1.5;
  return Math.min(dpr, qualityLimit);
}

export function readPerformanceSettings(): PerformanceSettings {
  return normalizePerformanceSettings(
    readJSON<unknown>(PERFORMANCE_SETTINGS_KEY, {}),
    defaultPerformanceSettingsForRuntime(),
  );
}

export function writePerformanceSettings(value: PerformanceSettings): void {
  writeJSON(PERFORMANCE_SETTINGS_KEY, {
    ...normalizePerformanceSettings(
      { ...value, frameTimingSettingsVersion: FRAME_TIMING_SETTINGS_VERSION },
      defaultPerformanceSettingsForRuntime(),
    ),
    frameTimingSettingsVersion: FRAME_TIMING_SETTINGS_VERSION,
  });
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event(PERFORMANCE_SETTINGS_EVENT));
  } catch {
    // A listener refresh is best effort; the stored value is already saved.
  }
}
