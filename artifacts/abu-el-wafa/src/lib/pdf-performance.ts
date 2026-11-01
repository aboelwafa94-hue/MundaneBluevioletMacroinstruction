export type PdfMetric = 'open' | 'firstPage' | 'pageJump' | 'documentSwitch';
export type PdfMetricStat = { count: number; lastMs: number; averageMs: number; samplesMs: number[] };
export type PdfDiagnostics = Record<PdfMetric, PdfMetricStat>;

export const PDF_DIAGNOSTICS_KEY = 'aew:pdf-diagnostics';
const CHANGE_EVENT = 'aew:pdf-diagnostics-changed';
const EMPTY_STAT = (): PdfMetricStat => ({ count: 0, lastMs: 0, averageMs: 0, samplesMs: [] });
const EMPTY_DIAGNOSTICS = (): PdfDiagnostics => ({
  open: EMPTY_STAT(), firstPage: EMPTY_STAT(), pageJump: EMPTY_STAT(), documentSwitch: EMPTY_STAT(),
});

type Pending = { docId: string; startedAt: number; targetPage?: number };
const pending = new Map<string, Pending>();
const pendingKey = (metric: PdfMetric, docId: string) => `${metric}:${docId}`;

export function beginPdfTiming(metric: PdfMetric, docId: string, targetPage?: number) {
  pending.set(pendingKey(metric, docId), { docId, startedAt: performance.now(), targetPage });
}

export function cancelPdfTiming(metric: PdfMetric, docId: string) {
  pending.delete(pendingKey(metric, docId));
}

export function finishPdfTiming(metric: PdfMetric, docId: string, page?: number) {
  const key = pendingKey(metric, docId);
  const item = pending.get(key);
  if (!item || (item.targetPage != null && item.targetPage !== page)) return;
  pending.delete(key);

  const elapsed = Math.max(0, Math.round((performance.now() - item.startedAt) * 10) / 10);
  const saved = readPdfDiagnostics();
  const stat = saved[metric];
  const samplesMs = [...stat.samplesMs, elapsed].slice(-20);
  saved[metric] = {
    count: stat.count + 1,
    lastMs: elapsed,
    averageMs: Math.round((samplesMs.reduce((sum, sample) => sum + sample, 0) / samplesMs.length) * 10) / 10,
    samplesMs,
  };
  try {
    localStorage.setItem(PDF_DIAGNOSTICS_KEY, JSON.stringify(saved));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch { /* Keep diagnostics optional when local storage is unavailable. */ }
}

export function readPdfDiagnostics(): PdfDiagnostics {
  try {
    const raw = localStorage.getItem(PDF_DIAGNOSTICS_KEY);
    if (!raw) return EMPTY_DIAGNOSTICS();
    const value = JSON.parse(raw) as Partial<PdfDiagnostics>;
    const result = EMPTY_DIAGNOSTICS();
    for (const metric of Object.keys(result) as PdfMetric[]) {
      const saved = value[metric];
      if (!saved || !Number.isFinite(saved.count) || !Array.isArray(saved.samplesMs)) continue;
      const samplesMs = saved.samplesMs.filter((sample) => Number.isFinite(sample) && sample >= 0).slice(-20);
      result[metric] = {
        count: Math.max(0, Math.floor(saved.count)),
        lastMs: Number.isFinite(saved.lastMs) ? Math.max(0, saved.lastMs) : 0,
        averageMs: Number.isFinite(saved.averageMs) ? Math.max(0, saved.averageMs) : 0,
        samplesMs,
      };
    }
    return result;
  } catch {
    return EMPTY_DIAGNOSTICS();
  }
}

export function clearPdfDiagnostics() {
  try {
    localStorage.removeItem(PDF_DIAGNOSTICS_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch { /* Diagnostics are nonessential. */ }
}

export function onPdfDiagnosticsChange(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}
