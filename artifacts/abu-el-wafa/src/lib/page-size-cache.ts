/**
 * Per-page geometry for the PDF reader.
 *
 * A page size can come from three places, and only one of them is
 * authoritative: a real measurement of the page (pdf.js viewport at scale 1),
 * a size restored from the previous session, or a fallback used until the page
 * is measured. A fallback must never be persisted as if it were measured, and a
 * restored size must never block the first real measurement, otherwise a
 * document opened once with the wrong fallback keeps that geometry forever.
 */
export type PageSize = { w: number; h: number };
export type CachedPageSize = [number, number] | null;

export function isUsablePageSize(w: number, h: number): boolean {
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0;
}

export function roundPageSize(w: number, h: number): PageSize {
  return { w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100 };
}

export function samePageSize(a: PageSize, b: PageSize, tolerance = 0.5): boolean {
  return Math.abs(a.w - b.w) <= tolerance && Math.abs(a.h - b.h) <= tolerance;
}

/**
 * A fresh measurement replaces the entry unless it matches what this session
 * already measured for that page. A size restored from storage is not a
 * measurement, so it never blocks the first real one.
 */
export function shouldApplyMeasurement(
  measuredThisSession: PageSize | undefined,
  next: PageSize,
  pending: boolean,
): boolean {
  if (pending) return true;
  if (!measuredThisSession) return true;
  return !samePageSize(measuredThisSession, next);
}

/**
 * Merge this session's measurements over the stored entries. Pages that were
 * neither measured now nor stored before stay null, so a fallback layout size is
 * never written as if it were real.
 */
export function mergeMeasuredSizes(
  stored: readonly CachedPageSize[] | null | undefined,
  measured: ReadonlyMap<number, PageSize>,
  count: number,
): CachedPageSize[] {
  const out: CachedPageSize[] = [];
  for (let index = 0; index < count; index += 1) {
    const fresh = measured.get(index);
    if (fresh) {
      out.push([fresh.w, fresh.h]);
      continue;
    }
    const old = stored?.[index];
    out.push(
      Array.isArray(old) && old.length === 2 && isUsablePageSize(old[0], old[1])
        ? [old[0], old[1]]
        : null,
    );
  }
  return out;
}

/**
 * Page numbers (1-based) starting at the current page that still need an exact
 * size. Used to read page metadata ahead of the viewport while the reader is
 * still, so geometry is known before a page scrolls into view.
 */
export function lookaheadPages(
  currentPage: number,
  pageCount: number,
  windowSize: number,
  isMeasured: (index: number) => boolean,
  behindPages = 0,
): number[] {
  if (!Number.isFinite(pageCount) || pageCount < 1 || !(windowSize >= 1)) return [];
  const current = Math.min(Math.max(1, Math.floor(currentPage) || 1), Math.floor(pageCount));
  const behind = Math.max(0, Math.floor(behindPages));
  // Keep the normal behind-window, but extend it across any earlier gap. A
  // fast fling or a cancelled pass must not leave an unmeasured page behind.
  const first = Math.max(1, current - behind);
  let gapStart = first;
  while (gapStart > 1 && !isMeasured(gapStart - 2)) gapStart -= 1;
  // Only bridge a gap when it is bounded by a previously measured page. If
  // the whole prefix is still unknown, retain the bounded lookbehind window.
  const start = gapStart < first && gapStart > 1 ? gapStart : first;
  const last = Math.min(Math.floor(pageCount), current + Math.floor(windowSize) - 1);
  const out: number[] = [];
  for (let pageNumber = start; pageNumber <= last; pageNumber += 1) {
    if (!isMeasured(pageNumber - 1)) out.push(pageNumber);
  }
  return out;
}

/** Merge an updated viewport window with targets retained from a cancelled pass. */
export function mergeLookaheadTargets(
  pending: readonly number[],
  requested: readonly number[],
  pageCount: number,
  isMeasured: (index: number) => boolean,
): number[] {
  const seen = new Set<number>();
  const merged: number[] = [];
  for (const pageNumber of [...requested, ...pending]) {
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pageCount || seen.has(pageNumber)) continue;
    seen.add(pageNumber);
    if (!isMeasured(pageNumber - 1)) merged.push(pageNumber);
  }
  return merged;
}

/**
 * A lookahead pass stops while the reader is moving and must resume once it is
 * still again, otherwise pages that entered the window during a fling are never
 * measured until the page number changes.
 */
export function shouldPauseLookahead(idleFor: number, idleMs: number): boolean {
  return idleFor < idleMs;
}

/**
 * Delay before resuming a paused or partially failed pass, or null when the
 * document keeps failing and the pass should stop for this session.
 */
export function retryDelayAfterFailure(
  failures: number,
  retryMs: number,
  maxFailures: number,
): number | null {
  if (!(retryMs > 0)) return null;
  if (failures >= maxFailures) return null;
  return retryMs;
}
