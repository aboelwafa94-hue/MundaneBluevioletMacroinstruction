import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FloatingToolbar, DEFAULT_TOOLBAR, DEFAULT_TOOLBAR_PRESENTATION, normalizeToolbarPresentation, resolveToolbarPresentationTheme, type PenPreset, type ToolbarPresentation, type ToolbarState } from '@/components/floating-toolbar';
import {
  BRUSH_WIDTHS, HIGHLIGHT_COLORS, INK_COLORS, PEN_BRUSHES, PENCIL_BRUSHES, SHAPES, SIZE_LEVELS, drawingToolForBrush,
  type Brush, type EraserMode, type ShapeTool, type Tool,
} from '@/lib/annotations';
import { readJSON, writeJSON } from '@/lib/settings';
import {
  nearestQuickSizeIndex, normalizeToolPreferences, resolveBrushForToolSelection,
  resolveBrushStudioPresetForToolSelection, type ToolPreferences,
} from '@/lib/tool-preferences';
import {
  getBrushStudioPreset, normalizeBrushStudioState, readBrushStudioState, writeBrushStudioState,
  addBrushStudioPreset, hideBrushStudioPreset, moveBrushStudioPreset, removeBrushStudioPreset,
  BRUSH_STUDIO_PRESETS, type BrushStudioFamily, type BrushStudioPreset, type BrushStudioState,
} from '@/lib/brush-studio';
import {
  defaultShapeToolSettings, normalizeShapeToolSettings, shapeToolStyle, SHAPE_TOOL_SETTINGS_KEY,
  type ShapeToolSettings, type ShapeToolStyle,
} from '@/lib/shape-tool-settings';
import {
  DEFAULT_QUICK_COLOR_OPACITIES, DEFAULT_QUICK_COLORS, normalizeQuickColorOpacities, normalizeQuickColors,
  QUICK_COLOR_OPACITIES_KEY, QUICK_COLORS_KEY, type QuickColorOpacities,
} from '@/lib/quick-colors';
import {
  closestQuickWidth, defaultDrawingToolSettings, DRAWING_TOOL_SETTINGS_KEY, normalizeDrawingToolSettings, replaceQuickWidthSlot,
  type DrawingProfileId, type DrawingToolProfile, type DrawingToolSettings,
} from '@/lib/drawing-tool-settings';
import { DEFAULT_SMART_DOCK, normalizeSmartDock, SMART_DOCK_KEY, type SmartDockConfig } from '@/lib/smart-dock-settings';
import { overlayToolSettingsFromApp, type OverlayAppSync } from '@/lib/overlay-app-toolbar';
import { ACTIONS, type ActionId } from '@/lib/remote';
import type { PressureCapability } from '@/lib/pen-settings';
import { normalizeToolbarPosition } from '@/lib/toolbar-position';
import { useCalculator } from '@/components/calculator';
import { TooltipProvider } from '@/components/ui/tooltip';
import { normalizeStoredColor } from '@/lib/color-safety.js';
import type { DesktopOverlayToolSettings } from '@/lib/desktop-drawing-overlay';

const PREFS_KEY = 'aew:tools';
const TB_KEY = 'aew:toolbar';
export const OVERLAY_TB_KEY = 'aew:desktop-overlay:app-toolbar:v1';
const TB_PRESENTATION_KEY = 'aew:toolbar-presentation';
const PEN_PRESETS_KEY = 'aew:pen-presets';
const ACTIVE_PEN_PRESET_KEY = 'aew:active-pen-preset';
const SHAPE_TOOLS: Tool[] = [...SHAPES];

const DEFAULT_PREFS: ToolPreferences = {
  tool: 'pen', ink: INK_COLORS[0], hl: HIGHLIGHT_COLORS[0], level: 1, brush: 'pen', lastPenBrush: 'pen', lastPencilBrush: 'pencil',
  brushPresetId: null, lastPenBrushPresetId: null, lastPencilBrushPresetId: null, lastMarkerBrushPresetId: null, shape: 'line',
  eraserMode: 'stroke', eraserOnlyHighlighter: false, eraserPressureEnabled: false, eraserSensitivity: 100, highlightOpacity: 40, shapeOpacity: 100, textOpacity: 100,
  toolSizes: { highlight: 12, eraser: 12, shape: 2.2, text: 16 },
  toolColors: { highlight: HIGHLIGHT_COLORS[0], shape: INK_COLORS[0], text: INK_COLORS[0] },
};
const DEFAULT_PEN_PRESETS: PenPreset[] = [
  { brush: 'pen', color: INK_COLORS[0], level: 1, width: BRUSH_WIDTHS.pen[1] },
  { brush: 'fountain', color: INK_COLORS[0], level: 2, width: BRUSH_WIDTHS.fountain[2] },
  { brush: 'felt-tip', color: INK_COLORS[1], level: 1, width: BRUSH_WIDTHS['felt-tip'][1] },
];

