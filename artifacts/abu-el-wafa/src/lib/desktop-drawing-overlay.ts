import { SHAPES, type AnnObj, type Brush, type Tool } from './annotations';
import { normalizeStoredColor } from './color-safety.js';
import { DRAWING_TOOL_SETTINGS_KEY, defaultDrawingToolSettings, normalizeDrawingToolSettings } from './drawing-tool-settings';
import type { DrawingToolProfile } from './drawing-tool-settings';

export const DESKTOP_OVERLAY_STATUS_KEY = 'aew:desktop-overlay:status:v1';
export const DESKTOP_OVERLAY_TOOL_KEY = 'aew:desktop-overlay:tool:v1';
const ANNOTATION_PREFIX = 'aew:desktop-overlay:annotations:v1:';

export type DesktopOverlayMode = 'drawing' | 'interaction';
export type DesktopOverlayStatus = { open: boolean; ready: boolean; mode: DesktopOverlayMode; visible: boolean };
export type DesktopOverlayToolSettings = {
  tool: Tool;
  brush: Brush;
  brushPresetId: string | null;
  color: string;
  width: number;
  highlightOpacity: number;
};

const DEFAULT_STATUS: DesktopOverlayStatus = { open: false, ready: false, mode: 'interaction', visible: true };

export function normalizeDesktopOverlayStatus(value: unknown): DesktopOverlayStatus {
  const record = value && typeof value === 'object' ? value as Partial<DesktopOverlayStatus> : {};
  return {
    open: record.open === true,
    ready: record.ready === true,
    mode: record.mode === 'drawing' ? 'drawing' : 'interaction',
    visible: record.visible !== false,
  };
}

export function readDesktopOverlayStatus(): DesktopOverlayStatus {
  try {
    const raw = localStorage.getItem(DESKTOP_OVERLAY_STATUS_KEY);
    return normalizeDesktopOverlayStatus(raw ? JSON.parse(raw) : DEFAULT_STATUS);
  } catch {
    return { ...DEFAULT_STATUS };
  }
}

export function writeDesktopOverlayStatus(patch: Partial<DesktopOverlayStatus>): DesktopOverlayStatus {
  const next = normalizeDesktopOverlayStatus({ ...readDesktopOverlayStatus(), ...patch });
  try { localStorage.setItem(DESKTOP_OVERLAY_STATUS_KEY, JSON.stringify(next)); } catch { /* Native mode still applies for this session. */ }
  return next;
}

export function desktopOverlayAnnotationKey(windowLabel: string) {
  const safeLabel = windowLabel.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'display-0';
  return `${ANNOTATION_PREFIX}${safeLabel}`;
}

function isStoredAnnotation(value: unknown): value is AnnObj {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const object = value as Record<string, unknown>;
  return typeof object.id === 'string' && object.id.length <= 128
    && ['pen', 'highlight', 'line', 'arrow', 'curve', 'rect', 'ellipse', 'triangle', 'polyline', 'angle', 'text', 'image', 'solution-cover', 'exam-question'].includes(String(object.type))
    && typeof object.color === 'string' && object.color.length <= 64
    && (!('points' in object) || (Array.isArray(object.points) && object.points.length <= 400_000));
}

export function loadDesktopOverlayAnnotations(windowLabel: string): AnnObj[] {
  try {
    const raw = localStorage.getItem(desktopOverlayAnnotationKey(windowLabel));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isStoredAnnotation).slice(-10_000) : [];
  } catch {
    return [];
  }
}

export function saveDesktopOverlayAnnotations(windowLabel: string, objects: AnnObj[]) {
  try {
    localStorage.setItem(desktopOverlayAnnotationKey(windowLabel), JSON.stringify(objects.slice(-10_000)));
    return true;
  } catch {
    return false;
  }
}

const DEFAULT_TOOL_SETTINGS: DesktopOverlayToolSettings = {
  tool: 'pen',
  brush: 'pen',
  brushPresetId: null,
  color: '#172333',
  width: 3,
  highlightOpacity: 40,
};

// The in-app toolbar can pick any drawing tool, including shapes and text.
const allowedTools = new Set<Tool>(['pen', 'pencil', 'highlight', 'eraser', 'select', 'text', ...SHAPES]);
const allowedBrushes = new Set<Brush>(['pen', 'pencil', 'pencil-2b', 'marker', 'fountain', 'felt-tip', 'brush']);

