export type WorkspaceLayer = 'page' | 'board';
export type WhiteboardOrientation = 'original' | 'portrait' | 'landscape';
export type WhiteboardDisplayMode = 'fit-page' | 'full-screen' | 'stretch';
export type ScrollAxis = 'vertical' | 'horizontal';
export type LayerFitMode = 'width' | 'page' | 'fill' | 'stretch' | null;

export interface LayerViewState {
  page: number;
  zoom: number;
  fit: LayerFitMode;
  scrollTop: number;
  scrollLeft: number;
  anchorPage?: number;
  anchorOffset?: number;
}

export type LayerViewMap = Partial<Record<WorkspaceLayer, LayerViewState>>;

export interface StoredDocumentView extends Partial<LayerViewState> {
  layer?: WorkspaceLayer;
  layerViews?: LayerViewMap;
}

export interface WhiteboardDisplaySettings {
  orientation: WhiteboardOrientation;
  displayMode: WhiteboardDisplayMode;
  scrollAxis: ScrollAxis;
}

export const DEFAULT_LAYER_VIEW: LayerViewState = {
  page: 1,
  zoom: 1,
  fit: null,
  scrollTop: 0,
  scrollLeft: 0,
};

export const DEFAULT_WHITEBOARD_DISPLAY: WhiteboardDisplaySettings = {
  orientation: 'original',
  displayMode: 'fit-page',
  scrollAxis: 'vertical',
};

export const WHITEBOARD_PAGE_SIZE = {
  portrait: { width: 595, height: 842 },
  landscape: { width: 842, height: 595 },
} as const;

export function whiteboardPageSize(
  orientation: WhiteboardOrientation,
  original: { width: number; height: number },
) {
  return orientation === 'original'
    ? { width: Math.max(1, original.width), height: Math.max(1, original.height) }
    : WHITEBOARD_PAGE_SIZE[orientation];
}

export const whiteboardDisplaySettingsKey = (docId: string) => `aew:whiteboard-display:${docId}`;
export const boardPageReferencesKey = (docId: string) => `aew:whiteboard-source-pages:${docId}`;

function finite(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function normalizeLayerView(value: unknown, fallback: LayerViewState = DEFAULT_LAYER_VIEW): LayerViewState {
  const input = value && typeof value === 'object' ? value as Partial<LayerViewState> : {};
  return {
    page: Math.max(1, Math.floor(finite(input.page, fallback.page))),
    zoom: Math.max(0.2, Math.min(4, finite(input.zoom, fallback.zoom))),
    fit: input.fit === 'width' || input.fit === 'page' || input.fit === 'fill' || input.fit === 'stretch'
      ? input.fit
      : input.fit === null ? null : fallback.fit,
    scrollTop: Math.max(0, finite(input.scrollTop, fallback.scrollTop)),
    scrollLeft: Math.max(0, finite(input.scrollLeft, fallback.scrollLeft)),
    ...(Number.isFinite(input.anchorPage) ? { anchorPage: Math.max(1, Math.floor(input.anchorPage!)) } : {}),
    ...(Number.isFinite(input.anchorOffset) ? { anchorOffset: Math.max(0, Math.min(1, input.anchorOffset!)) } : {}),
  };
}

export function layerViewFor(
  stored: StoredDocumentView,
  layer: WorkspaceLayer,
  fallback: LayerViewState = DEFAULT_LAYER_VIEW,
): LayerViewState {
  const specific = stored.layerViews?.[layer];
  if (specific) return normalizeLayerView(specific, fallback);
  if (stored.layer === layer) return normalizeLayerView(stored, fallback);
  return normalizeLayerView(fallback);
}

export function withLayerView(
  stored: StoredDocumentView,
  layer: WorkspaceLayer,
  value: LayerViewState,
): StoredDocumentView {
  const normalized = normalizeLayerView(value);
  const layerViews = { ...(stored.layerViews ?? {}), [layer]: normalized };
  return { ...stored, ...normalized, layer, layerViews };
}

export function normalizeWhiteboardDisplaySettings(value: unknown): WhiteboardDisplaySettings {
  const input = value && typeof value === 'object' ? value as Partial<WhiteboardDisplaySettings> : {};
  return {
    orientation: input.orientation === 'portrait' || input.orientation === 'landscape' ? input.orientation : 'original',
    displayMode: input.displayMode === 'full-screen' || input.displayMode === 'stretch' ? input.displayMode : 'fit-page',
    scrollAxis: input.scrollAxis === 'horizontal' ? 'horizontal' : 'vertical',
  };
}

export type BoardPageReferences = Record<string, number | null>;

export function normalizeBoardPageReferences(value: unknown, pdfPageCount: number): BoardPageReferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const maxPage = Math.max(0, Math.floor(pdfPageCount));
  const result: BoardPageReferences = {};
  for (const [key, raw] of Object.entries(value)) {
    const boardPage = Number(key);
    if (!Number.isInteger(boardPage) || boardPage < 1) continue;
    if (raw === null) { result[String(boardPage)] = null; continue; }
    if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= maxPage) {
      result[String(boardPage)] = raw;
    }
  }
  return result;
}

/** Unset references default to the same numbered source page; explicit null means unlinked. */
export function sourcePageForBoardPage(
  references: BoardPageReferences,
  boardPage: number,
  pdfPageCount: number,
): number | null {
  const key = String(Math.max(1, Math.floor(boardPage)));
  const sourcePage = Object.prototype.hasOwnProperty.call(references, key) ? references[key] : Number(key);
  return typeof sourcePage === 'number' && sourcePage >= 1 && sourcePage <= pdfPageCount ? sourcePage : null;
}

export function setBoardPageReference(
  references: BoardPageReferences,
  boardPage: number,
  sourcePage: number | null,
  pdfPageCount: number,
): BoardPageReferences {
  const page = Math.max(1, Math.floor(boardPage));
  const normalized = sourcePage === null || sourcePage === 0
    ? null
    : Number.isInteger(sourcePage) && sourcePage >= 1 && sourcePage <= pdfPageCount ? sourcePage : null;
  return { ...references, [String(page)]: normalized };
}

export function parsePageSelection(value: string, pageCount: number): number[] {
  const pages = new Set<number>();
  for (const token of value.split(/[,\s،;]+/).filter(Boolean)) {
    const page = Number(token);
    if (!Number.isInteger(page) || page < 1 || page > pageCount) return [];
    pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}
