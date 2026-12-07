const MAX_RECENT_RENDER_DURATIONS = 24;
const renderDurations: number[] = [];

/** Tracks completed PDF.js canvas work for the adaptive idle prefetch policy. */
export function recordPdfRenderDuration(durationMs: number): void {
  if (!Number.isFinite(durationMs) || durationMs < 0) return;
  renderDurations.push(durationMs);
  if (renderDurations.length > MAX_RECENT_RENDER_DURATIONS) {
    renderDurations.splice(0, renderDurations.length - MAX_RECENT_RENDER_DURATIONS);
  }
}

export function recentPdfRenderP95Ms(): number | null {
  if (renderDurations.length < 3) return null;
  const sorted = [...renderDurations].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1] * 10) / 10;
}

export function clearPdfRenderDurations(): void {
  renderDurations.length = 0;
}
