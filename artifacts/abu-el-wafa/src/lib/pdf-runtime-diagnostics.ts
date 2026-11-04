export const PDF_RUNTIME_DIAGNOSTICS_KEY = 'aew:pdf-runtime-diagnostics';
const CHANGE_EVENT = 'aew:pdf-runtime-diagnostics-changed';
const MAX_EVENTS = 12;

export interface PdfRuntimeInfo {
  appRuntime: 'tauri-desktop' | 'web-preview';
  appVersion: string;
  os: string;
  engine: string;
  engineVersion: string | null;
  pdfjsVersion: string;
  nativeUint8ArrayToHex: boolean;
  effectiveUint8ArrayToHex: boolean;
  uint8ArrayToHexWorks: boolean;
  nativeMapGetOrInsertComputed: boolean;
  effectiveMapGetOrInsertComputed: boolean;
  mapGetOrInsertComputedWorks: boolean;
}

export interface PdfRuntimeEvent {
  occurredAt: string;
  source: 'library-import' | 'isolated-test' | 'workspace-open' | 'page-render' | 'tool-preferences' | 'pen-presets' | 'annotations';
  outcome: 'success' | 'error' | 'warning';
  code: string;
  errorName?: string;
  valueType?: string;
  count: number;
  runtime: PdfRuntimeInfo;
}

export function readPdfRuntimeEvents(): PdfRuntimeEvent[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(PDF_RUNTIME_DIAGNOSTICS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    const sources = new Set(['library-import', 'isolated-test', 'workspace-open', 'page-render', 'tool-preferences', 'pen-presets', 'annotations']);
    const outcomes = new Set(['success', 'error', 'warning']);
    return parsed.flatMap((item): PdfRuntimeEvent[] => {
      if (!item || typeof item !== 'object'
        || typeof item.occurredAt !== 'string'
        || !sources.has(item.source)
        || !outcomes.has(item.outcome)
        || typeof item.code !== 'string' || !/^[a-z0-9-]{1,64}$/i.test(item.code)
        || !Number.isFinite(item.count)
        || !item.runtime || typeof item.runtime !== 'object') return [];

      const runtime = item.runtime as Partial<PdfRuntimeInfo>;
      const allowedRuntime: PdfRuntimeInfo = {
        appRuntime: runtime.appRuntime === 'tauri-desktop' ? 'tauri-desktop' : 'web-preview',
        appVersion: typeof runtime.appVersion === 'string' && /^\d+(?:\.\d+){1,2}$/.test(runtime.appVersion) ? runtime.appVersion : '0.0.0',
        os: typeof runtime.os === 'string' && /^(Windows NT \d+(?:\.\d+)?|macOS|Linux|Unknown)$/.test(runtime.os) ? runtime.os : 'Unknown',
        engine: typeof runtime.engine === 'string' && /^(WebView2 \/ Edge|Edge|Chromium|Firefox|Unknown)$/.test(runtime.engine) ? runtime.engine : 'Unknown',
        engineVersion: typeof runtime.engineVersion === 'string' && /^[\d.]{1,32}$/.test(runtime.engineVersion) ? runtime.engineVersion : null,
        pdfjsVersion: typeof runtime.pdfjsVersion === 'string' && /^[\d.]{1,32}$/.test(runtime.pdfjsVersion) ? runtime.pdfjsVersion : 'unknown',
        nativeUint8ArrayToHex: runtime.nativeUint8ArrayToHex === true,
        effectiveUint8ArrayToHex: runtime.effectiveUint8ArrayToHex === true,
        uint8ArrayToHexWorks: runtime.uint8ArrayToHexWorks === true,
        nativeMapGetOrInsertComputed: runtime.nativeMapGetOrInsertComputed === true,
        effectiveMapGetOrInsertComputed: runtime.effectiveMapGetOrInsertComputed === true,
        mapGetOrInsertComputedWorks: runtime.mapGetOrInsertComputedWorks === true,
      };
      const valueType = typeof item.valueType === 'string'
        && /^(Uint8Array PDF fingerprint bytes|Map PDF.js cache|toHex receiver type not identified|object|array|number|boolean|null|undefined|(?:ink|hl|[0-2]\.color):(?:string|object|array|number|boolean|null|undefined))$/.test(item.valueType)
        ? item.valueType : undefined;
      const errorName = typeof item.errorName === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(item.errorName) ? item.errorName : undefined;
      return [{
        occurredAt: /^\d{4}-\d\d-\d\dT/.test(item.occurredAt) ? item.occurredAt : new Date().toISOString(),
        source: item.source as PdfRuntimeEvent['source'],
        outcome: item.outcome as PdfRuntimeEvent['outcome'],
        code: item.code,
        ...(errorName ? { errorName } : {}),
        ...(valueType ? { valueType } : {}),
        count: Math.max(1, Math.min(100000, Math.floor(item.count))),
        runtime: allowedRuntime,
      }];
    }).slice(-MAX_EVENTS);
  } catch {
    return [];
  }
}