function readPenPresets(): PenPreset[] {
  const stored = readJSON<Partial<PenPreset>[]>(PEN_PRESETS_KEY, []);
  return DEFAULT_PEN_PRESETS.map((fallback, index) => {
    const candidate = stored[index];
    const brush = PEN_BRUSHES.includes(candidate?.brush as (typeof PEN_BRUSHES)[number]) ? candidate!.brush as Brush : fallback.brush;
    const level = Number.isInteger(candidate?.level) && candidate!.level! >= 0 && candidate!.level! < 4 ? candidate!.level! : fallback.level;
    const width = typeof candidate?.width === 'number' && Number.isFinite(candidate.width) ? candidate.width : BRUSH_WIDTHS[brush][level]!;
    return { brush, color: normalizeStoredColor(candidate?.color, fallback.color), level, width };
  });
}

function nearestIndex(values: number[], width: number) {
  return values.reduce((best, value, index, list) => Math.abs(value - width) < Math.abs(list[best]! - width) ? index : best, 0);
}

function readOverlayToolbarState(): ToolbarState {
  const app = readJSON<Partial<ToolbarState>>(TB_KEY, {});
  const own = readJSON<Partial<ToolbarState>>(OVERLAY_TB_KEY, {});
  // Style follows the app bar; the position is the overlay's own so the two windows never fight.
  const base: ToolbarState = { ...DEFAULT_TOOLBAR, style: app.style ?? DEFAULT_TOOLBAR.style, dock: 'bottom', hidden: false, collapsed: false };
  return { ...base, ...own, ...normalizeToolbarPosition({ ...base, ...own }) };
}

export type OverlayAppToolbarProps = {
  pressureCapability: PressureCapability;
  onSync: (sync: OverlayAppSync) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  canUndo: boolean;
  canRedo: boolean;
  canClear: boolean;
  initial: DesktopOverlayToolSettings;
};

/**
 * The real app FloatingToolbar running inside the desktop overlay window. Document-only features
 * (zoom, pages, files, teacher tools, PDF export) are inert and hidden. Tool state is read from and
 * written to the same storage keys the workspace uses, so both windows agree.
 */
