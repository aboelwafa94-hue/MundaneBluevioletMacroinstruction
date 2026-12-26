import { normalizeFloatingPdfWindows, type FloatingPdfWindowState } from './floating-pdf-windows';

export const WORKSPACE_LAYOUT_STORAGE_KEY = 'aew:multi-workspace';
export const WORKSPACE_SNAPSHOTS_STORAGE_KEY = 'aew:workspace-snapshots:v1';
export const WORKSPACE_SESSION_STORAGE_KEY = 'aew:workspace-session:v1';
export const WORKSPACE_VIEW_PREFIX = 'aew:view:';

export type WorkspacePaneSnapshot = 'primary' | 'secondary' | 'default' | `floating:${string}`;
export type WorkspaceSnapshotDocument = {
  id: string;
  title: string;
  kind: 'pdf' | 'pptx' | 'note';
};
export type WorkspaceSnapshotView = {
  documentId: string;
  pane: WorkspacePaneSnapshot;
  state: Record<string, unknown>;
};
export type WorkspaceSnapshotLayout = {
  openIds: string[];
  primaryId: string;
  secondaryId: string | null;
  activePane: 'primary' | 'secondary';
  mode: 'single' | 'split' | 'floating' | 'compare';
  orientation: 'vertical' | 'horizontal';
  ratio: number;
  syncScroll: boolean;
  syncZoom: boolean;
  maximizedPane: 'primary' | 'secondary' | null;
  primaryViewSource?: 'primary' | 'secondary' | null;
  floating?: Record<string, unknown>;
  floatingWindows?: FloatingPdfWindowState[];
  activeFloatingWindowId?: string | null;
  [key: string]: unknown;
};
export type WorkspaceSnapshot = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  layout: WorkspaceSnapshotLayout;
  documents: WorkspaceSnapshotDocument[];
  views: WorkspaceSnapshotView[];
};
export type WorkspaceSessionEnvelope = {
  version: 1;
  latest: WorkspaceSnapshot | null;
  deferred: { sessionId: string; snapshot: WorkspaceSnapshot } | null;
};

export interface SnapshotStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const MAX_MANUAL_SNAPSHOTS = 50;

function storageOrThrow(storage?: SnapshotStorage): SnapshotStorage {
  if (storage) return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Access to local storage can be blocked by browser policy.
  }
  throw new Error('التخزين المحلي غير متاح؛ لم يتم حفظ مساحة العمل.');
}

function parseStoredJson(storage: SnapshotStorage, key: string, label: string): unknown {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    throw new Error(`تعذر قراءة ${label} من التخزين المحلي.`);
  }
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`بيانات ${label} غير صالحة؛ لم يتم تعديلها.`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function validString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function normalizeLayout(value: unknown): WorkspaceSnapshotLayout | null {
  if (!isRecord(value)) return null;
  const openIds = Array.isArray(value.openIds)
    ? [...new Set(value.openIds.filter(validString))]
    : [];
  const primaryId = validString(value.primaryId) ? value.primaryId : openIds[0];
  if (!primaryId) return null;
  if (!openIds.includes(primaryId)) openIds.unshift(primaryId);
  const secondaryId = validString(value.secondaryId) ? value.secondaryId : null;
  if (secondaryId && !openIds.includes(secondaryId)) openIds.push(secondaryId);
  const floatingWindows = normalizeFloatingPdfWindows(
    value.floatingWindows,
    value.mode === 'floating' && secondaryId
      ? {
        docId: secondaryId,
        defaults: isRecord(value.floating) ? value.floating as Partial<FloatingPdfWindowState> : undefined,
      }
      : undefined,
  );
  for (const floatingWindow of floatingWindows) {
    if (!openIds.includes(floatingWindow.docId)) openIds.push(floatingWindow.docId);
  }
  const activeFloatingWindow = floatingWindows.find((item) => item.id === value.activeFloatingWindowId)
    ?? [...floatingWindows].sort((a, b) => b.zIndex - a.zIndex)[0];
  const mode = value.mode === 'split' || value.mode === 'floating' || value.mode === 'compare'
    ? value.mode
    : 'single';
  const layout: WorkspaceSnapshotLayout = {
    ...value,
    openIds,
    primaryId,
    secondaryId: value.mode === 'floating' ? activeFloatingWindow?.docId ?? null : secondaryId,
    floatingWindows,
    activeFloatingWindowId: activeFloatingWindow?.id ?? null,
    activePane: value.activePane === 'secondary' ? 'secondary' : 'primary',
    mode,
    orientation: value.orientation === 'horizontal' ? 'horizontal' : 'vertical',
    ratio: typeof value.ratio === 'number' && Number.isFinite(value.ratio)
      ? Math.max(0.08, Math.min(0.92, value.ratio))
      : 0.5,
    syncScroll: value.syncScroll === true,
    syncZoom: value.syncZoom === true,
    maximizedPane: value.maximizedPane === 'primary' || value.maximizedPane === 'secondary'
      ? value.maximizedPane
      : null,
    primaryViewSource: value.primaryViewSource === 'primary' || value.primaryViewSource === 'secondary'
      ? value.primaryViewSource
      : null,
  };
  return layout;
}

