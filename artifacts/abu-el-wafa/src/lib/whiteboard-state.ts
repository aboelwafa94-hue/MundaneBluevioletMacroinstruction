export type WorkspaceLayer = 'page' | 'board';
export type WhiteboardOrientation = 'original' | 'portrait' | 'landscape';
export type WhiteboardDisplayMode = 'fit-width' | 'fit-page' | 'full-screen' | 'stretch';
export type WhiteboardPaperSize = 'original' | 'a4' | 'a3';
export type WhiteboardTemplate = 'blank' | 'ruled' | 'grid' | 'split-halves' | 'columns-three' | 'thirds' | 'margin';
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
  paperSize: WhiteboardPaperSize;
  template: WhiteboardTemplate;
}

export interface WhiteboardPageAppearance {
  orientation: WhiteboardOrientation;
  paperSize: WhiteboardPaperSize;
  template: WhiteboardTemplate;
  background: 'light' | 'dark' | 'custom';
  customColor: string;
  lineSpacing: number;
  lineColor: string;
}

export interface WhiteboardPageInfo {
  width: number;
  height: number;
  appearance?: Partial<WhiteboardPageAppearance>;
}

export interface WhiteboardPageState {
  version: 1;
  pages: WhiteboardPageInfo[];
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
  displayMode: 'fit-width',
  scrollAxis: 'vertical',
  paperSize: 'original',
  template: 'blank',
};

export const WHITEBOARD_PAPER_SIZE = {
  a4: { width: 595, height: 842 },
  a3: { width: 842, height: 1191 },
} as const;

export const WHITEBOARD_TEMPLATE_OPTIONS: Array<{ value: WhiteboardTemplate; ar: string; en: string }> = [
  { value: 'blank', ar: 'فارغة', en: 'Blank' },
  { value: 'ruled', ar: 'مسطرة', en: 'Ruled' },
  { value: 'grid', ar: 'مربعات', en: 'Grid' },
  { value: 'split-halves', ar: 'نصفان', en: 'Two halves' },
  { value: 'columns-three', ar: 'ثلاثة أعمدة', en: 'Three columns' },
  { value: 'thirds', ar: 'ثلث وثلثان', en: 'One-third / two-thirds' },
  { value: 'margin', ar: 'هامش جانبي', en: 'Side margin' },
];

export const WHITEBOARD_PAPER_SIZE_OPTIONS: Array<{ value: WhiteboardPaperSize; ar: string; en: string }> = [
  { value: 'original', ar: 'أبعاد الملف الحالية', en: 'Current dimensions' },
  { value: 'a4', ar: 'A4', en: 'A4' },
  { value: 'a3', ar: 'A3', en: 'A3' },
];

export const WHITEBOARD_PAGE_SIZE = {
  portrait: { width: 595, height: 842 },
  landscape: { width: 842, height: 595 },
} as const;

export function whiteboardPageSize(
  orientation: WhiteboardOrientation,
  original: { width: number; height: number },
  paperSize: WhiteboardPaperSize = 'a4',
) {
  const source = {
    width: Math.max(1, original.width),
    height: Math.max(1, original.height),
  };
  const size = paperSize === 'a3' ? WHITEBOARD_PAPER_SIZE.a3
    : paperSize === 'a4' ? WHITEBOARD_PAPER_SIZE.a4
      : source;
  const wantsLandscape = orientation === 'landscape'
    || (orientation === 'original' && size.width > size.height);
  const isLandscape = size.width > size.height;
  if (wantsLandscape === isLandscape) return { ...size };
  return { width: size.height, height: size.width };
}

/** X positions measured from the physical left edge; Arabic inline-start is the right edge. */
export function whiteboardTemplateDividerPositions(template: WhiteboardTemplate): number[] {
  if (template === 'split-halves') return [0.5];
  if (template === 'columns-three') return [1 / 3, 2 / 3];
  if (template === 'thirds') return [2 / 3];
  if (template === 'margin') return [0.86];
  return [];
}

