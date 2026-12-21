import {
  BRUSHES, PEN_BRUSHES, PENCIL_BRUSHES, SHAPES,
  type Brush, type EraserMode, type ShapeTool, type Tool,
} from './annotations';
import { normalizeStoredColor } from './color-safety.js';
import { getBrushStudioPreset } from './brush-studio';

export interface ToolPreferences {
  tool: Tool;
  ink: string;
  hl: string;
  level: number;
  brush: Brush;
  lastPenBrush: Brush;
  lastPencilBrush: Brush;
  brushPresetId: string | null;
  lastPenBrushPresetId: string | null;
  lastPencilBrushPresetId: string | null;
  lastMarkerBrushPresetId: string | null;
  shape: ShapeTool;
  eraserMode: EraserMode;
  eraserOnlyHighlighter: boolean;
  eraserPressureEnabled: boolean;
  eraserSensitivity: number;
  highlightOpacity: number;
  shapeOpacity: number;
  textOpacity: number;
  toolSizes: {
    highlight: number;
    eraser: number;
    shape: number;
    text: number;
  };
  toolColors: {
    highlight: string;
    shape: string;
    text: string;
  };
}

const TOOLS: Tool[] = ['pen', 'pencil', 'highlight', 'eraser', 'select', 'text', ...SHAPES];
const ERASER_MODES: EraserMode[] = ['stroke', 'area', 'object'];
const SIZE_LIMITS = {
  highlight: [1, 80],
  eraser: [2, 128],
  shape: [0.25, 24],
  text: [6, 96],
} as const;

export function resolveBrushForToolSelection(
  tool: Tool,
  brush: Brush,
  lastPenBrush: Brush,
  lastPencilBrush: Brush,
): { brush: Brush; lastPenBrush: Brush; lastPencilBrush: Brush } {
  const rememberedPenBrush = PEN_BRUSHES.includes(brush as (typeof PEN_BRUSHES)[number])
    ? brush
    : PEN_BRUSHES.includes(lastPenBrush as (typeof PEN_BRUSHES)[number]) ? lastPenBrush : 'pen';
  const rememberedPencilBrush = PENCIL_BRUSHES.includes(brush as (typeof PENCIL_BRUSHES)[number])
    ? brush
    : PENCIL_BRUSHES.includes(lastPencilBrush as (typeof PENCIL_BRUSHES)[number]) ? lastPencilBrush : 'pencil';

  if (tool === 'pen') {
    return {
      brush: PEN_BRUSHES.includes(brush as (typeof PEN_BRUSHES)[number]) ? brush : rememberedPenBrush,
      lastPenBrush: rememberedPenBrush,
      lastPencilBrush: rememberedPencilBrush,
    };
  }

  if (tool === 'pencil') {
    return {
      brush: PENCIL_BRUSHES.includes(brush as (typeof PENCIL_BRUSHES)[number]) ? brush : rememberedPencilBrush,
      lastPenBrush: rememberedPenBrush,
      lastPencilBrush: rememberedPencilBrush,
    };
  }

  return { brush, lastPenBrush: rememberedPenBrush, lastPencilBrush: rememberedPencilBrush };
}

type BrushPresetMemory = Pick<
  ToolPreferences,
  'lastPenBrushPresetId' | 'lastPencilBrushPresetId' | 'lastMarkerBrushPresetId'
>;