export function normalizeWorkspaceSnapshot(value: unknown): WorkspaceSnapshot | null {
  if (!isRecord(value) || !validString(value.id) || !validString(value.name)) return null;
  const layout = normalizeLayout(value.layout);
  if (!layout) return null;
  const documents: WorkspaceSnapshotDocument[] = Array.isArray(value.documents)
    ? value.documents.flatMap((document) => {
      if (!isRecord(document) || !validString(document.id)) return [];
      const kind = document.kind === 'pptx' || document.kind === 'note' ? document.kind : 'pdf';
      return [{
        id: document.id,
        title: validString(document.title) ? document.title : document.id,
        kind,
      }];
    })
    : [];
  const documentIds = new Set(documents.map((document) => document.id));
  for (const id of layout.openIds) {
    if (!documentIds.has(id)) documents.push({ id, title: id, kind: 'pdf' });
  }
  const views: WorkspaceSnapshotView[] = Array.isArray(value.views)
    ? value.views.flatMap((view) => {
      if (!isRecord(view) || !validString(view.documentId) || !isRecord(view.state)) return [];
      const pane = view.pane === 'primary' || view.pane === 'secondary' || view.pane === 'default'
        || (typeof view.pane === 'string' && view.pane.startsWith('floating:'))
        ? view.pane as WorkspacePaneSnapshot
        : 'default';
      return [{ documentId: view.documentId, pane, state: view.state }];
    })
    : [];
  const createdAt = typeof value.createdAt === 'number' && Number.isFinite(value.createdAt) ? value.createdAt : Date.now();
  const updatedAt = typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt) ? value.updatedAt : createdAt;
  return {
    id: value.id,
    name: value.name.trim().slice(0, 120) || 'مساحة عمل',
    createdAt,
    updatedAt,
    layout,
    documents,
    views,
  };
}

export function workspaceViewStorageKey(documentId: string, pane: WorkspacePaneSnapshot = 'default') {
  const baseKey = `${WORKSPACE_VIEW_PREFIX}${documentId}`;
  return pane === 'default' ? baseKey : `${baseKey}:pane:${pane}`;
}

