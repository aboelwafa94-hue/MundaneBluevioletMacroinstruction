package com.abuelwafa.studio

internal fun nativePdfTeacherCropPathPoints(
  points: List<Float>,
  sourcePageWidth: Int,
  sourcePageHeight: Int,
  rasterPageWidth: Int,
  rasterPageHeight: Int,
  cropLeft: Int,
  cropTop: Int,
  scale: Float,
): List<Float>? {
  if (points.size !in 6..2_400 || points.size % 2 != 0 || points.any { !it.isFinite() }
    || sourcePageWidth <= 0 || sourcePageHeight <= 0
    || rasterPageWidth <= 0 || rasterPageHeight <= 0
    || cropLeft < 0 || cropTop < 0 || !scale.isFinite() || scale <= 0f
  ) return null

  val mapped = ArrayList<Float>(points.size)
  for (index in points.indices step 2) {
    val pdfX = points[index].coerceIn(0f, sourcePageWidth.toFloat())
    val pdfY = points[index + 1].coerceIn(0f, sourcePageHeight.toFloat())
    mapped.add((pdfX / sourcePageWidth * rasterPageWidth - cropLeft) * scale)
    mapped.add((pdfY / sourcePageHeight * rasterPageHeight - cropTop) * scale)
  }
  return mapped
}