export function resolveBrushStudioPresetForToolSelection(
  tool: Tool,
  markerVariant: 'highlighter' | 'marker',
  activePresetId: string | null,
  memory: BrushPresetMemory,
): { brushPresetId: string | null } & BrushPresetMemory {
  const nextMemory = { ...memory };
  const activePreset = getBrushStudioPreset(activePresetId);
  if (activePreset && ['pen', 'brush', 'arabic'].includes(activePreset.family)) {
    nextMemory.lastPenBrushPresetId = activePreset.id;
  } else if (activePreset?.family === 'pencil') {
    nextMemory.lastPencilBrushPresetId = activePreset.id;
  } else if (activePreset?.family === 'marker') {
    nextMemory.lastMarkerBrushPresetId = activePreset.id;
  }

  const targetPresetId = tool === 'pen'
    ? nextMemory.lastPenBrushPresetId
    : tool === 'pencil'
      ? nextMemory.lastPencilBrushPresetId
      : tool === 'highlight' && markerVariant === 'marker'
        ? nextMemory.lastMarkerBrushPresetId
        : null;
  const targetPreset = getBrushStudioPreset(targetPresetId);
  const matchesTarget = tool === 'pen'
    ? !!targetPreset && ['pen', 'brush', 'arabic'].includes(targetPreset.family)
    : tool === 'pencil'
      ? targetPreset?.family === 'pencil'
      : tool === 'highlight' && markerVariant === 'marker'
        ? targetPreset?.family === 'marker'
        : false;

  return {
    ...nextMemory,
    brushPresetId: matchesTarget ? targetPreset!.id : null,
  };
}

export function nearestQuickSizeIndex(width: number, sizes: readonly number[], fallback = 0): number {
  if (!Number.isFinite(width) || sizes.length === 0) return fallback;
  return sizes.reduce((best, value, index) =>
    Math.abs(value - width) < Math.abs(sizes[best]! - width) ? index : best,
  Math.max(0, Math.min(sizes.length - 1, Math.floor(fallback))));
}

function normalizedSize(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.max(min, Math.min(max, value)) * 10) / 10
    : fallback;
}