export function captureWorkspaceSnapshot(
  documents: Array<{ id: string; title: string; kind: string }>,
  name: string,
  id: string,
  now = Date.now(),
  storage?: SnapshotStorage,
): WorkspaceSnapshot | null {
  const local = storageOrThrow(storage);
  const rawLayout = parseStoredJson(local, WORKSPACE_LAYOUT_STORAGE_KEY, 'مساحة العمل الحالية');
  const layout = normalizeLayout(rawLayout);
  if (!layout) return null;

  const ids = [...new Set([
    ...layout.openIds, layout.primaryId, ...(layout.secondaryId ? [layout.secondaryId] : []),
    ...(layout.floatingWindows ?? []).map((item) => item.docId),
  ])];
  const docs = new Map(documents.map((document) => [document.id, document]));
  const snapshotDocuments: WorkspaceSnapshotDocument[] = ids.map((documentId) => {
    const document = docs.get(documentId);
    const kind = document?.kind === 'pptx' || document?.kind === 'note' ? document.kind : 'pdf';
    return { id: documentId, title: document?.title ?? documentId, kind };
  });
  const views: WorkspaceSnapshotView[] = [];
  const readView = (documentId: string, pane: WorkspacePaneSnapshot) => {
    const key = workspaceViewStorageKey(documentId, pane);
    const state = parseStoredJson(local, key, 'حالة القراءة');
    if (isRecord(state)) views.push({ documentId, pane, state });
  };

  for (const documentId of ids) {
    const isSplitLayout = (layout.mode === 'split' || layout.mode === 'compare') && !!layout.secondaryId;
    if (isSplitLayout) {
      if (documentId === layout.primaryId) {
        const source = layout.primaryViewSource;
        if (source) {
          const sourceState = parseStoredJson(local, workspaceViewStorageKey(documentId, source), 'حالة القراءة');
          if (isRecord(sourceState)) views.push({ documentId, pane: 'primary', state: sourceState });
        }
        if (!views.some((view) => view.documentId === documentId && view.pane === 'primary')) readView(documentId, 'primary');
        if (!views.some((view) => view.documentId === documentId && view.pane === 'primary')) readView(documentId, 'default');
      }
      if (documentId === layout.secondaryId) {
        readView(documentId, 'secondary');
        if (!views.some((view) => view.documentId === documentId && view.pane === 'secondary')) readView(documentId, 'default');
      }
      if (documentId !== layout.primaryId && documentId !== layout.secondaryId
        && !(layout.floatingWindows ?? []).some((item) => item.docId === documentId)) readView(documentId, 'default');
    } else if ((layout.floatingWindows ?? []).some((item) => item.docId === documentId)) {
      if (documentId === layout.primaryId) readView(documentId, 'default');
    } else {
      readView(documentId, 'default');
    }
  }
  for (const floatingWindow of layout.floatingWindows ?? []) {
    readView(floatingWindow.docId, `floating:${floatingWindow.id}`);
  }

  return {
    id,
    name: name.trim().slice(0, 120) || 'مساحة عمل',
    createdAt: now,
    updatedAt: now,
    layout,
    documents: snapshotDocuments,
    views,
  };
}

function readManualList(storage: SnapshotStorage): WorkspaceSnapshot[] {
  const saved = parseStoredJson(storage, WORKSPACE_SNAPSHOTS_STORAGE_KEY, 'مساحات العمل');
  if (saved == null) return [];
  if (!isRecord(saved) || saved.version !== 1 || !Array.isArray(saved.items)) {
    throw new Error('بيانات مساحات العمل غير صالحة؛ لم يتم تعديلها.');
  }
  const items = saved.items.map(normalizeWorkspaceSnapshot);
  if (items.some((snapshot) => !snapshot)) throw new Error('إحدى مساحات العمل المحفوظة غير صالحة؛ لم يتم حذف أي بيانات.');
  return items as WorkspaceSnapshot[];
}

function writeManualList(items: WorkspaceSnapshot[], storage: SnapshotStorage) {
  try {
    storage.setItem(WORKSPACE_SNAPSHOTS_STORAGE_KEY, JSON.stringify({ version: 1, items }));
  } catch {
    throw new Error('تعذر حفظ مساحات العمل؛ تحقق من مساحة التخزين المحلية.');
  }
}