export const whiteboardDisplaySettingsKey = (docId: string) => `aew:whiteboard-display:${docId}`;
export const boardPageReferencesKey = (docId: string) => `aew:whiteboard-source-pages:${docId}`;
export const whiteboardPageStateKey = (docId: string) => `aew:whiteboard-pages:${docId}`;
export const whiteboardPhotoLibraryKey = 'aew:whiteboard-photo-library';
export const whiteboardTemplateLibraryKey = 'aew:whiteboard-template-library';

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
  const input = value && typeof value === 'object' ? value as Partial<WhiteboardDisplaySettings> & { ruled?: unknown } : {};
  const paperSize = input.paperSize === 'original' || input.paperSize === 'a4' || input.paperSize === 'a3'
    ? input.paperSize : fallback.paperSize;
  const requestedOrientation = input.orientation === 'original' || input.orientation === 'portrait' || input.orientation === 'landscape'
    ? input.orientation : fallback.orientation;
  return {
    orientation: paperSize !== 'original' && requestedOrientation === 'original' ? 'portrait' : requestedOrientation,
    displayMode: input.displayMode === 'fit-width' || input.displayMode === 'full-screen'
      || input.displayMode === 'stretch' || input.displayMode === 'fit-page'
      ? input.displayMode : fallback.displayMode,
    scrollAxis: input.scrollAxis === 'horizontal' || input.scrollAxis === 'vertical' ? input.scrollAxis : fallback.scrollAxis,
    paperSize,
    template: isWhiteboardTemplate(input.template)
      ? input.template
      : input.ruled === true ? 'ruled' : fallback.template,
  };
}

export function isWhiteboardTemplate(value: unknown): value is WhiteboardTemplate {
  return value === 'blank' || value === 'ruled' || value === 'grid' || value === 'split-halves'
    || value === 'columns-three' || value === 'thirds' || value === 'margin';
}

