export type HorizontalPanFit = 'width' | 'page' | 'fill' | 'stretch' | null;

/**
 * Fullscreen readers should not pan sideways when the page already fills the
 * available width: the leftover strip is only page padding, and letting a
 * touch or fling spend it makes the page drift under the reader.
 *
 * A fit that fills the width locks unconditionally. Otherwise the lock follows
 * the measured content width, allowing for the reader's own horizontal padding
 * plus a pixel of rounding slack.
 */
export function shouldAutoLockHorizontalPan(input: {
  fullscreen: boolean;
  fit: HorizontalPanFit;
  contentWidth: number;
  viewportWidth: number;
  horizontalPadding?: number;
  tolerance?: number;
}): boolean {
  const { fullscreen, fit, contentWidth, viewportWidth, horizontalPadding = 0, tolerance = 1 } = input;
  if (!fullscreen) return false;
  if (fit === 'width' || fit === 'fill' || fit === 'stretch') return true;
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return false;
  if (!Number.isFinite(contentWidth) || contentWidth <= 0) return false;
  const slack = Math.max(0, horizontalPadding) * 2 + Math.max(0, tolerance);
  return contentWidth <= viewportWidth + slack;
}
