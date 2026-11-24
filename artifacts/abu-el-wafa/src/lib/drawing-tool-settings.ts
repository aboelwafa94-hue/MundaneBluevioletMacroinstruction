import { BRUSH_WIDTHS, HIGHLIGHT_COLORS, INK_COLORS, type Brush } from './annotations';
import { normalizeStoredColor } from './color-safety.js';

export const DRAWING_TOOL_SETTINGS_KEY = 'aew:drawing-tool-settings:v1';
export const DRAWING_PROFILE_IDS = ['pen', 'pencil', 'pencil-2b', 'marker', 'fountain', 'felt-tip', 'brush', 'highlight'] as const;
export type DrawingProfileId = typeof DRAWING_PROFILE_IDS[number];
export type QuickWidths = [number, number, number];

export interface DrawingToolProfile {
  color: string;
  opacity: number;
  width: number;
  quickWidths: QuickWidths;
  activeQuickWidth: 0 | 1 | 2;
  roundness: number;
  pressureSensitivity: number;
  smoothing: number;
  stabilization: number;
  highlightBehindInk: boolean;
  straightHighlight: boolean;
  highlightVariant: 'highlighter' | 'marker';
}

export interface DrawingToolSettings {
  profiles: Record<DrawingProfileId, DrawingToolProfile>;
  palettes: {
    ink: string[];
    highlight: string[];
  };
}

export interface LegacyDrawingFallback {
  brushColors?: Partial<Record<Brush, string>>;
  brushWidths?: Partial<Record<Brush, number>>;
  brushLevels?: Partial<Record<Brush, number>>;
  highlightColor?: string;
  highlightWidth?: number;
  highlightOpacity?: number;
  smoothing?: number;
  stabilizer?: 'low' | 'medium' | 'high';
}

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
const rounded = (value: unknown, min: number, max: number, fallback: number) =>
  Math.round(clamp(value, min, max, fallback) * 10) / 10;

function profileDefaults(id: DrawingProfileId, fallback: LegacyDrawingFallback): DrawingToolProfile {
  const brushId = id === 'highlight' ? null : id;
  const sizes = id === 'highlight' ? [8, 12, 26] : [
    BRUSH_WIDTHS[id][0]!, BRUSH_WIDTHS[id][1]!, BRUSH_WIDTHS[id][3]!,
  ];
  const oldWidth = id === 'highlight' ? fallback.highlightWidth : fallback.brushWidths?.[brushId!];
  const oldLevel = id === 'highlight' ? 1 : fallback.brushLevels?.[brushId!];
  const selected = oldLevel === 0 ? 0 : oldLevel === 3 ? 2 : 1;
  if (typeof oldWidth === 'number' && Number.isFinite(oldWidth)) sizes[selected] = oldWidth;
  const color = id === 'highlight'
    ? normalizeStoredColor(fallback.highlightColor, HIGHLIGHT_COLORS[0]!)
    : normalizeStoredColor(fallback.brushColors?.[brushId!], brushId === 'pen' ? INK_COLORS[0]! : INK_COLORS[1]!);
  return {
    color,
    opacity: id === 'highlight' ? clamp(fallback.highlightOpacity, 0, 100, 40) : 100,
    width: sizes[selected]!,
    quickWidths: [sizes[0]!, sizes[1]!, sizes[2]!],
    activeQuickWidth: selected,
    roundness: id === 'marker' ? 0 : 100,
    pressureSensitivity: 100,
    smoothing: clamp(fallback.smoothing, 0, 100, 0),
    stabilization: fallback.stabilizer === 'high' ? 70 : fallback.stabilizer === 'medium' ? 35 : 0,
    highlightBehindInk: id === 'highlight',
    straightHighlight: false,
    highlightVariant: 'highlighter',
  };
}

export function defaultDrawingToolSettings(fallback: LegacyDrawingFallback = {}): DrawingToolSettings {
  return {
    profiles: Object.fromEntries(DRAWING_PROFILE_IDS.map((id) => [id, profileDefaults(id, fallback)])) as DrawingToolSettings['profiles'],
    palettes: { ink: [...INK_COLORS], highlight: [...HIGHLIGHT_COLORS] },
  };
}