export function normalizeDesktopOverlayToolSettings(value: unknown): DesktopOverlayToolSettings {
  const record = value && typeof value === 'object' ? value as Partial<DesktopOverlayToolSettings> : {};
  return {
    tool: allowedTools.has(record.tool as Tool) ? record.tool as Tool : DEFAULT_TOOL_SETTINGS.tool,
    brush: allowedBrushes.has(record.brush as Brush) ? record.brush as Brush : DEFAULT_TOOL_SETTINGS.brush,
    brushPresetId: typeof record.brushPresetId === 'string' && record.brushPresetId.length <= 100 ? record.brushPresetId : null,
    color: normalizeStoredColor(record.color, DEFAULT_TOOL_SETTINGS.color),
    width: typeof record.width === 'number' && Number.isFinite(record.width) ? Math.max(0.5, Math.min(80, record.width)) : DEFAULT_TOOL_SETTINGS.width,
    highlightOpacity: typeof record.highlightOpacity === 'number' && Number.isFinite(record.highlightOpacity)
      ? Math.max(0, Math.min(100, record.highlightOpacity)) : DEFAULT_TOOL_SETTINGS.highlightOpacity,
  };
}

export function readDesktopOverlayToolSettings(): DesktopOverlayToolSettings {
  try {
    const current = localStorage.getItem(DESKTOP_OVERLAY_TOOL_KEY);
    if (current) return normalizeDesktopOverlayToolSettings(JSON.parse(current));
    const prefs = JSON.parse(localStorage.getItem('aew:tools') ?? '{}') as {
      tool?: unknown; brush?: unknown; brushPresetId?: unknown; ink?: unknown; hl?: unknown; toolColors?: { highlight?: unknown };
      toolSizes?: { highlight?: unknown }; highlightOpacity?: unknown;
    };
    const drawingSettings = normalizeDrawingToolSettings(JSON.parse(localStorage.getItem(DRAWING_TOOL_SETTINGS_KEY) ?? 'null'), defaultDrawingToolSettings());
    const brush = allowedBrushes.has(prefs.brush as Brush) ? prefs.brush as Brush : DEFAULT_TOOL_SETTINGS.brush;
    const profile: DrawingToolProfile = drawingSettings.profiles[brush];
    return normalizeDesktopOverlayToolSettings({
      ...DEFAULT_TOOL_SETTINGS,
      tool: allowedTools.has(prefs.tool as Tool) ? prefs.tool : 'pen',
      brush,
      brushPresetId: prefs.brushPresetId,
      color: prefs.tool === 'highlight'
        ? drawingSettings.profiles.highlight.color
        : profile.color || prefs.ink || DEFAULT_TOOL_SETTINGS.color,
      width: profile.width || DEFAULT_TOOL_SETTINGS.width,
      highlightOpacity: drawingSettings.profiles.highlight.opacity ?? prefs.highlightOpacity ?? DEFAULT_TOOL_SETTINGS.highlightOpacity,
    });
  } catch {
    return { ...DEFAULT_TOOL_SETTINGS };
  }
}

export function writeDesktopOverlayToolSettings(value: unknown): DesktopOverlayToolSettings {
  const next = normalizeDesktopOverlayToolSettings(value);
  try { localStorage.setItem(DESKTOP_OVERLAY_TOOL_KEY, JSON.stringify(next)); } catch { /* Current window state remains usable. */ }
  return next;
}

function currentDrawingProfiles() {
  return normalizeDrawingToolSettings(
    localStorage.getItem(DRAWING_TOOL_SETTINGS_KEY)
      ? JSON.parse(localStorage.getItem(DRAWING_TOOL_SETTINGS_KEY)!)
      : null,
    defaultDrawingToolSettings(),
  ).profiles;
}

export function desktopOverlaySettingsForTool(current: DesktopOverlayToolSettings, tool: Tool) {
  try {
    const profiles = currentDrawingProfiles();
    if (tool === 'highlight') {
      const profile = profiles.highlight;
      return normalizeDesktopOverlayToolSettings({
        ...current, tool, color: profile.color, width: profile.width, highlightOpacity: profile.opacity,
      });
    }
    if (tool === 'pen' || tool === 'pencil') {
      const profile = profiles[current.brush];
      return normalizeDesktopOverlayToolSettings({
        ...current, tool, color: profile.color, width: profile.width,
      });
    }
  } catch { /* Keep the last usable overlay style when stored preferences are unavailable. */ }
  return normalizeDesktopOverlayToolSettings({ ...current, tool });
}

export function desktopOverlaySettingsForBrush(current: DesktopOverlayToolSettings, brush: Brush) {
  try {
    const profile = currentDrawingProfiles()[brush];
    return normalizeDesktopOverlayToolSettings({
      ...current, brush, brushPresetId: null, color: profile.color, width: profile.width,
    });
  } catch {
    return normalizeDesktopOverlayToolSettings({ ...current, brush, brushPresetId: null });
  }
}
