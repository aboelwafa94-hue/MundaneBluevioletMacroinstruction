export const MIB = 1024 * 1024;
export const GIB = 1024 * MIB;
export const ANDROID_PDF_CACHE_MAX_BYTES = 512 * MIB;
export const ANDROID_HIGH_MEMORY_CACHE_MAX_BYTES = 384 * MIB;
export const ANDROID_MID_MEMORY_CACHE_MAX_BYTES = 192 * MIB;
export const ANDROID_SMALL_DEVICE_CACHE_MAX_BYTES = 96 * MIB;
export const DESKTOP_PDF_CACHE_MAX_BYTES = 384 * MIB;

export interface DeviceMemoryStatus {
  availableBytes: number;
  totalBytes: number;
}

export function pdfCacheMaximumForDevice(totalBytes: number): number {
  if (totalBytes >= 12 * GIB) return ANDROID_PDF_CACHE_MAX_BYTES;
  if (totalBytes >= 8 * GIB) return ANDROID_HIGH_MEMORY_CACHE_MAX_BYTES;
  if (totalBytes >= 6 * GIB) return ANDROID_MID_MEMORY_CACHE_MAX_BYTES;
  return ANDROID_SMALL_DEVICE_CACHE_MAX_BYTES;
}

/** Shrink quickly as system memory gets scarce; restore with hysteresis. */
export function nextPdfCacheBudget(
  currentBudgetBytes: number,
  status: DeviceMemoryStatus,
  maximumBytes = ANDROID_PDF_CACHE_MAX_BYTES,
): number {
  const maximum = Math.max(0, Math.floor(maximumBytes));
  const available = Number.isFinite(status.availableBytes) ? Math.max(0, status.availableBytes) : 0;
  const total = Number.isFinite(status.totalBytes) ? Math.max(0, status.totalBytes) : 0;
  if (maximum === 0) return 0;

  const ratio = total > 0 ? available / total : 0;
  const target = available < 512 * MIB || ratio < 0.06
    ? Math.min(maximum, 64 * MIB)
    : available < GIB || ratio < 0.12
      ? Math.min(maximum, 128 * MIB)
      : available < 2 * GIB || ratio < 0.20
        ? Math.min(maximum, Math.floor(maximum * 0.75))
        : maximum;
  const current = Math.min(maximum, Math.max(0, Math.floor(currentBudgetBytes)));

  if (target <= current) return target;

  const minimumToRestore = current <= 64 * MIB
    ? Math.max(640 * MIB, total * 0.10)
    : current <= 128 * MIB
      ? Math.max(1280 * MIB, total * 0.18)
      : current < maximum
        ? Math.max(2560 * MIB, total * 0.24)
        : 0;
  return available >= minimumToRestore ? target : current;
}
