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
  brushPresetId: string | null;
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
): { brush: Brush; lastPenBrush: Brush } {
  const rememberedPenBrush = PEN_BRUSHES.includes(brush as (typeof PEN_BRUSHES)[number])
    ? brush
    : PEN_BRUSHES.includes(lastPenBrush as (typeof PEN_BRUSHES)[number]) ? lastPenBrush : 'pen';

  if (tool === 'pen') {
    return {
      brush: PEN_BRUSHES.includes(brush as (typeof PEN_BRUSHES)[number]) ? brush : rememberedPenBrush,
      lastPenBrush: rememberedPenBrush,
    };
  }

  if (tool === 'pencil') {
    return {
      brush: PENCIL_BRUSHES.includes(brush as (typeof PENCIL_BRUSHES)[number]) ? brush : 'pencil',
      lastPenBrush: rememberedPenBrush,
    };
  }

  return { brush, lastPenBrush: rememberedPenBrush };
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

  return {
    tool,
    ink: normalizeStoredColor(candidate.ink, fallback.ink),
    hl: normalizeStoredColor(candidate.hl, fallback.hl),
    level: Number.isInteger(level) && (level as number) >= 0 && (level as number) <= 3 ? level as number : fallback.level,
    // Marker now belongs to the separate highlighter tool, not the regular pen.
    brush: candidateBrush === 'marker' ? fallback.brush : candidateBrush,
    lastPenBrush,
    brushPresetId: candidate.brushPresetId === null
      ? null
      : getBrushStudioPreset(candidate.brushPresetId)?.id ?? fallback.brushPresetId,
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