export function OverlayAppToolbar(p: OverlayAppToolbarProps) {
  const calculator = useCalculator();
  const [prefs, setPrefs] = useState<ToolPreferences>(() => normalizeToolPreferences(readJSON<Partial<ToolPreferences>>(PREFS_KEY, {}), DEFAULT_PREFS));
  const [drawingToolSettings, setDrawingToolSettings] = useState<DrawingToolSettings>(() =>
    normalizeDrawingToolSettings(readJSON<unknown>(DRAWING_TOOL_SETTINGS_KEY, null), defaultDrawingToolSettings()));
  const [shapeToolSettings, setShapeToolSettings] = useState<ShapeToolSettings>(() =>
    normalizeShapeToolSettings(readJSON<unknown>(SHAPE_TOOL_SETTINGS_KEY, null),
      defaultShapeToolSettings({ color: prefs.toolColors.shape, width: prefs.toolSizes.shape })));
  const [quickColors, setQuickColors] = useState<[string, string, string]>(() => normalizeQuickColors(readJSON(QUICK_COLORS_KEY, DEFAULT_QUICK_COLORS)));
  const [quickColorOpacities, setQuickColorOpacities] = useState<QuickColorOpacities>(() =>
    normalizeQuickColorOpacities(readJSON(QUICK_COLOR_OPACITIES_KEY, DEFAULT_QUICK_COLOR_OPACITIES)));
  const [tb, setTb] = useState<ToolbarState>(readOverlayToolbarState);
  const [toolbarPresentation, setToolbarPresentation] = useState<ToolbarPresentation>(() =>
    normalizeToolbarPresentation(readJSON<Partial<ToolbarPresentation>>(TB_PRESENTATION_KEY, DEFAULT_TOOLBAR_PRESENTATION)));
  const [smartDock, setSmartDockState] = useState<SmartDockConfig>(() =>
    normalizeSmartDock(readJSON<Partial<SmartDockConfig>>(SMART_DOCK_KEY, DEFAULT_SMART_DOCK)));
  const [penPresets, setPenPresets] = useState<PenPreset[]>(readPenPresets);
  const [activePenPreset, setActivePenPreset] = useState(() => Math.max(0, Math.min(2, readJSON<number>(ACTIVE_PEN_PRESET_KEY, 0) | 0)));
  const [brushStudioState, setBrushStudioState] = useState<BrushStudioState>(() => readBrushStudioState());
  const [brushStudioOpen, setBrushStudioOpen] = useState(false);
  const [brushStudioFamilyFilter, setBrushStudioFamilyFilter] = useState<BrushStudioFamily | 'all'>('all');
  const [brushStudioSelectionId, setBrushStudioSelectionId] = useState<string | null>(null);

  // Start from the overlay's own tool when it differs (older overlay-only state).
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    if (!localStorage.getItem(PREFS_KEY)) {
      setPrefs((current) => ({
        ...current, tool: p.initial.tool, brush: p.initial.brush, ink: p.initial.color,
        lastPenBrush: PEN_BRUSHES.includes(p.initial.brush as (typeof PEN_BRUSHES)[number])
          ? p.initial.brush
          : current.lastPenBrush,
        lastPencilBrush: PENCIL_BRUSHES.includes(p.initial.brush as (typeof PENCIL_BRUSHES)[number])
          ? p.initial.brush
          : current.lastPencilBrush,
      }));
    }
  }, [p.initial]);

  useEffect(() => { writeJSON(PREFS_KEY, prefs); }, [prefs]);
  useEffect(() => { writeJSON(DRAWING_TOOL_SETTINGS_KEY, drawingToolSettings); }, [drawingToolSettings]);
  useEffect(() => { writeJSON(SHAPE_TOOL_SETTINGS_KEY, shapeToolSettings); }, [shapeToolSettings]);
  useEffect(() => { writeJSON(QUICK_COLORS_KEY, quickColors); }, [quickColors]);
  useEffect(() => { writeJSON(QUICK_COLOR_OPACITIES_KEY, quickColorOpacities); }, [quickColorOpacities]);
  useEffect(() => { writeJSON(OVERLAY_TB_KEY, tb); }, [tb]);
  useEffect(() => { writeJSON(TB_PRESENTATION_KEY, toolbarPresentation); }, [toolbarPresentation]);
  useEffect(() => { writeJSON(SMART_DOCK_KEY, smartDock); }, [smartDock]);
  useEffect(() => { writeJSON(PEN_PRESETS_KEY, penPresets); }, [penPresets]);
  useEffect(() => { writeJSON(ACTIVE_PEN_PRESET_KEY, activePenPreset); }, [activePenPreset]);
  useEffect(() => { writeBrushStudioState(brushStudioState); }, [brushStudioState]);

  const isShape = SHAPE_TOOLS.includes(prefs.tool);
  const isInkTool = prefs.tool === 'pen' || prefs.tool === 'pencil';
  const highlightVariant = drawingToolSettings.profiles.highlight.highlightVariant;
  const highlightMarkerMode = prefs.tool === 'highlight' && highlightVariant === 'marker';
  const storedPreset = getBrushStudioPreset(prefs.brushPresetId);
  const presetMatches = storedPreset && (prefs.tool === 'pencil' ? storedPreset.family === 'pencil'
    : prefs.tool === 'pen' ? ['pen', 'brush', 'arabic'].includes(storedPreset.family)
      : prefs.tool === 'highlight' && highlightMarkerMode ? storedPreset.family === 'marker' : false);
  const activeBrushPresetId = presetMatches ? storedPreset.id : null;
  const drawingProfileId: DrawingProfileId = prefs.tool === 'highlight' ? (highlightMarkerMode ? 'marker' : 'highlight') : prefs.brush;
  const drawingProfile = highlightMarkerMode
    ? { ...drawingToolSettings.profiles.marker, highlightVariant: 'marker' as const }
    : drawingToolSettings.profiles[drawingProfileId];
  const activeColor = isShape ? shapeToolStyle(shapeToolSettings, prefs.tool as ShapeTool).color
    : prefs.tool === 'text' ? prefs.toolColors.text
      : (isInkTool || prefs.tool === 'highlight') ? drawingProfile.color : prefs.ink;
  const widths = (isInkTool || prefs.tool === 'highlight') ? drawingProfile.quickWidths
    : prefs.tool === 'text' ? SIZE_LEVELS.text
      : isShape ? SIZE_LEVELS.shape
        : prefs.tool === 'eraser' ? [6, 12, 20, 32]
          : BRUSH_WIDTHS[prefs.brush];
  const preciseWidth = (isInkTool || prefs.tool === 'highlight') ? drawingProfile.width
    : prefs.tool === 'eraser' ? prefs.toolSizes.eraser
      : isShape ? shapeToolStyle(shapeToolSettings, prefs.tool as ShapeTool).width
        : prefs.tool === 'text' ? prefs.toolSizes.text
          : BRUSH_WIDTHS[prefs.brush][prefs.level]!;
  const activeQuickLevel = (isInkTool || prefs.tool === 'highlight') ? drawingProfile.activeQuickWidth
    : nearestQuickSizeIndex(preciseWidth, widths, prefs.level);
  const [widthMin, widthMax] = prefs.tool === 'highlight' ? (drawingProfileId === 'marker' ? [1, 48] : [1, 80])
    : prefs.tool === 'eraser' ? [2, 128]
      : prefs.tool === 'text' ? [6, 96]
        : isShape ? [0.25, 24]
          : prefs.brush === 'marker' ? [1, 48] : [0.3, 24];
  const palette = prefs.tool === 'highlight' && !highlightMarkerMode ? drawingToolSettings.palettes.highlight : drawingToolSettings.palettes.ink;

  // Push the resolved state to the overlay drawing layer.
  const onSync = p.onSync;
  useEffect(() => {
    onSync({
      tool: overlayToolSettingsFromApp({
        tool: prefs.tool, brush: prefs.brush, brushPresetId: activeBrushPresetId, color: activeColor,
        width: preciseWidth, highlightOpacity: drawingToolSettings.profiles.highlight.opacity,
      }),
      drawingToolSettings, shapeToolSettings,
      eraserMode: prefs.eraserMode, eraserOnlyHighlighter: prefs.eraserOnlyHighlighter, eraserSensitivity: prefs.eraserSensitivity,
      shapeOpacity: prefs.shapeOpacity, textOpacity: prefs.textOpacity, textSize: prefs.toolSizes.text,
    });
  }, [onSync, prefs, activeBrushPresetId, activeColor, preciseWidth, drawingToolSettings, shapeToolSettings]);

  const updateShapeToolStyle = (shape: ShapeTool, patch: Partial<ShapeToolStyle>) => {
    setShapeToolSettings((current) => normalizeShapeToolSettings({
      ...current, tools: { ...current.tools, [shape]: { ...shapeToolStyle(current, shape), ...patch } },
    }, current));
  };
  const updateActivePenPreset = (patch: Partial<PenPreset>) => setPenPresets((current) => current.map((preset, index) =>
    index === activePenPreset && preset.brush === prefs.brush ? { ...preset, ...patch } : preset));
  const updateDrawingProfile = (id: DrawingProfileId, patch: Partial<DrawingToolProfile>) => {
    setDrawingToolSettings((current) => ({ ...current, profiles: { ...current.profiles, [id]: { ...current.profiles[id], ...patch } } }));
    if (patch.color !== undefined) {
      if (id === 'highlight') setPrefs((c) => ({ ...c, hl: patch.color!, toolColors: { ...c.toolColors, highlight: patch.color! } }));
      else if (isInkTool && prefs.brush === id) setPrefs((c) => ({ ...c, ink: patch.color! }));
      if (id !== 'highlight' && prefs.tool === 'pen' && prefs.brush === id) updateActivePenPreset({ color: patch.color });
    }
    if (id === 'highlight' && prefs.tool === 'highlight' && patch.opacity !== undefined) setPrefs((c) => ({ ...c, highlightOpacity: patch.opacity! }));
  };
  const updateActiveDrawingProfile = (patch: Partial<DrawingToolProfile>) => updateDrawingProfile(drawingProfileId, patch);

  const setTool = useCallback((tool: Tool) => {
    setPrefs((c) => {
      const { brush, lastPenBrush, lastPencilBrush } = resolveBrushForToolSelection(
        tool, c.brush, c.lastPenBrush, c.lastPencilBrush,
      );
      const presetSelection = resolveBrushStudioPresetForToolSelection(
        tool, drawingToolSettings.profiles.highlight.highlightVariant, c.brushPresetId, {
          lastPenBrushPresetId: c.lastPenBrushPresetId,
          lastPencilBrushPresetId: c.lastPencilBrushPresetId,
          lastMarkerBrushPresetId: c.lastMarkerBrushPresetId,
        },
      );
      return { ...c, tool, brush, lastPenBrush, lastPencilBrush, ...presetSelection,
        ...(SHAPE_TOOLS.includes(tool) ? { shape: tool as ShapeTool } : {}) };
    });
  }, [drawingToolSettings.profiles.highlight.highlightVariant]);
  const pickColor = (c: string, opacity?: number) => {
    setPrefs((cur) => cur.tool === 'highlight' && !highlightMarkerMode ? { ...cur, hl: c, toolColors: { ...cur.toolColors, highlight: c } }
      : cur.tool === 'highlight' ? cur
        : SHAPE_TOOLS.includes(cur.tool) ? { ...cur, ink: c, toolColors: { ...cur.toolColors, shape: c } }
          : cur.tool === 'text' ? { ...cur, ink: c, toolColors: { ...cur.toolColors, text: c }, ...(opacity === undefined ? {} : { textOpacity: opacity }) }
            : { ...cur, ink: c });
    if (isShape) updateShapeToolStyle(prefs.tool as ShapeTool, { color: c });
    if (isInkTool || prefs.tool === 'highlight') updateActiveDrawingProfile({ color: c, ...(opacity === undefined ? {} : { opacity }) });
    if (prefs.tool === 'pen') updateActivePenPreset({ color: c });
  };
  const pickQuickSize = (index: number) => {
    const slot = Math.max(0, Math.min(2, Math.floor(index))) as 0 | 1 | 2;
    const size = drawingProfile.quickWidths[slot];
    updateActiveDrawingProfile({ activeQuickWidth: slot, width: size });
    const levels = prefs.tool === 'highlight' && drawingProfileId !== 'marker' ? SIZE_LEVELS.highlight
      : BRUSH_WIDTHS[prefs.tool === 'highlight' ? 'marker' : prefs.brush];
    const level = nearestIndex(levels, size);
    setPrefs((c) => ({ ...c, level }));
    if (prefs.tool === 'pen') updateActivePenPreset({ width: size, level });
  };
  const pickLevel = (lv: number) => {
    if (isInkTool || prefs.tool === 'highlight') { pickQuickSize(lv); return; }
    setPrefs((c) => {
      const toolSizes = { ...c.toolSizes };
      if (c.tool === 'eraser') toolSizes.eraser = [6, 12, 20, 32][lv]!;
      else if (SHAPE_TOOLS.includes(c.tool)) toolSizes.shape = SIZE_LEVELS.shape[lv]!;
      else if (c.tool === 'text') toolSizes.text = SIZE_LEVELS.text[lv]!;
      return { ...c, level: lv, toolSizes };
    });
    if (isShape) updateShapeToolStyle(prefs.tool as ShapeTool, { width: SIZE_LEVELS.shape[lv]! });
  };
  const pickPreciseWidth = (raw: number) => {
    const next = Math.round(Math.max(widthMin, Math.min(widthMax, raw)) * 10) / 10;
    if (isInkTool || prefs.tool === 'highlight') {
      const quickWidths = replaceQuickWidthSlot(drawingProfile.quickWidths, drawingProfile.activeQuickWidth, next);
      const levels = prefs.tool === 'highlight' && drawingProfileId !== 'marker' ? SIZE_LEVELS.highlight
        : BRUSH_WIDTHS[prefs.tool === 'highlight' ? 'marker' : prefs.brush];
      const level = nearestIndex(levels, next);
      updateActiveDrawingProfile({ width: next, quickWidths });
      setPrefs((c) => ({ ...c, level }));
      if (prefs.tool === 'pen') updateActivePenPreset({ width: next, level });
      return;
    }
    setPrefs((c) => ({
      ...c,
      toolSizes: {
        ...c.toolSizes,
        ...(c.tool === 'eraser' ? { eraser: next } : c.tool === 'text' ? { text: next } : { shape: next }),
      },
    }));
    if (isShape) updateShapeToolStyle(prefs.tool as ShapeTool, { width: next });
  };
  const pickBrush = (b: Brush) => {
    const profile = drawingToolSettings.profiles[b];
    const level = nearestIndex(BRUSH_WIDTHS[b], profile.width);
    setPrefs((c) => ({
      ...c, brush: b, tool: drawingToolForBrush(b), ink: profile.color, level, brushPresetId: null,
      lastPenBrush: PEN_BRUSHES.includes(b as (typeof PEN_BRUSHES)[number]) ? b : c.lastPenBrush,
      lastPencilBrush: PENCIL_BRUSHES.includes(b as (typeof PENCIL_BRUSHES)[number]) ? b : c.lastPencilBrush,
      lastPenBrushPresetId: PEN_BRUSHES.includes(b as (typeof PEN_BRUSHES)[number]) ? null : c.lastPenBrushPresetId,
      lastPencilBrushPresetId: PENCIL_BRUSHES.includes(b as (typeof PENCIL_BRUSHES)[number]) ? null : c.lastPencilBrushPresetId,
    }));
  };
  const pickProfileQuickSize = (id: DrawingProfileId, index: number) => {
    if ((isInkTool && id === prefs.brush) || (prefs.tool === 'highlight' && id === drawingProfileId)) { pickQuickSize(index); return; }
    const profile = drawingToolSettings.profiles[id];
    const slot = Math.max(0, Math.min(2, Math.floor(index))) as 0 | 1 | 2;
    updateDrawingProfile(id, { activeQuickWidth: slot, width: profile.quickWidths[slot] });
  };
  const pickProfilePreciseWidth = (id: DrawingProfileId, raw: number) => {
    const profile = drawingToolSettings.profiles[id];
    const [min, max] = id === 'highlight' ? [1, 80] : id === 'marker' ? [1, 48] : [0.3, 24];
    const next = Math.round(Math.max(min, Math.min(max, raw)) * 10) / 10;
    if ((isInkTool && id === prefs.brush) || (prefs.tool === 'highlight' && id === drawingProfileId)) { pickPreciseWidth(next); return; }
    updateDrawingProfile(id, { width: next, quickWidths: replaceQuickWidthSlot(profile.quickWidths, profile.activeQuickWidth, next) });
  };
  const useBrushStudioPreset = (preset: BrushStudioPreset) => {
    if (preset.existingEquivalent) {
      if (preset.existingEquivalent === 'marker') {
        updateDrawingProfile('highlight', { highlightVariant: 'marker' });
        setPrefs((c) => ({ ...c, tool: 'highlight', brushPresetId: null, lastMarkerBrushPresetId: null }));
      } else pickBrush(preset.existingEquivalent);
      return;
    }
    const tool: Tool = preset.family === 'pencil' ? 'pencil' : preset.family === 'marker' ? 'highlight' : 'pen';
    const brush: Brush = preset.baseBrush;
    setPrefs((c) => ({
      ...c, tool, brush, brushPresetId: preset.id,
      lastPenBrush: tool === 'pen' && PEN_BRUSHES.includes(brush as (typeof PEN_BRUSHES)[number]) ? brush : c.lastPenBrush,
      lastPencilBrush: tool === 'pencil' && PENCIL_BRUSHES.includes(brush as (typeof PENCIL_BRUSHES)[number]) ? brush : c.lastPencilBrush,
      lastPenBrushPresetId: tool === 'pen' ? preset.id : c.lastPenBrushPresetId,
      lastPencilBrushPresetId: tool === 'pencil' ? preset.id : c.lastPencilBrushPresetId,
      lastMarkerBrushPresetId: tool === 'highlight' ? preset.id : c.lastMarkerBrushPresetId,
    }));
    if (preset.family === 'marker') updateDrawingProfile('highlight', { highlightVariant: 'marker' });
  };
  const choosePenPreset = (index: number) => {
    const preset = penPresets[index];
    if (!preset) return;
    const profile = drawingToolSettings.profiles[preset.brush];
    const width = preset.width ?? BRUSH_WIDTHS[preset.brush][preset.level]!;
    const slot = closestQuickWidth(width, profile.quickWidths);
    const quickWidths = replaceQuickWidthSlot(profile.quickWidths, slot, width);
    setDrawingToolSettings((c) => ({ ...c, profiles: { ...c.profiles, [preset.brush]: { ...c.profiles[preset.brush], color: preset.color, width, quickWidths, activeQuickWidth: slot } } }));
    setActivePenPreset(index);
    setPrefs((c) => ({
      ...c, tool: drawingToolForBrush(preset.brush), brush: preset.brush, ink: preset.color, level: preset.level, brushPresetId: null,
      lastPenBrush: preset.brush,
      lastPenBrushPresetId: null,
    }));
  };
  const openBrushStudio = (family: BrushStudioFamily | 'all') => {
    setBrushStudioFamilyFilter(family);
    const current = getBrushStudioPreset(prefs.brushPresetId);
    const matches = current && (family === 'all' || current.family === family);
    setBrushStudioSelectionId(matches ? current.id : BRUSH_STUDIO_PRESETS.find((x) => family === 'all' || x.family === family)?.id ?? null);
    setBrushStudioOpen(true);
  };
  const changeBrushStudioFamily = (family: BrushStudioFamily | 'all') => {
    setBrushStudioFamilyFilter(family);
    const current = getBrushStudioPreset(brushStudioSelectionId);
    if (current && (family === 'all' || current.family === family)) return;
    setBrushStudioSelectionId(BRUSH_STUDIO_PRESETS.find((x) => family === 'all' || x.family === family)?.id ?? null);
  };

  const keys = useMemo(() => Object.fromEntries(ACTIONS.map((a) => [a.id, ''])) as Record<ActionId, string>, []);
  const presentation = useMemo(() => resolveToolbarPresentationTheme(toolbarPresentation, 'dark'), [toolbarPresentation]);
  const noop = useCallback(() => undefined, []);
  const previousToolRef = useRef<Tool>('pen');
  const setSmartDock = useCallback((next: SmartDockConfig) => setSmartDockState(normalizeSmartDock(next)), []);

  return (
    <TooltipProvider delayDuration={200}>
    <div data-testid="overlay-app-toolbar" data-overlay-app-toolbar="true">
      <FloatingToolbar
        inputMode="write" onInputMode={noop}
        tool={prefs.tool} brush={prefs.brush} shape={prefs.shape} color={activeColor} penColor={drawingToolSettings.profiles[prefs.brush].color}
        palette={palette}
        onPaletteChange={(colors) => setDrawingToolSettings((c) => ({ ...c, palettes: { ...c.palettes, [prefs.tool === 'highlight' && !highlightMarkerMode ? 'highlight' : 'ink']: colors } }))}
        level={activeQuickLevel}
        widths={widths} highlightOpacity={drawingProfile.opacity}
        onHighlightOpacity={(opacity) => updateActiveDrawingProfile({ opacity })}
        preciseWidth={preciseWidth} widthMin={widthMin} widthMax={widthMax} onPreciseWidth={pickPreciseWidth}
        quickColors={quickColors} onQuickColors={setQuickColors}
        quickColorOpacities={quickColorOpacities} onQuickColorOpacities={setQuickColorOpacities}
        onQuickColor={pickColor}
        drawingProfile={drawingProfile} drawingProfiles={drawingToolSettings.profiles}
        shapeOpacity={prefs.shapeOpacity} textOpacity={prefs.textOpacity}
        shapeToolSettings={shapeToolSettings} onShapeToolStyleChange={updateShapeToolStyle}
        onSetShapeDefault={(style) => setShapeToolSettings((c) => normalizeShapeToolSettings({ ...c, defaultStyle: style }, c))}
        onApplyShapeStyleToAll={(style) => setShapeToolSettings((c) => normalizeShapeToolSettings({ defaultStyle: style, tools: {} }, c))}
        onDrawingProfileChange={updateDrawingProfile}
        onProfileQuickSize={pickProfileQuickSize} onProfilePreciseWidth={pickProfilePreciseWidth}
        pressureCapability={p.pressureCapability} pressureModeEnabled={false}
        selCount={0} canUndo={p.canUndo} canRedo={p.canRedo} canClear={p.canClear} clearLabel="مسح كتابات الشاشة"
        eraserOnlyHighlighter={prefs.eraserOnlyHighlighter}
        onEraserOnlyHighlighter={(enabled) => setPrefs((c) => ({ ...c, eraserOnlyHighlighter: enabled }))}
        eraserSensitivity={prefs.eraserSensitivity}
        onEraserSensitivity={(value) => setPrefs((c) => ({ ...c, eraserSensitivity: value }))}
        eraserPressureEnabled={false} eraserPressureAvailable={false} onEraserPressureEnabled={noop}
        canManageDocumentAnnotations={false} hasDocumentAnnotationRecovery={false} canExportAnnotatedPdf={false}
        onClearCurrentPageAnnotations={noop} onClearAllDocumentAnnotations={noop} onRestoreDocumentAnnotations={noop} onExportAnnotatedPdf={noop}
        state={tb} onState={setTb}
        presentation={presentation}
        onPresentation={(next) => setToolbarPresentation({ ...next, theme: next.theme === presentation.theme ? toolbarPresentation.theme : next.theme })}
        smartDock={smartDock} onSmartDock={setSmartDock}
        onOpenCustomizeToolbar={noop}
        penPresets={penPresets} activePenPreset={activePenPreset} onPenPreset={choosePenPreset}
        brushStudioState={brushStudioState} brushStudioOpen={brushStudioOpen} brushStudioFamilyFilter={brushStudioFamilyFilter}
        brushStudioSelectionId={brushStudioSelectionId} activeBrushPresetId={activeBrushPresetId}
        onOpenBrushStudio={openBrushStudio} onBrushStudioOpenChange={setBrushStudioOpen}
        onBrushStudioFamilyFilterChange={changeBrushStudioFamily} onBrushStudioActivePresetChange={setBrushStudioSelectionId}
        onAddBrushStudioPreset={(preset) => setBrushStudioState((c) => normalizeBrushStudioState(addBrushStudioPreset(c, preset.id)))}
        onRemoveBrushStudioPreset={(preset) => setBrushStudioState((c) => normalizeBrushStudioState(removeBrushStudioPreset(c, preset.id)))}
        onHideBrushStudioPreset={(preset) => setBrushStudioState((c) => normalizeBrushStudioState(hideBrushStudioPreset(c, preset.id, true)))}
        onUnhideBrushStudioPreset={(preset) => setBrushStudioState((c) => normalizeBrushStudioState(hideBrushStudioPreset(c, preset.id, false)))}
        onMoveBrushStudioPreset={(preset, direction) => setBrushStudioState((c) => normalizeBrushStudioState(moveBrushStudioPreset(c, preset.id, direction)))}
        onUseBrushStudioPreset={useBrushStudioPreset}
        eraserMode={prefs.eraserMode as EraserMode}
        onEraserMode={(mode) => setPrefs((c) => ({ ...c, eraserMode: mode }))}
        onTool={(tool) => { previousToolRef.current = prefs.tool; setTool(tool); }}
        onBrush={pickBrush} onShape={(shape) => setTool(shape)}
        onColor={(c) => pickColor(c)} onPenColor={(c) => { pickColor(c); }} onLevel={pickLevel}
        onUndo={p.onUndo} onRedo={p.onRedo} onDelete={noop} onClear={p.onClear}
        keys={keys}
        presenterOn={false} dotVisible={false} presenterStyle="laser" presenterSize={14} presenterColor="#ef4444" presenterTrailDurationSeconds={1}
        onPresenterStyle={noop} onPresenterSize={noop} onPresenterColor={noop} onPresenterTrailDuration={noop}
        onTogglePresenter={noop} onToggleDot={noop}
        canUseGeometryTools={false} geometryToolsActive={false} onToggleGeometryTools={noop}
        fullscreen={true} sharedPaneLayout={false} onFullscreen={noop} onOpenSettings={noop} onOpenPenSettings={noop}
        zoomLabel="" fitMode={null} zoomLocked={false} onToggleZoomLock={noop}
        onZoomIn={noop} onZoomOut={noop} onFitWidth={noop} onFitPage={noop}
        onOpenToolbarSettings={noop}
        canUseTeacherTools={false} teacherToolsActive={false} onTeacherTools={noop}
        filesOpen={false} onToggleFiles={noop} calculatorOpen={calculator.open} onToggleCalculator={calculator.toggle}
        onToggleBoard={noop}
        onTogglePreviousTool={() => { const next = previousToolRef.current; if (next !== prefs.tool) setTool(next); }}
        whiteboardOpen={false} onMainToolbarAction={noop} onOpenStickerLibrary={noop} imageInsertBusy={false}
        androidRuntime={false} onOpenScrollSettings={noop}
        currentPage={1} totalPages={1} onNextPage={noop} onPrevPage={noop}
        onHideToolbar={() => setTb((c) => ({ ...c, collapsed: true }))}
      />
    </div>
    </TooltipProvider>
  );
}
