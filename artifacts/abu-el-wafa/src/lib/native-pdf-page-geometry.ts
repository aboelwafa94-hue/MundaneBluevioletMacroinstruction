export const NATIVE_PDF_PAGE_GEOMETRY_CHUNK_SIZE = 500;

export type NativePdfPageGeometryChunk = {
  viewportId?: unknown;
  docId?: unknown;
  totalPageCount?: unknown;
  chunkIndex?: unknown;
  chunkCount?: unknown;
  pageStart?: unknown;
  pageSizes?: unknown;
};

export type NativePdfPageGeometry = { width: number; height: number };

type PendingGeometry = {
  key: string;
  totalPageCount: number;
  chunkCount: number;
  chunks: Map<number, NativePdfPageGeometry[]>;
};

export function createNativePdfPageGeometryCollector() {
  let pending: PendingGeometry | null = null;

  return {
    accept(
      detail: NativePdfPageGeometryChunk,
      expectedViewportId: string,
      expectedDocId: string,
    ): NativePdfPageGeometry[] | null {
      if (detail.viewportId !== expectedViewportId || detail.docId !== expectedDocId) return null;
      const totalPageCount = detail.totalPageCount;
      const chunkIndex = detail.chunkIndex;
      const chunkCount = detail.chunkCount;
      const pageStart = detail.pageStart;
      if (!Number.isInteger(totalPageCount) || (totalPageCount as number) < 1 || (totalPageCount as number) > 100_000
        || !Number.isInteger(chunkIndex) || (chunkIndex as number) < 0
        || !Number.isInteger(chunkCount) || (chunkCount as number) < 1
        || !Number.isInteger(pageStart)
        || !Array.isArray(detail.pageSizes)) return null;

      const total = totalPageCount as number;
      const index = chunkIndex as number;
      const count = chunkCount as number;
      const start = pageStart as number;
      if (count !== Math.ceil(total / NATIVE_PDF_PAGE_GEOMETRY_CHUNK_SIZE)
        || index >= count
        || start !== index * NATIVE_PDF_PAGE_GEOMETRY_CHUNK_SIZE
        || detail.pageSizes.length !== Math.min(NATIVE_PDF_PAGE_GEOMETRY_CHUNK_SIZE, total - start)) return null;

      const sizes: NativePdfPageGeometry[] = [];
      for (const entry of detail.pageSizes) {
        if (!entry || typeof entry !== 'object') return null;
        const { width, height } = entry as { width?: unknown; height?: unknown };
        if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0 || width > 100_000
          || typeof height !== 'number' || !Number.isFinite(height) || height <= 0 || height > 100_000) return null;
        sizes.push({ width, height });
      }

      const key = `${expectedViewportId}:${expectedDocId}:${total}:${count}`;
      if (!pending || pending.key !== key) {
        pending = { key, totalPageCount: total, chunkCount: count, chunks: new Map() };
      }
      pending.chunks.set(index, sizes);
      if (pending.chunks.size !== pending.chunkCount) return null;

      const complete = Array.from(
        { length: pending.chunkCount },
        (_, chunk) => pending!.chunks.get(chunk) ?? [],
      ).flat();
      pending = null;
      return complete.length === total ? complete : null;
    },
    reset() {
      pending = null;
    },
  };
}
