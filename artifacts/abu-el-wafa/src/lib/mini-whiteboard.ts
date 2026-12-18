import { uid } from '@/lib/db';

export const MINI_WHITEBOARD_STATE_VERSION = 1;
export const MINI_WHITEBOARD_MIN_HEIGHT = 24;
export const MINI_WHITEBOARD_INITIAL_MIN_HEIGHT = 72;
export const MINI_WHITEBOARD_COLLAPSED_HEIGHT = 20;
export const MINI_WHITEBOARD_COLLAPSED_HANDLE_HEIGHT_PX = 44;
export const MINI_WHITEBOARD_MAX_HEIGHT = 4096;
export const MINI_WHITEBOARD_DRAG_THRESHOLD_PX = 8;
export type MiniWhiteboardTemplate = 'blank' | 'ruled' | 'grid' | 'dot-grid';
export type MiniWhiteboardImageFit = 'cover' | 'contain' | 'fill' | 'original';

export interface MiniWhiteboardExtension {
  id: string;
  page: number;
  /** PDF page-space Y coordinate, before zoom or display rotation. */
  anchorY: number;
  /** Optional normalized display-space anchor, retained across page rotation. */
  anchorRatio?: number;
  height: number;
  template: MiniWhiteboardTemplate;
  backgroundColor: string;
  lineColor: string;
  lineSpacing: number;
  lineOpacity: number;
  backgroundAssetId?: string;
  backgroundImageDataUrl?: string;
  backgroundImageFit?: MiniWhiteboardImageFit;
  watermarkText?: string;
  collapsed?: boolean;
  order: number;
}

export interface MiniWhiteboardTemplatePreset {
  id: string;
  name: string;
  template: MiniWhiteboardTemplate;
  backgroundColor: string;
  lineColor: string;
  lineSpacing: number;
  lineOpacity: number;
  backgroundAssetId?: string;
  backgroundImageDataUrl?: string;
  backgroundImageFit?: MiniWhiteboardImageFit;
  watermarkText?: string;
  isDefault?: boolean;
  createdAt: number;
}

export interface MiniWhiteboardDocumentState {
  version: typeof MINI_WHITEBOARD_STATE_VERSION;
  extensions: MiniWhiteboardExtension[];
}

export interface MiniWhiteboardPageSegment {
  sourceTop: number;
  sourceBottom: number;
  displayTop: number;
}

export interface MiniWhiteboardPageFlow {
  segments: MiniWhiteboardPageSegment[];
  extensions: Array<MiniWhiteboardExtension & { displayTop: number; displayHeight: number }>;
  height: number;
}

export const MINI_WHITEBOARD_DEFAULTS = {
  template: 'blank' as const,
  backgroundColor: '#ffffff',
  lineColor: '#a9c9c8',
  lineSpacing: 28,
  lineOpacity: 46,
  backgroundImageFit: 'cover' as const,
};

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function safeColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
}

export function normalizeMiniWhiteboardExtension(value: unknown, index = 0): MiniWhiteboardExtension | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Partial<MiniWhiteboardExtension>;
  if (typeof input.id !== 'string' || !input.id || !Number.isInteger(input.page) || input.page! < 1) return null;
  const template: MiniWhiteboardTemplate = input.template === 'ruled' || input.template === 'grid' || input.template === 'dot-grid'
    ? input.template : 'blank';
  const backgroundImageFit: MiniWhiteboardImageFit = input.backgroundImageFit === 'contain'
    || input.backgroundImageFit === 'fill'
    || input.backgroundImageFit === 'original'
    ? input.backgroundImageFit : 'cover';
  return {
    id: input.id.slice(0, 120),
    page: input.page!,
    anchorY: Math.max(0, finite(input.anchorY, 0)),
    ...(Number.isFinite(input.anchorRatio)
      ? { anchorRatio: Math.max(0, Math.min(1, finite(input.anchorRatio, 0))) } : {}),
    height: Math.max(MINI_WHITEBOARD_MIN_HEIGHT, Math.min(MINI_WHITEBOARD_MAX_HEIGHT, finite(input.height, 240))),
    template,
    backgroundColor: safeColor(input.backgroundColor, MINI_WHITEBOARD_DEFAULTS.backgroundColor),
    lineColor: safeColor(input.lineColor, MINI_WHITEBOARD_DEFAULTS.lineColor),
    lineSpacing: Math.max(12, Math.min(96, finite(input.lineSpacing, MINI_WHITEBOARD_DEFAULTS.lineSpacing))),
    lineOpacity: Math.max(0, Math.min(100, finite(input.lineOpacity, MINI_WHITEBOARD_DEFAULTS.lineOpacity))),
    ...(typeof input.backgroundAssetId === 'string' && input.backgroundAssetId ? { backgroundAssetId: input.backgroundAssetId.slice(0, 160) } : {}),
    ...(typeof input.backgroundImageDataUrl === 'string'
      && /^data:image\/(?:png|jpeg|webp);base64,/i.test(input.backgroundImageDataUrl)
      && input.backgroundImageDataUrl.length <= 2_800_000
      ? { backgroundImageDataUrl: input.backgroundImageDataUrl } : {}),
    backgroundImageFit,
    ...(typeof input.watermarkText === 'string' && input.watermarkText.trim()
      ? { watermarkText: input.watermarkText.trim().slice(0, 80) } : {}),
    ...(input.collapsed === true ? { collapsed: true } : {}),
    order: Math.max(0, Math.floor(finite(input.order, index))),
  };
}

