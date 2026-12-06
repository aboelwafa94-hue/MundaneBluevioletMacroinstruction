import { invoke } from '@tauri-apps/api/core';
import { isAndroidTauriRuntime } from './pdf-runtime-diagnostics';
import {
  MIB, pdfCacheMaximumForDevice, nextPdfCacheBudget,
  type DeviceMemoryStatus,
} from './pdf-memory-budget';
import {
  getPdfImageCacheBudgetBytes, setPdfImageCacheBudgetBytes, setPdfImageCacheMaximumBytes,
} from './pdf-render-cache';

const MEMORY_POLL_INTERVAL_MS = 10_000;
const SAFE_FALLBACK_CACHE_BYTES = 32 * MIB;
const BACKGROUND_CACHE_BYTES = 8 * MIB;

let consumers = 0;
let pollTimer: number | null = null;
let requestPending = false;
let warningShown = false;
let pressureRecoveryBlockedUntil = 0;
let latestMemoryStatus: (DeviceMemoryStatus & { sampledAt: number }) | null = null;

export function getLatestAndroidPdfMemoryStatus(): (DeviceMemoryStatus & { sampledAt: number }) | null {
  return latestMemoryStatus ? { ...latestMemoryStatus } : null;
}

function reduceCacheImmediately() {
  setPdfImageCacheBudgetBytes(Math.max(8 * MIB, Math.floor(getPdfImageCacheBudgetBytes() / 2)));
}

async function refreshMemoryBudget() {
  if (requestPending || document.hidden) return;
  requestPending = true;
  try {
    const status = await invoke<DeviceMemoryStatus>('android_get_memory_info');
    if (document.hidden) {
      setPdfImageCacheBudgetBytes(BACKGROUND_CACHE_BYTES);
      return;
    }
    if (!Number.isFinite(status.availableBytes) || !Number.isFinite(status.totalBytes)) {
      throw new Error('Android returned an invalid memory status.');
    }
    latestMemoryStatus = { ...status, sampledAt: Date.now() };
    const maximum = pdfCacheMaximumForDevice(status.totalBytes);
    setPdfImageCacheMaximumBytes(maximum);
    const currentBudget = getPdfImageCacheBudgetBytes();
    const nextBudget = nextPdfCacheBudget(
      currentBudget,
      status,
      maximum,
    );
    if (nextBudget > currentBudget && Date.now() < pressureRecoveryBlockedUntil) return;
    setPdfImageCacheBudgetBytes(nextBudget);
  } catch (error) {
    setPdfImageCacheBudgetBytes(Math.min(getPdfImageCacheBudgetBytes(), SAFE_FALLBACK_CACHE_BYTES));
    if (!warningShown) {
      warningShown = true;
      console.warn('Android memory status is unavailable; PDF image cache is using a conservative limit.', error);
    }
  } finally {
    requestPending = false;
  }
}

function onVisibilityChange() {
  if (document.hidden) setPdfImageCacheBudgetBytes(BACKGROUND_CACHE_BYTES);
  else void refreshMemoryBudget();
}

function onMemoryPressure() {
  pressureRecoveryBlockedUntil = Date.now() + MEMORY_POLL_INTERVAL_MS * 3;
  reduceCacheImmediately();
}

export function retainAndroidPdfMemoryMonitor(): () => void {
  if (!isAndroidTauriRuntime()) return () => undefined;

  consumers++;
  if (consumers === 1) {
    setPdfImageCacheBudgetBytes(Math.min(getPdfImageCacheBudgetBytes(), SAFE_FALLBACK_CACHE_BYTES));
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('memorypressure', onMemoryPressure as EventListener);
    void refreshMemoryBudget();
    pollTimer = window.setInterval(() => void refreshMemoryBudget(), MEMORY_POLL_INTERVAL_MS);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    consumers = Math.max(0, consumers - 1);
    if (consumers !== 0) return;
    if (pollTimer !== null) window.clearInterval(pollTimer);
    pollTimer = null;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('memorypressure', onMemoryPressure as EventListener);
  };
}
