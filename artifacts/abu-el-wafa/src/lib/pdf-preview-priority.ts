export function pdfPreviewPriorityOrder(
  currentPage: number,
  direction: -1 | 1,
  pageCount: number,
): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) return [];
  const current = Math.min(pageCount, Math.max(1, Math.floor(currentPage)));
  const candidates = [
    current,
    current + direction,
    current + direction * 2,
    current - direction,
    current - direction * 2,
  ];
  const result: number[] = [];
  for (const candidate of candidates) {
    if (candidate >= 1 && candidate <= pageCount && !result.includes(candidate)) result.push(candidate);
  }
  return result;
}