export function normalizeMiniWhiteboardDocumentState(value: unknown): MiniWhiteboardDocumentState {
  const input = value && typeof value === 'object' ? value as Partial<MiniWhiteboardDocumentState> : {};
  const extensions = Array.isArray(input.extensions)
    ? input.extensions.map((extension, index) => normalizeMiniWhiteboardExtension(extension, index))
      .filter((extension): extension is MiniWhiteboardExtension => extension !== null)
    : [];
  const seen = new Set<string>();
  return {
    version: MINI_WHITEBOARD_STATE_VERSION,
    extensions: extensions.filter((extension) => {
      if (seen.has(extension.id)) return false;
      seen.add(extension.id);
      return true;
    }),
  };
}

export function createMiniWhiteboardExtension(input: {
  page: number;
  anchorY: number;
  height: number;
  anchorRatio?: number;
  order: number;
  preset?: Partial<MiniWhiteboardTemplatePreset>;
  id?: string;
}): MiniWhiteboardExtension {
  return normalizeMiniWhiteboardExtension({
    ...MINI_WHITEBOARD_DEFAULTS,
    ...input.preset,
    id: input.id ?? `mini-board-${uid()}`,
    page: input.page,
    anchorY: input.anchorY,
    ...(input.anchorRatio == null ? {} : { anchorRatio: input.anchorRatio }),
    height: input.height,
    order: input.order,
  })!;
}

export function resizeMiniWhiteboardExtension(
  extension: MiniWhiteboardExtension,
  requestedHeight: number,
): MiniWhiteboardExtension {
  const height = finite(requestedHeight, extension.height);
  if (height < MINI_WHITEBOARD_MIN_HEIGHT) return { ...extension, collapsed: true };
  const { collapsed: _collapsed, ...expanded } = extension;
  return {
    ...expanded,
    height: Math.max(MINI_WHITEBOARD_MIN_HEIGHT, Math.min(MINI_WHITEBOARD_MAX_HEIGHT, Math.round(height))),
  };
}

export function miniWhiteboardResizeScrollTop(
  startingScrollTop: number,
  startingBoardTop: number | null,
  currentBoardTop: number | null,
): number {
  const start = Math.max(0, finite(startingScrollTop, 0));
  if (startingBoardTop == null || currentBoardTop == null
    || !Number.isFinite(startingBoardTop) || !Number.isFinite(currentBoardTop)) return start;
  return Math.max(0, start + currentBoardTop - startingBoardTop);
}

export function miniWhiteboardPageFlow(
  pageHeight: number,
  extensions: MiniWhiteboardExtension[],
  collapsedHeight = MINI_WHITEBOARD_COLLAPSED_HEIGHT,
): MiniWhiteboardPageFlow {
  const safeHeight = Math.max(1, finite(pageHeight, 1));
  const ordered = extensions
    .map((extension, index) => normalizeMiniWhiteboardExtension(extension, index))
    .filter((extension): extension is MiniWhiteboardExtension => extension !== null)
    .map((extension) => ({
      ...extension,
      anchorY: extension.anchorRatio == null
        ? Math.min(safeHeight, extension.anchorY)
        : extension.anchorRatio * safeHeight,
    }))
    .sort((left, right) => left.anchorY - right.anchorY || left.order - right.order);
  const segments: MiniWhiteboardPageSegment[] = [];
  const placedExtensions: MiniWhiteboardPageFlow['extensions'] = [];
  let sourceCursor = 0;
  let displayCursor = 0;
  for (const extension of ordered) {
    if (extension.anchorY > sourceCursor) {
      const length = extension.anchorY - sourceCursor;
      segments.push({ sourceTop: sourceCursor, sourceBottom: extension.anchorY, displayTop: displayCursor });
      displayCursor += length;
      sourceCursor = extension.anchorY;
    }
    const displayHeight = extension.collapsed
      ? Math.max(1, finite(collapsedHeight, MINI_WHITEBOARD_COLLAPSED_HEIGHT))
      : extension.height;
    placedExtensions.push({ ...extension, displayTop: displayCursor, displayHeight });
    displayCursor += displayHeight;
  }
  if (sourceCursor < safeHeight) {
    segments.push({ sourceTop: sourceCursor, sourceBottom: safeHeight, displayTop: displayCursor });
    displayCursor += safeHeight - sourceCursor;
  }
  return { segments, extensions: placedExtensions, height: displayCursor };
}