export function normalizeDrawingToolSettings(value: unknown, fallback: DrawingToolSettings = defaultDrawingToolSettings()): DrawingToolSettings {
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as {
      profiles?: Partial<Record<DrawingProfileId, Partial<DrawingToolProfile>>>;
      palettes?: Partial<Record<'ink' | 'highlight', unknown>>;
    }
    : {};
  const rawProfiles = candidate.profiles && typeof candidate.profiles === 'object' ? candidate.profiles : {};
  const rawPalettes = candidate.palettes && typeof candidate.palettes === 'object' ? candidate.palettes : {};
  const normalizePalette = (raw: unknown, base: string[]) => {
    const colors = Array.isArray(raw) ? raw : [];
    return base.map((color, index) => normalizeStoredColor(colors[index], color));
  };
  const profiles = {} as DrawingToolSettings['profiles'];
  for (const id of DRAWING_PROFILE_IDS) {
    const raw = rawProfiles[id] && typeof rawProfiles[id] === 'object' ? rawProfiles[id]! : {};
    const base = fallback.profiles[id];
    const sourceWidths = Array.isArray(raw.quickWidths) ? raw.quickWidths : base.quickWidths;
    const limits = id === 'highlight' ? [1, 80] : id === 'marker' ? [1, 48] : [0.3, 24];
    const quickWidthValues = sourceWidths.slice(0, 3).map((width, index) =>
      rounded(width, limits[0]!, limits[1]!, base.quickWidths[index]!));
    while (quickWidthValues.length < 3) quickWidthValues.push(base.quickWidths[quickWidthValues.length]!);
    const quickWidths = quickWidthValues as QuickWidths;
    const activeQuickWidth = Number.isInteger(raw.activeQuickWidth) && raw.activeQuickWidth! >= 0 && raw.activeQuickWidth! <= 2
      ? raw.activeQuickWidth as 0 | 1 | 2 : base.activeQuickWidth;
    profiles[id] = {
      color: normalizeStoredColor(raw.color, base.color),
      opacity: rounded(raw.opacity, 0, 100, base.opacity),
      width: rounded(raw.width, limits[0]!, limits[1]!, quickWidths[activeQuickWidth]!),
      quickWidths,
      activeQuickWidth,
      roundness: rounded(raw.roundness, 0, 100, base.roundness),
      pressureSensitivity: rounded(raw.pressureSensitivity, 0, 200, base.pressureSensitivity),
      smoothing: rounded(raw.smoothing, 0, 100, base.smoothing),
      stabilization: rounded(raw.stabilization, 0, 100, base.stabilization),
      highlightBehindInk: typeof raw.highlightBehindInk === 'boolean' ? raw.highlightBehindInk : base.highlightBehindInk,
      straightHighlight: typeof raw.straightHighlight === 'boolean' ? raw.straightHighlight : base.straightHighlight,
      highlightVariant: raw.highlightVariant === 'marker' ? 'marker' : 'highlighter',
    };
  }
  return {
    profiles,
    palettes: {
      ink: normalizePalette(rawPalettes.ink, fallback.palettes.ink),
      highlight: normalizePalette(rawPalettes.highlight, fallback.palettes.highlight),
    },
  };
}

export function pressureWidthFactor(pressure: number, sensitivity: number) {
  if (!Number.isFinite(pressure) || !Number.isFinite(sensitivity)) return 1;
  const actualFactor = 0.35 + Math.max(0, Math.min(1, pressure)) * 1.1;
  const blend = Math.max(0, Math.min(2, sensitivity / 100));
  return Math.round(Math.max(0.1, Math.min(2, 1 + (actualFactor - 1) * blend)) * 100) / 100;
}

export function closestQuickWidth(width: number, widths: QuickWidths): 0 | 1 | 2 {
  const closest = widths.reduce((best, value, index) =>
    Math.abs(value - width) < Math.abs(widths[best]! - width) ? index : best, 0);
  return closest as 0 | 1 | 2;
}

export function replaceQuickWidthSlot(widths: QuickWidths, index: number, width: number): QuickWidths {
  const slot = Number.isFinite(index) ? Math.max(0, Math.min(2, Math.floor(index))) : 0;
  const next = [...widths] as QuickWidths;
  next[slot] = Number.isFinite(width) ? width : widths[slot]!;
  return next;
}
