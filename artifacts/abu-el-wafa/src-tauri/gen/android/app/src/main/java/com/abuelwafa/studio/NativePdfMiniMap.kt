package com.abuelwafa.studio

import kotlin.math.min

internal fun nativePdfMiniMapTransform(
  pdfWidth: Float,
  pdfHeight: Float,
  rotationDegrees: Float,
  availableWidth: Float,
  availableHeight: Float,
): NativePdfPageTransform? {
  if (!availableWidth.isFinite() || !availableHeight.isFinite() ||
    availableWidth <= 0f || availableHeight <= 0f
  ) return null

  val unscaled = runCatching {
    NativePdfPageTransform(pdfWidth, pdfHeight, rotationDegrees, 1f, 1f)
  }.getOrNull() ?: return null
  val scale = min(
    availableWidth / unscaled.displayBounds.width,
    availableHeight / unscaled.displayBounds.height,
  ).coerceAtMost(1f)
  if (!scale.isFinite() || scale <= 0f) return null
  return NativePdfPageTransform(pdfWidth, pdfHeight, rotationDegrees, scale, scale)
}
