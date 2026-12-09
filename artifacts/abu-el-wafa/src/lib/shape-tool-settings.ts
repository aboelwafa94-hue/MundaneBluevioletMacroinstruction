import { SHAPES, type ShapeTool } from './annotations';
import { normalizeStoredColor } from './color-safety.js';

export const SHAPE_TOOL_SETTINGS_KEY = 'aew:shape-tool-settings:v1';
export const SHAPE_LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;
export type ShapeLineStyle = typeof SHAPE_LINE_STYLES[number];
export type CurveMode = 'freehand' | 'bezier' | 'custom';

export interface ShapeToolStyle {
  color: string;
  width: number;
  lineStyle: ShapeLineStyle;
  strokeOpacity: number;
  filled: boolean;
  fillColor: string;
  fillOpacity: number;
  curveMode?: CurveMode;
}

export interface ShapeToolSettings {
  defaultStyle: ShapeToolStyle;
  tools: Partial<Record<ShapeTool, ShapeToolStyle>>;
}

export const DEFAULT_SHAPE_TOOL_STYLE: ShapeToolStyle = {
  color: '#13213a',
  width: 2.2,
  lineStyle: 'solid',
  strokeOpacity: 1,
  filled: false,
  fillColor: '#ffffff',
  fillOpacity: 0.22,
  curveMode: 'freehand',
};

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

function normalizeStyle(value: unknown, fallback: ShapeToolStyle): ShapeToolStyle {
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<ShapeToolStyle>
    : {};
  return {
    color: normalizeStoredColor(candidate.color, fallback.color),
    width: Math.round(clamp(candidate.width, 0.5, 30, fallback.width) * 10) / 10,
    lineStyle: SHAPE_LINE_STYLES.includes(candidate.lineStyle as ShapeLineStyle)
      ? candidate.lineStyle as ShapeLineStyle : fallback.lineStyle,
    strokeOpacity: clamp(candidate.strokeOpacity, 0, 1, fallback.strokeOpacity),
    filled: typeof candidate.filled === 'boolean' ? candidate.filled : fallback.filled,
    fillColor: normalizeStoredColor(candidate.fillColor, fallback.fillColor),
    fillOpacity: clamp(candidate.fillOpacity, 0, 1, fallback.fillOpacity),
    curveMode: candidate.curveMode === 'bezier' || candidate.curveMode === 'custom'
      ? candidate.curveMode : candidate.curveMode === 'freehand' ? 'freehand' : fallback.curveMode,
  };
}

export function defaultShapeToolSettings(fallback: Partial<ShapeToolStyle> = {}): ShapeToolSettings {
  return {
    defaultStyle: normalizeStyle(fallback, DEFAULT_SHAPE_TOOL_STYLE),
    tools: {},
  };
}

export function normalizeShapeToolSettings(value: unknown, fallback: ShapeToolSettings = defaultShapeToolSettings()): ShapeToolSettings {
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<ShapeToolSettings>
    : {};
  const rawTools = candidate.tools && typeof candidate.tools === 'object' && !Array.isArray(candidate.tools)
    ? candidate.tools
    : {};
  const tools: Partial<Record<ShapeTool, ShapeToolStyle>> = {};
  for (const shape of SHAPES) {
    const raw = rawTools[shape];
    if (raw && typeof raw === 'object') {
      tools[shape] = normalizeStyle(raw, fallback.tools[shape] ?? fallback.defaultStyle);
    }
  }
  return {
    defaultStyle: normalizeStyle(candidate.defaultStyle, fallback.defaultStyle),
    tools,
  };
}

export function shapeToolStyle(settings: ShapeToolSettings, shape: ShapeTool): ShapeToolStyle {
  return settings.tools[shape] ?? settings.defaultStyle;
}

export function shapeSupportsFill(shape: ShapeTool) {
  return ([
    'triangle', 'polygon', 'rect', 'ellipse', 'circle',
    'square', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'trapezoid', 'parallelogram',
  ] as ShapeTool[]).includes(shape);
}

export function shapeAnnotationStyle(settings: ShapeToolSettings, shape: ShapeTool, opacity: number) {
  const style = shapeToolStyle(settings, shape);
  return {
    color: style.color,
    width: style.width,
    opacity: Math.max(0, Math.min(1, opacity)),
    lineStyle: style.lineStyle,
    strokeOpacity: style.strokeOpacity,
    fillColor: shapeSupportsFill(shape) && style.filled ? style.fillColor : null,
    fillOpacity: style.fillOpacity,
  };
}
