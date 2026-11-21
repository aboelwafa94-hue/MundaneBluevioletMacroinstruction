export function pageScrubberProgress(page: number, pageCount: number) {
  if (pageCount <= 1) return 0;
  return (Math.max(1, Math.min(pageCount, Math.floor(page))) - 1) / (pageCount - 1);
}

export function pageAtScrubberProgress(progress: number, pageCount: number) {
  const safeCount = Math.max(1, Math.floor(pageCount));
  if (safeCount === 1) return 1;
  const safeProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return Math.round(safeProgress * (safeCount - 1)) + 1;
}