export function listManualWorkspaceSnapshots(storage?: SnapshotStorage): WorkspaceSnapshot[] {
  return readManualList(storageOrThrow(storage)).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveManualWorkspaceSnapshot(snapshot: WorkspaceSnapshot, storage?: SnapshotStorage) {
  const local = storageOrThrow(storage);
  const items = readManualList(local);
  if (items.length >= MAX_MANUAL_SNAPSHOTS) throw new Error(`وصلت إلى الحد الأقصى وهو ${MAX_MANUAL_SNAPSHOTS} مساحة عمل محفوظة.`);
  if (items.some((item) => item.id === snapshot.id)) throw new Error('معرّف مساحة العمل محفوظ بالفعل.');
  const normalized = normalizeWorkspaceSnapshot(snapshot);
  if (!normalized) throw new Error('بيانات مساحة العمل غير صالحة؛ لم يتم حفظها.');
  writeManualList([...items, normalized], local);
}

export function updateManualWorkspaceSnapshot(id: string, snapshot: WorkspaceSnapshot, storage?: SnapshotStorage) {
  const local = storageOrThrow(storage);
  const items = readManualList(local);
  if (!items.some((item) => item.id === id)) throw new Error('مساحة العمل غير موجودة.');
  const normalized = normalizeWorkspaceSnapshot(snapshot);
  if (!normalized) throw new Error('بيانات مساحة العمل غير صالحة؛ لم يتم تحديثها.');
  writeManualList(items.map((item) => item.id === id
    ? { ...normalized, id, createdAt: item.createdAt, updatedAt: Date.now() }
    : item), local);
}

export function renameManualWorkspaceSnapshot(id: string, name: string, storage?: SnapshotStorage) {
  const local = storageOrThrow(storage);
  const normalizedName = name.trim().slice(0, 120);
  if (!normalizedName) throw new Error('اسم مساحة العمل مطلوب.');
  const items = readManualList(local);
  if (!items.some((item) => item.id === id)) throw new Error('مساحة العمل غير موجودة.');
  writeManualList(items.map((item) => item.id === id ? { ...item, name: normalizedName, updatedAt: Date.now() } : item), local);
}

export function deleteManualWorkspaceSnapshot(id: string, storage?: SnapshotStorage) {
  const local = storageOrThrow(storage);
  const items = readManualList(local);
  if (!items.some((item) => item.id === id)) return;
  writeManualList(items.filter((item) => item.id !== id), local);
}

export function readWorkspaceSessionEnvelope(storage?: SnapshotStorage): WorkspaceSessionEnvelope {
  const saved = parseStoredJson(storageOrThrow(storage), WORKSPACE_SESSION_STORAGE_KEY, 'جلسة مساحة العمل');
  if (saved == null) return { version: 1, latest: null, deferred: null };
  if (!isRecord(saved) || saved.version !== 1) throw new Error('بيانات جلسة مساحة العمل غير صالحة؛ لم يتم تعديلها.');
  const latest = saved.latest == null ? null : normalizeWorkspaceSnapshot(saved.latest);
  if (saved.latest != null && !latest) throw new Error('لقطة الجلسة غير صالحة؛ لم يتم تعديلها.');
  let deferred: WorkspaceSessionEnvelope['deferred'] = null;
  if (saved.deferred != null) {
    if (!isRecord(saved.deferred) || !validString(saved.deferred.sessionId)) throw new Error('بيانات الجلسة المؤجلة غير صالحة.');
    const snapshot = normalizeWorkspaceSnapshot(saved.deferred.snapshot);
    if (!snapshot) throw new Error('لقطة الجلسة المؤجلة غير صالحة؛ لم يتم تعديلها.');
    deferred = { sessionId: saved.deferred.sessionId, snapshot };
  }
  return {
    version: 1,
    latest,
    deferred,
  };
}

function writeSessionEnvelope(envelope: WorkspaceSessionEnvelope, storage: SnapshotStorage) {
  try {
    storage.setItem(WORKSPACE_SESSION_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    throw new Error('تعذر حفظ جلسة مساحة العمل؛ تحقق من مساحة التخزين المحلية.');
  }
}

export function saveLatestWorkspaceSession(snapshot: WorkspaceSnapshot, sessionId: string, storage?: SnapshotStorage) {
  const local = storageOrThrow(storage);
  const current = readWorkspaceSessionEnvelope(local);
  const normalized = normalizeWorkspaceSnapshot(snapshot);
  if (!normalized) throw new Error('بيانات جلسة مساحة العمل غير صالحة؛ لم يتم حفظها.');
  writeSessionEnvelope({
    version: 1,
    latest: normalized,
    deferred: current.deferred?.sessionId === sessionId ? current.deferred : null,
  }, local);
}

export function deferWorkspaceSession(snapshot: WorkspaceSnapshot, sessionId: string, storage?: SnapshotStorage) {
  const local = storageOrThrow(storage);
  const normalized = normalizeWorkspaceSnapshot(snapshot);
  if (!normalized) throw new Error('بيانات الجلسة غير صالحة؛ لم يتم تأجيلها.');
  writeSessionEnvelope({ version: 1, latest: null, deferred: { sessionId, snapshot: normalized } }, local);
}

export function resolveWorkspaceSession(snapshot: WorkspaceSnapshot, storage?: SnapshotStorage) {
  const local = storageOrThrow(storage);
  const normalized = normalizeWorkspaceSnapshot(snapshot);
  if (!normalized) throw new Error('بيانات الجلسة غير صالحة؛ لم يتم استعادتها.');
  writeSessionEnvelope({ version: 1, latest: normalized, deferred: null }, local);
}

export function readDeferredWorkspaceSession(sessionId: string, storage?: SnapshotStorage) {
  const deferred = readWorkspaceSessionEnvelope(storage).deferred;
  return deferred?.sessionId === sessionId ? deferred.snapshot : null;
}

export function remapWorkspaceSnapshot(snapshot: WorkspaceSnapshot, options: {
  availableDocumentIds?: Set<string>;
  replacements?: Record<string, string>;
  documents?: Array<{ id: string; title: string; kind: string }>;
  updatedAt?: number;
} = {}): WorkspaceSnapshot {
  const replacements = options.replacements ?? {};
  const available = options.availableDocumentIds;
  const included = (id: string) => !available
    || available.has(id)
    || (Boolean(replacements[id]) && available.has(replacements[id]));
  const mappedId = (id: string) => replacements[id] ?? id;
  const includedOriginalIds = snapshot.documents.map((document) => document.id).filter(included);
  const openIds = snapshot.layout.openIds.filter((id) => included(id)).map(mappedId);
  const floatingWindows = (snapshot.layout.floatingWindows ?? [])
    .filter((item) => included(item.docId))
    .map((item) => ({ ...item, docId: mappedId(item.docId) }));
  for (const id of [
    snapshot.layout.primaryId, snapshot.layout.secondaryId,
    ...floatingWindows.map((item) => item.docId),
  ].filter(validString)) {
    if (included(id) && !openIds.includes(mappedId(id))) openIds.push(mappedId(id));
  }
  const primaryOriginal = included(snapshot.layout.primaryId)
    ? snapshot.layout.primaryId
    : snapshot.layout.openIds.find(included) ?? includedOriginalIds[0];
  if (!primaryOriginal) throw new Error('لا توجد ملفات محلية متاحة للاستعادة.');
  const primaryId = mappedId(primaryOriginal);
  const secondaryOriginal = snapshot.layout.secondaryId;
  const primaryWasAvailable = included(snapshot.layout.primaryId);
  const secondaryId = snapshot.layout.mode === 'floating'
    ? floatingWindows.find((item) => item.id === snapshot.layout.activeFloatingWindowId)?.docId
      ?? floatingWindows.slice().sort((a, b) => b.zIndex - a.zIndex)[0]?.docId
      ?? null
    : secondaryOriginal && included(secondaryOriginal)
    && (primaryWasAvailable || secondaryOriginal === snapshot.layout.primaryId)
    ? mappedId(secondaryOriginal)
    : null;
  const docMap = new Map((options.documents ?? []).map((document) => [document.id, document]));
  const documents = includedOriginalIds.map((oldId) => {
    const id = mappedId(oldId);
    const current = docMap.get(id);
    const saved = snapshot.documents.find((document) => document.id === oldId)!;
    const kind = current?.kind === 'pptx' || current?.kind === 'note' ? current.kind : current?.kind === 'pdf' ? 'pdf' : saved.kind;
    return { id, title: current?.title ?? saved.title, kind };
  }).filter((document, index, all) => all.findIndex((candidate) => candidate.id === document.id) === index);
  const layout: WorkspaceSnapshotLayout = {
    ...snapshot.layout,
    openIds: [...new Set(openIds)],
    primaryId,
    secondaryId,
    floatingWindows,
    activeFloatingWindowId: floatingWindows.some((item) => item.id === snapshot.layout.activeFloatingWindowId)
      ? snapshot.layout.activeFloatingWindowId
      : floatingWindows.slice().sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null,
    activePane: secondaryId ? snapshot.layout.activePane : 'primary',
    mode: snapshot.layout.mode === 'floating'
      ? floatingWindows.length ? 'floating' : 'single'
      : secondaryId ? snapshot.layout.mode : 'single',
    maximizedPane: secondaryId ? snapshot.layout.maximizedPane : null,
  };
  const views = snapshot.views.flatMap((view) => {
    if (!included(view.documentId)) return [];
    return [{
      ...view,
      documentId: mappedId(view.documentId),
      pane: layout.mode === 'single' && !view.pane.startsWith('floating:')
        ? 'default'
        : view.pane,
    }];
  });
  return {
    ...snapshot,
    updatedAt: options.updatedAt ?? snapshot.updatedAt,
    layout,
    documents,
    views,
  };
}

export function restoreWorkspaceSnapshot(snapshot: WorkspaceSnapshot, options: {
  availableDocumentIds?: Set<string>;
  replacements?: Record<string, string>;
  documents?: Array<{ id: string; title: string; kind: string }>;
  storage?: SnapshotStorage;
} = {}): { primaryId: string; layout: WorkspaceSnapshotLayout; snapshot: WorkspaceSnapshot } {
  const local = storageOrThrow(options.storage);
  const nextSnapshot = remapWorkspaceSnapshot(snapshot, options);
  const pending = new Map<string, string | null>();
  for (const view of nextSnapshot.views) {
    const pane = view.pane === 'default'
      ? 'default'
      : view.pane;
    pending.set(workspaceViewStorageKey(view.documentId, pane), JSON.stringify(view.state));
  }
  pending.set(WORKSPACE_LAYOUT_STORAGE_KEY, JSON.stringify(nextSnapshot.layout));
  const previous = new Map<string, string | null>();
  try {
    for (const [key, value] of pending) {
      previous.set(key, local.getItem(key));
      if (value == null) local.removeItem(key);
      else local.setItem(key, value);
    }
  } catch {
    for (const [key, value] of previous) {
      try {
        if (value == null) local.removeItem(key);
        else local.setItem(key, value);
      } catch {
        // Preserve the original explicit failure; any partial restore is reported below.
      }
    }
    throw new Error('تعذرت استعادة مساحة العمل محليًا؛ لم تُحذف الملفات أو التعليقات.');
  }
  return { primaryId: nextSnapshot.layout.primaryId, layout: nextSnapshot.layout, snapshot: nextSnapshot };
}