export function normalizeWhiteboardDisplayOverrides(value: unknown): Partial<WhiteboardDisplaySettings> {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const versioned = raw.version === 2 && raw.overrides && typeof raw.overrides === 'object'
    ? raw.overrides as Record<string, unknown>
    : raw;
  const result: Partial<WhiteboardDisplaySettings> = {
    ...(versioned.orientation === 'original' || versioned.orientation === 'portrait' || versioned.orientation === 'landscape'
      ? { orientation: versioned.orientation } : {}),
    ...(versioned.displayMode === 'fit-width' || versioned.displayMode === 'fit-page'
      || versioned.displayMode === 'full-screen' || versioned.displayMode === 'stretch'
      ? { displayMode: versioned.displayMode } : {}),
    ...(versioned.scrollAxis === 'vertical' || versioned.scrollAxis === 'horizontal'
      ? { scrollAxis: versioned.scrollAxis } : {}),
    ...(versioned.paperSize === 'original' || versioned.paperSize === 'a4' || versioned.paperSize === 'a3'
      ? { paperSize: versioned.paperSize } : {}),
    ...(isWhiteboardTemplate(versioned.template)
      ? { template: versioned.template }
      : typeof versioned.ruled === 'boolean' && (versioned.ruled || raw.version === 2)
        ? { template: versioned.ruled ? 'ruled' : 'blank' } : {}),
  };
  // Older versions wrote defaults for every opened file, even when untouched.
  // Drop those legacy defaults so the new app-wide defaults can take effect.
  if (raw.version !== 2) {
    if (result.orientation === 'original') delete result.orientation;
    if (result.displayMode === 'fit-page') delete result.displayMode;
    if (result.scrollAxis === 'vertical') delete result.scrollAxis;
    if (result.paperSize === 'original') delete result.paperSize;
    if (result.template === 'blank') delete result.template;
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
  const display = patchWhiteboardDisplayOverrides(next, patch, defaults as WhiteboardDisplaySettings);
  for (const key of ['orientation', 'displayMode', 'scrollAxis', 'paperSize', 'template'] as const) delete next[key];
  Object.assign(next, display);
  for (const key of ['background', 'customColor', 'lineSpacing', 'lineColor'] as const) {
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

/** Unset and explicit-null references are both unlinked until the user chooses a source page. */
export function sourcePageForBoardPage(
  references: BoardPageReferences,
  boardPage: number,
  pdfPageCount: number,
): number | null {
  const key = String(Math.max(1, Math.floor(boardPage)));
  const sourcePage = Object.prototype.hasOwnProperty.call(references, key) ? references[key] : null;
  return typeof sourcePage === 'number' && sourcePage >= 1 && sourcePage <= pdfPageCount ? sourcePage : null;
}

export function normalizeWhiteboardPageState(
  value: unknown,
  fallbackPageCount = 1,
  legacyPageNumbers: number[] = [],
  fallbackSizes: Array<{ width: number; height: number } | null> = [],
): WhiteboardPageState {
  const input = value && typeof value === 'object' ? value as Partial<WhiteboardPageState> : {};
  const storedPages = Array.isArray(input.pages) ? input.pages : [];
  const validLegacyPages = legacyPageNumbers.filter((page) => Number.isInteger(page) && page > 0);
  const count = Math.max(1, Math.floor(fallbackPageCount), ...validLegacyPages);
  const pages = Array.from({ length: Math.max(count, storedPages.length) }, (_, index) => {
    const candidate = storedPages[index] && typeof storedPages[index] === 'object'
      ? storedPages[index] as Partial<WhiteboardPageInfo>
      : {};
    const fallback = fallbackSizes[index];
    const width = finite(candidate.width, fallback?.width ?? WHITEBOARD_PAGE_SIZE.portrait.width);
    const height = finite(candidate.height, fallback?.height ?? WHITEBOARD_PAGE_SIZE.portrait.height);
    const appearance = candidate.appearance && typeof candidate.appearance === 'object'
      ? candidate.appearance as Partial<WhiteboardPageAppearance>
      : undefined;
    return {
      width: Math.max(1, width),
      height: Math.max(1, height),
      ...(appearance ? { appearance: normalizeWhiteboardPageAppearance(appearance) } : {}),
    };
  });
  return { version: 1, pages };
}

export function normalizeWhiteboardPageAppearance(value: unknown): Partial<WhiteboardPageAppearance> {
  const input = value && typeof value === 'object' ? value as Partial<WhiteboardPageAppearance> : {};
  return {
    ...(input.orientation === 'original' || input.orientation === 'portrait' || input.orientation === 'landscape'
      ? { orientation: input.orientation } : {}),
    ...(input.paperSize === 'original' || input.paperSize === 'a4' || input.paperSize === 'a3'
      ? { paperSize: input.paperSize } : {}),
    ...(isWhiteboardTemplate(input.template) ? { template: input.template } : {}),
    ...(input.background === 'light' || input.background === 'dark' || input.background === 'custom'
      ? { background: input.background } : {}),
    ...(typeof input.customColor === 'string' && /^#[0-9a-f]{6}$/i.test(input.customColor)
      ? { customColor: input.customColor } : {}),
    ...(typeof input.lineSpacing === 'number' && Number.isFinite(input.lineSpacing)
      ? { lineSpacing: Math.max(12, Math.min(72, Math.round(input.lineSpacing))) } : {}),
    ...(typeof input.lineColor === 'string' && /^#[0-9a-f]{6}$/i.test(input.lineColor)
      ? { lineColor: input.lineColor } : {}),
  };
}

export function resolveWhiteboardPageAppearance(
  defaults: WhiteboardPageAppearance,
  page: WhiteboardPageInfo | undefined,
): WhiteboardPageAppearance {
  return { ...defaults, ...normalizeWhiteboardPageAppearance(page?.appearance) };
}

export function normalizeWhiteboardImagePlacement(value: unknown): 'behind' | 'front' {
  return value === 'front' ? 'front' : 'behind';
}

export interface WhiteboardPhotoAsset {
  id: string;
  name: string;
  blobKey: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface WhiteboardSavedTemplate {
  id: string;
  name: string;
  appearance: WhiteboardPageAppearance;
  createdAt: number;
}

export function normalizeWhiteboardPhotoLibrary(value: unknown): WhiteboardPhotoAsset[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const asset = item as Partial<WhiteboardPhotoAsset>;
    if (typeof asset.id !== 'string' || !asset.id || typeof asset.blobKey !== 'string' || !asset.blobKey) return [];
    return [{
      id: asset.id,
      name: typeof asset.name === 'string' ? asset.name.slice(0, 180) : 'صورة',
      blobKey: asset.blobKey,
      width: Math.max(1, finite(asset.width, 1)),
      height: Math.max(1, finite(asset.height, 1)),
      createdAt: Math.max(0, finite(asset.createdAt, 0)),
    }];
  });
}

export function normalizeWhiteboardTemplateLibrary(value: unknown): WhiteboardSavedTemplate[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const template = item as Partial<WhiteboardSavedTemplate>;
    if (typeof template.id !== 'string' || !template.id || typeof template.name !== 'string' || !template.name.trim()) return [];
    const appearance = normalizeWhiteboardPageAppearance(template.appearance);
    return [{
      id: template.id,
      name: template.name.trim().slice(0, 80),
      appearance: {
        orientation: appearance.orientation ?? 'original',
        paperSize: appearance.paperSize ?? 'original',
        template: appearance.template ?? 'blank',
        background: appearance.background ?? 'light',
        customColor: appearance.customColor ?? '#ffffff',
        lineSpacing: appearance.lineSpacing ?? 32,
        lineColor: appearance.lineColor ?? '#c4d5df',
      },
      createdAt: Math.max(0, finite(template.createdAt, 0)),
    }];
  });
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
