export type PdfZoomPickMode = 'in' | 'out' | null;

export interface PdfZoomPickPointerEvent {
  isPrimary: boolean;
  button: number;
  pointerType?: string;
  clientX: number;
  clientY: number;
  preventDefault(): void;
  stopPropagation(): void;
}

export function togglePdfZoomPickMode(
  current: PdfZoomPickMode,
  requested: Exclude<PdfZoomPickMode, null>,
): PdfZoomPickMode {
  return current === requested ? null : requested;
}

/** Blocks drawing while the fullscreen point-picker owns the page surface. */
export function consumePdfZoomPickPointer(input: {
  isFullscreenPdf: boolean;
  mode: PdfZoomPickMode;
  event: PdfZoomPickPointerEvent;
  zoomAtPoint(point: { clientX: number; clientY: number }): void;
}): boolean {
  const { isFullscreenPdf, mode, event, zoomAtPoint } = input;
  if (!isFullscreenPdf || !mode) return false;
  event.preventDefault();
  event.stopPropagation();
  if (event.isPrimary && event.button === 0) {
    zoomAtPoint({ clientX: event.clientX, clientY: event.clientY });
  }
  return true;
}

/** Applies one point-picked zoom step while leaving the mode armed for the next tap. */
export function applyPdfZoomPick(
  zoom: number,
  mode: PdfZoomPickMode,
  min = 0.25,
  max = 12,
): { zoom: number; mode: PdfZoomPickMode } {
  if (!mode) return { zoom, mode };
  const factor = mode === 'in' ? 1.15 : 1 / 1.15;
  const nextZoom = Math.round(zoom * factor * 100) / 100;
  return {
    zoom: Math.max(min, Math.min(max, nextZoom)),
    mode,
  };
}
