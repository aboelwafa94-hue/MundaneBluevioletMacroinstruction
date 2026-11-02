import {
  BRUSHES, SHAPES,
  type Brush, type EraserMode, type ShapeTool, type Tool,
} from './annotations';
import { normalizeStoredColor } from './color-safety.js';

export interface ToolPreferences {
  tool: Tool;
  ink: string;
  hl: string;
  level: number;
  brush: Brush;
  shape: ShapeTool;
  eraserMode: EraserMode;
  highlightOpacity: number;
}

const TOOLS: Tool[] = ['pen', 'highlight', 'eraser', 'select', 'text', 'line', 'arrow', 'rect', 'ellipse'];
const ERASER_MODES: EraserMode[] = ['stroke', 'area', 'object'];

export function normalizeToolPreferences(value: unknown, fallback: ToolPreferences): ToolPreferences {
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<ToolPreferences>
    : {};
  const level = candidate.level;
  const opacity = candidate.highlightOpacity;

  return {
    tool: TOOLS.includes(candidate.tool as Tool) ? candidate.tool as Tool : fallback.tool,
    ink: normalizeStoredColor(candidate.ink, fallback.ink),
    hl: normalizeStoredColor(candidate.hl, fallback.hl),
    level: Number.isInteger(level) && (level as number) >= 0 && (level as number) <= 3 ? level as number : fallback.level,
    brush: BRUSHES.includes(candidate.brush as Brush) ? candidate.brush as Brush : fallback.brush,
    shape: SHAPES.includes(candidate.shape as ShapeTool) ? candidate.shape as ShapeTool : fallback.shape,
    eraserMode: ERASER_MODES.includes(candidate.eraserMode as EraserMode) ? candidate.eraserMode as EraserMode : fallback.eraserMode,
    highlightOpacity: typeof opacity === 'number' && Number.isFinite(opacity)
      ? Math.max(0, Math.min(100, opacity))
      : fallback.highlightOpacity,
  };
}