export function miniWhiteboardYAfterInsertion(sourceY: number, flow: MiniWhiteboardPageFlow): number {
  let offset = 0;
  for (const extension of flow.extensions) {
    if (sourceY >= extension.anchorY) offset += extension.displayHeight;
  }
  return sourceY + offset;
}

/** Maps a display-space point back to its source PDF page coordinate. */
export function miniWhiteboardSourceYAtDisplayY(displayY: number, flow: MiniWhiteboardPageFlow): number {
  const y = Math.max(0, Math.min(flow.height, finite(displayY, 0)));
  for (const segment of flow.segments) {
    const displayBottom = segment.displayTop + segment.sourceBottom - segment.sourceTop;
    if (y >= segment.displayTop && y <= displayBottom) {
      return segment.sourceTop + y - segment.displayTop;
    }
  }
  const extension = flow.extensions.find((item) => y >= item.displayTop && y <= item.displayTop + item.displayHeight);
  if (extension) return extension.anchorY;
  const nearest = flow.extensions.reduce<{ distance: number; anchorY: number } | null>((best, item) => {
    const distance = Math.min(Math.abs(y - item.displayTop), Math.abs(y - item.displayTop - item.displayHeight));
    return !best || distance < best.distance ? { distance, anchorY: item.anchorY } : best;
  }, null);
  return nearest?.anchorY ?? Math.min(y, flow.segments.at(-1)?.sourceBottom ?? y);
}

/** Only a deliberate drag creates a space; a tap is ignored. */
export function resolveMiniWhiteboardPlacement(input: {
  anchorY: number;
  startY: number;
  endY: number;
  pageHeight: number;
  zoom: number;
}): { anchorRatio: number; height: number } | null {
  const pageHeight = Math.max(1, finite(input.pageHeight, 1));
  const zoom = Math.max(0.1, finite(input.zoom, 1));
  const startY = finite(input.startY, 0);
  const dragDistance = Math.abs(finite(input.endY, startY) - startY);
  if (dragDistance <= MINI_WHITEBOARD_DRAG_THRESHOLD_PX / zoom) return null;
  return {
    anchorRatio: Math.max(0, Math.min(1, finite(input.anchorY, 0) / pageHeight)),
    height: Math.max(MINI_WHITEBOARD_INITIAL_MIN_HEIGHT, Math.min(MINI_WHITEBOARD_MAX_HEIGHT, dragDistance)),
  };
}

export function normalizeMiniWhiteboardTemplateLibrary(value: unknown): MiniWhiteboardTemplatePreset[] {
  if (!Array.isArray(value)) return [];
  const presets: MiniWhiteboardTemplatePreset[] = [];
  for (const [index, raw] of value.entries()) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<MiniWhiteboardTemplatePreset>;
    if (typeof item.id !== 'string' || typeof item.name !== 'string' || !item.name.trim()) continue;
    const normalized = normalizeMiniWhiteboardExtension({
      ...item,
      id: item.id,
      page: 1,
      anchorY: 0,
      height: MINI_WHITEBOARD_INITIAL_MIN_HEIGHT,
      order: index,
    }, index);
    if (!normalized) continue;
    presets.push({
      id: normalized.id,
      name: item.name.trim().slice(0, 80),
      template: normalized.template,
      backgroundColor: normalized.backgroundColor,
      lineColor: normalized.lineColor,
      lineSpacing: normalized.lineSpacing,
      lineOpacity: normalized.lineOpacity,
      ...(normalized.backgroundAssetId ? { backgroundAssetId: normalized.backgroundAssetId } : {}),
      ...(normalized.backgroundImageDataUrl ? { backgroundImageDataUrl: normalized.backgroundImageDataUrl } : {}),
      backgroundImageFit: normalized.backgroundImageFit ?? 'cover',
      ...(normalized.watermarkText ? { watermarkText: normalized.watermarkText } : {}),
      ...(item.isDefault === true ? { isDefault: true } : {}),
      createdAt: Math.max(0, finite(item.createdAt, Date.now())),
    });
  }
  const defaultIndex = presets.findIndex((preset) => preset.isDefault);
  return presets.map((preset, index) => ({ ...preset, ...(index === defaultIndex ? { isDefault: true } : { isDefault: false }) }));
}
