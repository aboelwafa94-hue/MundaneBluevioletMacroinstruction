type CacheInvalidator = (docId?: string) => void;

const invalidators = new Set<CacheInvalidator>();

export function registerPdfCacheInvalidator(invalidator: CacheInvalidator) {
  invalidators.add(invalidator);
  return () => invalidators.delete(invalidator);
}

/** In-memory PDF caches are always invalidated alongside the local document data. */
export function invalidatePdfCaches(docId?: string) {
  for (const invalidate of invalidators) invalidate(docId);
}
