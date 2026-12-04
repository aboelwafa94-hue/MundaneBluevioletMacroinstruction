/**
 * PDF raster scales are quantised to a geometric ladder so a pinch gesture does
 * not start a new pdf.js render on every pointer sample. Between two rungs the
 * canvas keeps the previous bitmap and the browser stretches it by CSS, which
 * looks continuous; the sharp raster lands once the gesture crosses a rung or
 * settles.
 */
export const PDF_RASTER_SCALE_STEP = 1.07;

export function quantizePdfRasterScale(scale: number, step: number = PDF_RASTER_SCALE_STEP): number {
  if (!Number.isFinite(scale) || scale <= 0) return 0.25;
  if (!Number.isFinite(step) || step <= 1) return Math.round(scale * 1000) / 1000;
  const logStep = Math.log(step);
  const rung = Math.round(Math.log(scale) / logStep);
  return Math.round(Math.exp(rung * logStep) * 1000) / 1000;
}
