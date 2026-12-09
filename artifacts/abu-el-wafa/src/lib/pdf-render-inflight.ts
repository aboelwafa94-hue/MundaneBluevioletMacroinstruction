type PendingRaster = {
  promise: Promise<boolean>;
  resolve: (cacheReady: boolean) => void;
};

export interface PdfRenderFlight {
  owner: boolean;
  wait: Promise<boolean>;
  complete: (cacheReady: boolean) => void;
}

const pendingRasters = new Map<string, PendingRaster>();

/** Claim one full raster per document/page/scale key; peers wait for its cache result. */
export function joinPdfRenderFlight(key: string): PdfRenderFlight {
  const existing = pendingRasters.get(key);
  if (existing) return { owner: false, wait: existing.promise, complete: () => undefined };

  let resolve!: (cacheReady: boolean) => void;
  const promise = new Promise<boolean>((finish) => { resolve = finish; });
  const pending = { promise, resolve };
  pendingRasters.set(key, pending);
  let completed = false;
  return {
    owner: true,
    wait: promise,
    complete: (cacheReady) => {
      if (completed) return;
      completed = true;
      if (pendingRasters.get(key) === pending) pendingRasters.delete(key);
      resolve(cacheReady);
    },
  };
}