export function normalizeToolPreferences(value: unknown, fallback: ToolPreferences): ToolPreferences {
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<ToolPreferences>
    : {};
  const candidateSizes: Partial<ToolPreferences['toolSizes']> = candidate.toolSizes && typeof candidate.toolSizes === 'object'
    ? candidate.toolSizes
    : {};
  const candidateColors: Partial<ToolPreferences['toolColors']> = candidate.toolColors && typeof candidate.toolColors === 'object'
    ? candidate.toolColors
    : {};
  const level = candidate.level;
  const opacity = candidate.highlightOpacity;
  const shapeOpacity = candidate.shapeOpacity;
  const textOpacity = candidate.textOpacity;
  const storedBrush = BRUSHES.includes(candidate.brush as Brush) ? candidate.brush as Brush : fallback.brush;
  const storedTool = TOOLS.includes(candidate.tool as Tool) ? candidate.tool as Tool : fallback.tool;
  // Older saves represented pencil as a brush under the regular pen tool.
  const tool: Tool = storedTool === 'pen' && PENCIL_BRUSHES.includes(storedBrush as (typeof PENCIL_BRUSHES)[number])
    ? 'pencil'
    : storedTool;
  const candidateBrush = tool === 'pencil' && !PENCIL_BRUSHES.includes(storedBrush as (typeof PENCIL_BRUSHES)[number])
    ? 'pencil'
    : tool === 'pen' && PENCIL_BRUSHES.includes(storedBrush as (typeof PENCIL_BRUSHES)[number])
      ? 'pen'
      : storedBrush;
  const lastPenBrush = PEN_BRUSHES.includes(candidate.lastPenBrush as (typeof PEN_BRUSHES)[number])
    ? candidate.lastPenBrush as Brush
    : PEN_BRUSHES.includes(storedBrush as (typeof PEN_BRUSHES)[number])
      ? storedBrush
      : fallback.lastPenBrush;
  const lastPencilBrush = PENCIL_BRUSHES.includes(candidate.lastPencilBrush as (typeof PENCIL_BRUSHES)[number])
    ? candidate.lastPencilBrush as Brush
    : PENCIL_BRUSHES.includes(storedBrush as (typeof PENCIL_BRUSHES)[number])
      ? storedBrush
      : fallback.lastPencilBrush;
  const storedPreset = getBrushStudioPreset(candidate.brushPresetId);
  const storedPresetIsPen = !!storedPreset && ['pen', 'brush', 'arabic'].includes(storedPreset.family);
  const lastPenPreset = getBrushStudioPreset(candidate.lastPenBrushPresetId);
  const lastPenBrushPresetId = candidate.lastPenBrushPresetId === null ? null
    : lastPenPreset && ['pen', 'brush', 'arabic'].includes(lastPenPreset.family) ? lastPenPreset.id
      : candidate.lastPenBrushPresetId === undefined && storedPresetIsPen ? storedPreset!.id
        : fallback.lastPenBrushPresetId;
  const pencilPreset = getBrushStudioPreset(candidate.lastPencilBrushPresetId);
  const lastPencilBrushPresetId = candidate.lastPencilBrushPresetId === null ? null
    : pencilPreset?.family === 'pencil' ? pencilPreset.id
      : candidate.lastPencilBrushPresetId === undefined && storedPreset?.family === 'pencil' ? storedPreset.id
        : fallback.lastPencilBrushPresetId;
  const markerPreset = getBrushStudioPreset(candidate.lastMarkerBrushPresetId);
  const lastMarkerBrushPresetId = candidate.lastMarkerBrushPresetId === null ? null
    : markerPreset?.family === 'marker' ? markerPreset.id
      : candidate.lastMarkerBrushPresetId === undefined && storedPreset?.family === 'marker' ? storedPreset.id
        : fallback.lastMarkerBrushPresetId;

  return {
    tool,
    ink: normalizeStoredColor(candidate.ink, fallback.ink),
    hl: normalizeStoredColor(candidate.hl, fallback.hl),
    level: Number.isInteger(level) && (level as number) >= 0 && (level as number) <= 3 ? level as number : fallback.level,
    // Marker now belongs to the separate highlighter tool, not the regular pen.
    brush: candidateBrush === 'marker' ? fallback.brush : candidateBrush,
    lastPenBrush,
    lastPencilBrush,
    brushPresetId: candidate.brushPresetId === null
      ? null
      : getBrushStudioPreset(candidate.brushPresetId)?.id ?? fallback.brushPresetId,
    lastPenBrushPresetId,
    lastPencilBrushPresetId,
    lastMarkerBrushPresetId,
    shape: SHAPES.includes(candidate.shape as ShapeTool) ? candidate.shape as ShapeTool : fallback.shape,
    eraserMode: ERASER_MODES.includes(candidate.eraserMode as EraserMode) ? candidate.eraserMode as EraserMode : fallback.eraserMode,
    eraserOnlyHighlighter: typeof candidate.eraserOnlyHighlighter === 'boolean' ? candidate.eraserOnlyHighlighter : fallback.eraserOnlyHighlighter,
    eraserPressureEnabled: typeof candidate.eraserPressureEnabled === 'boolean' ? candidate.eraserPressureEnabled : fallback.eraserPressureEnabled,
    eraserSensitivity: normalizedSize(candidate.eraserSensitivity, fallback.eraserSensitivity, 50, 200),
    highlightOpacity: typeof opacity === 'number' && Number.isFinite(opacity)
      ? Math.max(0, Math.min(100, opacity))
      : fallback.highlightOpacity,
    shapeOpacity: typeof shapeOpacity === 'number' && Number.isFinite(shapeOpacity)
      ? Math.max(0, Math.min(100, shapeOpacity))
      : fallback.shapeOpacity,
    textOpacity: typeof textOpacity === 'number' && Number.isFinite(textOpacity)
      ? Math.max(0, Math.min(100, textOpacity))
      : fallback.textOpacity,
    toolSizes: {
      highlight: normalizedSize(candidateSizes.highlight, fallback.toolSizes.highlight, ...SIZE_LIMITS.highlight),
      eraser: normalizedSize(candidateSizes.eraser, fallback.toolSizes.eraser, ...SIZE_LIMITS.eraser),
      shape: normalizedSize(candidateSizes.shape, fallback.toolSizes.shape, ...SIZE_LIMITS.shape),
      text: normalizedSize(candidateSizes.text, fallback.toolSizes.text, ...SIZE_LIMITS.text),
    },
    toolColors: {
      highlight: normalizeStoredColor(candidateColors.highlight, normalizeStoredColor(candidate.hl, fallback.toolColors.highlight)),
      shape: normalizeStoredColor(candidateColors.shape, normalizeStoredColor(candidate.ink, fallback.toolColors.shape)),
      text: normalizeStoredColor(candidateColors.text, normalizeStoredColor(candidate.ink, fallback.toolColors.text)),
    },
  };
}
