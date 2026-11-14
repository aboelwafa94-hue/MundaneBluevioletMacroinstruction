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

export interface WhiteboardFileSettingsOverrides extends Partial<WhiteboardDisplaySettings> {
  background?: 'light' | 'dark' | 'custom';
  customColor?: string;
  ruled?: boolean;
  lineSpacing?: number;
  lineColor?: string;
  scroll?: { preset?: 'slow' | 'normal' | 'fast' | 'turbo'; sensitivity?: number };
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
  displayMode: 'full-screen',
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

export function normalizeWhiteboardDisplaySettings(
  value: unknown,
  fallback: WhiteboardDisplaySettings = DEFAULT_WHITEBOARD_DISPLAY,
): WhiteboardDisplaySettings {
  const input = value && typeof value === 'object' ? value as Partial<WhiteboardDisplaySettings> : {};
  return {
    orientation: input.orientation === 'original' || input.orientation === 'portrait' || input.orientation === 'landscape'
      ? input.orientation : fallback.orientation,
    displayMode: input.displayMode === 'full-screen' || input.displayMode === 'stretch' || input.displayMode === 'fit-page'
      ? input.displayMode : fallback.displayMode,
    scrollAxis: input.scrollAxis === 'horizontal' || input.scrollAxis === 'vertical' ? input.scrollAxis : fallback.scrollAxis,
  };
}

export function normalizeWhiteboardDisplayOverrides(value: unknown): Partial<WhiteboardDisplaySettings> {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const versioned = raw.version === 2 && raw.overrides && typeof raw.overrides === 'object'
    ? raw.overrides as Partial<WhiteboardDisplaySettings>
    : raw as Partial<WhiteboardDisplaySettings>;
  const result: Partial<WhiteboardDisplaySettings> = {
    ...(versioned.orientation === 'original' || versioned.orientation === 'portrait' || versioned.orientation === 'landscape'
      ? { orientation: versioned.orientation } : {}),
    ...(versioned.displayMode === 'fit-page' || versioned.displayMode === 'full-screen' || versioned.displayMode === 'stretch'
      ? { displayMode: versioned.displayMode } : {}),
    ...(versioned.scrollAxis === 'vertical' || versioned.scrollAxis === 'horizontal'
      ? { scrollAxis: versioned.scrollAxis } : {}),
  };
  // Older versions wrote defaults for every opened file, even when untouched.
  // Drop those legacy defaults so the new app-wide defaults can take effect.
  if (raw.version !== 2) {
    if (result.orientation === 'original') delete result.orientation;
    if (result.displayMode === 'fit-page') delete result.displayMode;
    if (result.scrollAxis === 'vertical') delete result.scrollAxis;
  }
  return result;
}

export function normalizeWhiteboardFileSettingsOverrides(value: unknown): WhiteboardFileSettingsOverrides {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const source = raw.version === 2 && raw.overrides && typeof raw.overrides === 'object'
    ? raw.overrides as Record<string, unknown>
    : raw;
  const display = normalizeWhiteboardDisplayOverrides(raw.version === 2 ? value : source);
  const scroll = source.scroll && typeof source.scroll === 'object'
    ? source.scroll as Record<string, unknown>
    : {};
  return {
    ...display,
    ...(source.background === 'light' || source.background === 'dark' || source.background === 'custom'
      ? { background: source.background } : {}),
    ...(typeof source.customColor === 'string' && /^#[0-9a-f]{6}$/i.test(source.customColor)
      ? { customColor: source.customColor } : {}),
    ...(typeof source.ruled === 'boolean' ? { ruled: source.ruled } : {}),
    ...(typeof source.lineSpacing === 'number' && Number.isFinite(source.lineSpacing)
      ? { lineSpacing: Math.max(12, Math.min(72, Math.round(source.lineSpacing))) } : {}),
    ...(typeof source.lineColor === 'string' && /^#[0-9a-f]{6}$/i.test(source.lineColor)
      ? { lineColor: source.lineColor } : {}),
    ...(scroll.preset === 'slow' || scroll.preset === 'normal' || scroll.preset === 'fast' || scroll.preset === 'turbo'
      || (typeof scroll.sensitivity === 'number' && Number.isFinite(scroll.sensitivity))
      ? { scroll: {
          ...(scroll.preset === 'slow' || scroll.preset === 'normal' || scroll.preset === 'fast' || scroll.preset === 'turbo'
            ? { preset: scroll.preset } : {}),
          ...(typeof scroll.sensitivity === 'number' && Number.isFinite(scroll.sensitivity)
            ? { sensitivity: Math.max(50, Math.min(200, Math.round(scroll.sensitivity))) } : {}),
        } }
      : {}),
  };
}

export function resolveWhiteboardDisplaySettings(
  defaults: WhiteboardDisplaySettings,
  overrides: unknown,
): WhiteboardDisplaySettings {
  return normalizeWhiteboardDisplaySettings({
    ...defaults,
    ...normalizeWhiteboardDisplayOverrides(overrides),
  });
}

export function patchWhiteboardDisplayOverrides(
  current: unknown,
  patch: Partial<WhiteboardDisplaySettings>,
  defaults: WhiteboardDisplaySettings,
): Partial<WhiteboardDisplaySettings> {
  const next = normalizeWhiteboardDisplayOverrides({ version: 2, overrides: current });
  for (const key of Object.keys(patch) as Array<keyof WhiteboardDisplaySettings>) {
    const value = patch[key];
    if (value === undefined) continue;
    if (value === defaults[key]) delete next[key];
    else Object.assign(next, { [key]: value });
  }
  return next;
}

export function patchWhiteboardFileSettingsOverrides(
  current: unknown,
  patch: Partial<WhiteboardFileSettingsOverrides>,
  defaults: WhiteboardFileSettingsOverrides,
): WhiteboardFileSettingsOverrides {
  const next = normalizeWhiteboardFileSettingsOverrides({ version: 2, overrides: current });
  Object.assign(next, patchWhiteboardDisplayOverrides(next, patch, defaults as WhiteboardDisplaySettings));
  for (const key of ['background', 'customColor', 'ruled', 'lineSpacing', 'lineColor'] as const) {
    const value = patch[key];
    if (value === undefined) continue;
    if (value === defaults[key]) delete next[key];
    else Object.assign(next, { [key]: value });
  }
  if (patch.scroll) {
    const scroll = { ...(next.scroll ?? {}) };
    for (const key of ['preset', 'sensitivity'] as const) {
      const value = patch.scroll[key];
      if (value === undefined) continue;
      if (value === defaults.scroll?.[key]) delete scroll[key];
      else Object.assign(scroll, { [key]: value });
    }
    if (Object.keys(scroll).length) next.scroll = scroll;
    else delete next.scroll;
  }
  return next;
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
