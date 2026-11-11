const pendingIncomingPdfUris = new Set<string>();
const listeners = new Set<() => void>();

export function queueIncomingPdfUris(uris: readonly string[]) {
  let changed = false;
  for (const uri of uris) {
    if (typeof uri !== 'string' || (!uri.startsWith('content://') && !uri.startsWith('file://'))) continue;
    if (pendingIncomingPdfUris.has(uri)) continue;
    pendingIncomingPdfUris.add(uri);
    changed = true;
  }
  if (changed) listeners.forEach((listener) => listener());
}

export function drainIncomingPdfUris(): string[] {
  const uris = [...pendingIncomingPdfUris];
  pendingIncomingPdfUris.clear();
  return uris;
}

export function subscribeToIncomingPdfUris(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function incomingPdfFilename(uri: string): string {
  try {
    const pathname = decodeURIComponent(new URL(uri).pathname);
    const lastSegment = pathname.split('/').filter(Boolean).at(-1) ?? '';
    const candidate = (lastSegment.includes(':') ? lastSegment.split(':').at(-1) : lastSegment)?.trim();
    if (candidate && /\.pdf$/i.test(candidate)) return candidate;
  } catch {
    // Some Android content providers expose opaque URIs without a parseable filename.
  }
  return 'مستند مستورد.pdf';
}
