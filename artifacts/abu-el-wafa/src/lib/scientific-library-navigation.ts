export const SCIENTIFIC_LIBRARY_SHORTCUT_KEY = 'aew:show-scientific-library-shortcut';
export const SCIENTIFIC_DIAGRAM_INSERT_PARAM = 'addScientificDiagram';
export type ScientificLibraryTarget = { pane: 'primary' | 'secondary'; documentId: string };

function safeDocumentLocation(location: string | null | undefined): string {
  if (!location || !location.startsWith('/document/') || location.startsWith('//') || location.includes('\\')) {
    return '/';
  }
  return location;
}

function validDocumentId(value: string | null | undefined): value is string {
  return !!value && value.length <= 128 && !value.includes('/') && !value.includes('\\');
}

export function scientificDocumentIdFromLocation(location: string): string | null {
  const path = location.split(/[?#]/, 1)[0] ?? '';
  const match = path.match(/^\/document\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    const documentId = decodeURIComponent(match[1] ?? '');
    return validDocumentId(documentId) ? documentId : null;
  } catch {
    return null;
  }
}

export function scientificLibraryHref(fromLocation: string, target?: ScientificLibraryTarget): string {
  const params = new URLSearchParams({ from: safeDocumentLocation(fromLocation) });
  if (target && validDocumentId(target.documentId)) {
    params.set('targetPane', target.pane);
    params.set('targetDocument', target.documentId);
  }
  return `/scientific-library?${params.toString()}`;
}

export function scientificLibraryReturnPath(libraryLocation: string): string {
  const queryStart = libraryLocation.indexOf('?');
  if (queryStart < 0) return '/';
  const params = new URLSearchParams(libraryLocation.slice(queryStart + 1).split('#', 1)[0]);
  return safeDocumentLocation(params.get('from'));
}

export function scientificLibraryTarget(libraryLocation: string): ScientificLibraryTarget | null {
  const queryStart = libraryLocation.indexOf('?');
  if (queryStart < 0) return null;
  const params = new URLSearchParams(libraryLocation.slice(queryStart + 1).split('#', 1)[0]);
  const pane = params.get('targetPane');
  const documentId = params.get('targetDocument');
  if ((pane !== 'primary' && pane !== 'secondary') || !validDocumentId(documentId)) return null;
  return { pane, documentId };
}

export function scientificLibraryActiveWorkspace(layout: unknown): {
  location: string;
  target: ScientificLibraryTarget;
} | null {
  if (!layout || typeof layout !== 'object' || Array.isArray(layout)) return null;
  const saved = layout as Record<string, unknown>;
  const hasOpenIds = Array.isArray(saved.openIds);
  const openIds = Array.isArray(saved.openIds)
    ? saved.openIds.filter((value): value is string => typeof value === 'string' && validDocumentId(value))
    : [];
  const primaryId = typeof saved.primaryId === 'string' && validDocumentId(saved.primaryId)
    ? saved.primaryId
    : openIds[0];
  const secondaryId = typeof saved.secondaryId === 'string' && validDocumentId(saved.secondaryId)
    ? saved.secondaryId
    : null;
  const pane = saved.activePane === 'secondary' && secondaryId ? 'secondary' : 'primary';
  const documentId = pane === 'secondary' ? secondaryId : primaryId;
  if (!documentId || (hasOpenIds && !openIds.includes(documentId))) return null;
  const routeDocumentId = primaryId ?? documentId;
  return {
    location: `/document/${encodeURIComponent(routeDocumentId)}`,
    target: { pane, documentId },
  };
}

export function scientificDiagramInsertHref(
  documentLocation: string,
  diagramId: string,
  target?: ScientificLibraryTarget | null,
): string {
  const safeLocation = safeDocumentLocation(documentLocation);
  if (safeLocation === '/') throw new Error('يجب فتح مستند قبل إدراج الرسم.');
  if (!diagramId || diagramId.length > 128) throw new Error('معرّف الرسم غير صالح.');

  const url = new URL(safeLocation, 'https://abu-el-wafa.local');
  url.searchParams.set(SCIENTIFIC_DIAGRAM_INSERT_PARAM, diagramId);
  if (target && validDocumentId(target.documentId)) {
    url.searchParams.set('insertTargetPane', target.pane);
    url.searchParams.set('insertTargetDocument', target.documentId);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function scientificDiagramInsertRequest(location: string): {
  documentId: string;
  targetDocumentId: string;
  targetPane: 'primary' | 'secondary';
  diagramId: string;
} | null {
  const queryStart = location.indexOf('?');
  if (queryStart < 0) return null;
  const path = location.slice(0, queryStart).split('#', 1)[0];
  const match = path.match(/^\/document\/([^/]+)\/?$/);
  if (!match) return null;

  const routeDocumentId = scientificDocumentIdFromLocation(path);
  if (!routeDocumentId) return null;

  const params = new URLSearchParams(location.slice(queryStart + 1).split('#', 1)[0]);
  const diagramId = params.get(SCIENTIFIC_DIAGRAM_INSERT_PARAM);
  if (!diagramId || diagramId.length > 128) return null;
  const targetPane = params.get('insertTargetPane');
  const targetDocumentId = params.get('insertTargetDocument');
  const hasExplicitTarget = targetPane != null || targetDocumentId != null;
  if (hasExplicitTarget
    && ((targetPane !== 'primary' && targetPane !== 'secondary') || !validDocumentId(targetDocumentId))) return null;
  const pane = targetPane === 'secondary' ? 'secondary' : 'primary';
  const documentId = hasExplicitTarget ? targetDocumentId! : routeDocumentId;
  return { documentId: routeDocumentId, targetDocumentId: documentId, targetPane: pane, diagramId };
}
