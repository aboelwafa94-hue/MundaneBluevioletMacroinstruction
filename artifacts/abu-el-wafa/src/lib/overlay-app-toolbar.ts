import type { Brush, EraserMode, Tool } from './annotations';
import type { DrawingToolSettings } from './drawing-tool-settings';
import type { ShapeToolSettings } from './shape-tool-settings';
import { normalizeDesktopOverlayToolSettings, type DesktopOverlayToolSettings } from './desktop-drawing-overlay';

/** Everything the overlay drawing layer needs from the in-app toolbar. */
export type OverlayAppSync = {
  tool: DesktopOverlayToolSettings;
  drawingToolSettings: DrawingToolSettings;
  shapeToolSettings: ShapeToolSettings;
  eraserMode: EraserMode;
  eraserOnlyHighlighter: boolean;
  eraserSensitivity: number;
  shapeOpacity: number;
  textOpacity: number;
  textSize: number;
};

export function overlayToolSettingsFromApp(input: {
  tool: Tool; brush: Brush; brushPresetId: string | null; color: string; width: number; highlightOpacity: number;
}): DesktopOverlayToolSettings {
  return normalizeDesktopOverlayToolSettings(input);
}
