const MAX_RECENT_RENDER_DURATIONS = 24;
const renderDurations: Record<'full' | 'preview', number[]> = { full: [], preview: [] };

/** Tracks completed PDF.js canvas work for the adaptive idle prefetch policy. */
export function recordPdfRenderDuration(durationMs: number, kind: 'full' | 'preview' = 'full'): void {
  if (!Number.isFinite(durationMs) || durationMs < 0) return;
  const recent = renderDurations[kind];
  recent.push(durationMs);
  if (recent.length > MAX_RECENT_RENDER_DURATIONS) {
    recent.splice(0, recent.length - MAX_RECENT_RENDER_DURATIONS);
  }
}

export function recentPdfRenderP95Ms(): number | null {
  if (renderDurations.full.length < 3) return null;
  const sorted = [...renderDurations.full].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1] * 10) / 10;
}

export function recentPdfRenderStats(): {
  fullCount: number; fullP50Ms: number | null; fullP95Ms: number | null;
  previewCount: number; previewP95Ms: number | null;
} {
  const full = [...renderDurations.full].sort((a, b) => a - b);
  const preview = [...renderDurations.preview].sort((a, b) => a - b);
  const from = (sorted: number[], ratio: number) => sorted.length >= 3
    ? Math.round(sorted[Math.ceil(sorted.length * ratio) - 1] * 10) / 10 : null;
  return {
    fullCount: full.length,
    fullP50Ms: from(full, 0.5),
    fullP95Ms: from(full, 0.95),
    previewCount: preview.length,
    previewP95Ms: from(preview, 0.95),
  };
}

export function clearPdfRenderDurations(): void {
  renderDurations.full.length = 0;
  renderDurations.preview.length = 0;
}