export function recordPdfRuntimeEvent(event: Omit<PdfRuntimeEvent, 'occurredAt' | 'count'>) {
  try {
    const events = readPdfRuntimeEvents();
    const previous = events.at(-1);
    const occurredAt = new Date().toISOString();
    const signatureMatches = previous
      && previous.source === event.source
      && previous.outcome === event.outcome
      && previous.code === event.code
      && previous.valueType === event.valueType;

    if (signatureMatches) {
      events[events.length - 1] = { ...event, occurredAt, count: previous.count + 1 };
    } else {
      events.push({ ...event, occurredAt, count: 1 });
    }
    localStorage.setItem(PDF_RUNTIME_DIAGNOSTICS_KEY, JSON.stringify(events.slice(-MAX_EVENTS)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Diagnostics are optional and never block PDF use or change user data.
  }
}

export function recordPdfImportFailure(error: unknown, source: 'library-import' | 'isolated-test' | 'workspace-open', runtime: PdfRuntimeInfo) {
  const errorName = error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
    ? error.name.slice(0, 60)
    : 'Error';
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : '';
  const hasToHexFailure = /toHex\s+is not a function|toHex.*undefined/i.test(message);
  const compatibilityFailure = /PDF_TOHEX_COMPATIBILITY_UNAVAILABLE/.test(message);
  // The only unguarded toHex call in PDF.js import processing formats
  // calculateMD5's Uint8Array fingerprint; color preferences never enter it.
  const pdfjsFingerprintCallsite = hasToHexFailure || compatibilityFailure;
  const code = pdfjsFingerprintCallsite ? 'pdfjs-fingerprint-tohex-unavailable' : 'pdf-import-failed';
  const valueType = pdfjsFingerprintCallsite ? 'Uint8Array PDF fingerprint bytes' : undefined;

  recordPdfRuntimeEvent({
    source,
    outcome: 'error',
    code,
    errorName,
    ...(valueType ? { valueType } : {}),
    runtime,
  });
  globalThis.console?.warn?.('[Abu El Wafa Studio] Local PDF import diagnostic', {
    source,
    code,
    errorName,
    ...(valueType ? { valueType } : {}),
    runtime,
  });
}

export function recordPdfRenderFailure(error: unknown, runtime: PdfRuntimeInfo) {
  const errorName = error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
    ? error.name.slice(0, 60)
    : 'Error';
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : '';
  const missingMapApi = /getOrInsertComputed\s+is not a function|PDF_MAP_GET_OR_INSERT_COMPUTED_COMPATIBILITY_UNAVAILABLE/i.test(message);
  const code = missingMapApi ? 'pdfjs-map-get-or-insert-computed-unavailable' : 'pdf-page-render-failed';
  const valueType = missingMapApi ? 'Map PDF.js cache' : undefined;

  recordPdfRuntimeEvent({
    source: 'page-render',
    outcome: 'error',
    code,
    errorName,
    ...(valueType ? { valueType } : {}),
    runtime,
  });
  globalThis.console?.warn?.('[Abu El Wafa Studio] Local PDF page-render diagnostic', {
    source: 'page-render',
    code,
    errorName,
    ...(valueType ? { valueType } : {}),
    runtime,
  });
}

export function subscribePdfRuntimeDiagnostics(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export function pdfRuntimeReport(runtime: PdfRuntimeInfo) {
  return {
    format: 'abu-el-wafa-pdf-runtime-diagnostics',
    version: 1,
    exportedAt: new Date().toISOString(),
    dataPolicy: 'Local report only. No filenames, document IDs, PDF content, or raw stored colors are included.',
    runtime,
    events: readPdfRuntimeEvents(),
  };
}
