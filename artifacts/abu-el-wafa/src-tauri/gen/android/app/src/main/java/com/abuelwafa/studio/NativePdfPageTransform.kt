package com.abuelwafa.studio

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

internal fun normalizeNativePdfRotation(value: Float): Float {
  if (!value.isFinite()) return 0f
  return ((value % 360f) + 360f) % 360f
}

internal data class NativePdfPagePoint(val x: Float, val y: Float)

internal data class NativePdfPageBounds(val width: Float, val height: Float)

/**
 * Maps one canonical PDF page coordinate space to its rotated, scaled viewport.
 *
 * Annotation points stay in PDF page units. Rotation, fit, zoom, and scrolling
 * are presentation transforms and never rewrite those saved points.
 */
internal class NativePdfPageTransform(
  private val pdfWidth: Float,
  private val pdfHeight: Float,
  rotationDegrees: Float,
  val scaleX: Float,
  val scaleY: Float,
) {
  private val radians = normalizeNativePdfRotation(rotationDegrees) * (PI / 180.0)
  private val cosine = cos(radians).toFloat()
  private val sine = sin(radians).toFloat()
  private val minX: Float
  private val minY: Float
  val displayBounds: NativePdfPageBounds

  init {
    require(pdfWidth.isFinite() && pdfHeight.isFinite() && pdfWidth > 0f && pdfHeight > 0f)
    require(scaleX.isFinite() && scaleY.isFinite() && scaleX > 0f && scaleY > 0f)
    val corners = listOf(
      rotate(0f, 0f),
      rotate(pdfWidth, 0f),
      rotate(0f, pdfHeight),
      rotate(pdfWidth, pdfHeight),
    )
    minX = corners.minOf { it.x }
    minY = corners.minOf { it.y }
    val maxX = corners.maxOf { it.x }
    val maxY = corners.maxOf { it.y }
    displayBounds = NativePdfPageBounds(
      width = max(1f, maxX - minX),
      height = max(1f, maxY - minY),
    )
  }

  fun pdfToDisplay(x: Float, y: Float): NativePdfPagePoint {
    val rotated = rotate(x, y)
    return NativePdfPagePoint(rotated.x - minX, rotated.y - minY)
  }

  fun displayToPdf(x: Float, y: Float): NativePdfPagePoint {
    val translatedX = x + minX
    val translatedY = y + minY
    return NativePdfPagePoint(
      x = (cosine * translatedX + sine * translatedY).coerceIn(0f, pdfWidth),
      y = (-sine * translatedX + cosine * translatedY).coerceIn(0f, pdfHeight),
    )
  }

  fun pdfToViewport(
    x: Float,
    y: Float,
    pageLeft: Float,
    pageTop: Float,
    scrollX: Float,
    scrollY: Float,
  ): NativePdfPagePoint {
    val display = pdfToDisplay(x, y)
    return NativePdfPagePoint(
      x = pageLeft + display.x * scaleX - scrollX,
      y = pageTop + display.y * scaleY - scrollY,
    )
  }

  fun viewportToPdf(
    x: Float,
    y: Float,
    pageLeft: Float,
    pageTop: Float,
    scrollX: Float,
    scrollY: Float,
  ): NativePdfPagePoint {
    val displayX = (x + scrollX - pageLeft) / scaleX
    val displayY = (y + scrollY - pageTop) / scaleY
    return displayToPdf(displayX, displayY)
  }

  fun viewportRectangleToPdf(
    left: Float,
    top: Float,
    right: Float,
    bottom: Float,
    pageLeft: Float,
    pageTop: Float,
    scrollX: Float,
    scrollY: Float,
  ): List<NativePdfPagePoint> {
    val rectangleLeft = min(left, right)
    val rectangleTop = min(top, bottom)
    val rectangleRight = max(left, right)
    val rectangleBottom = max(top, bottom)
    return listOf(
      rectangleLeft to rectangleTop,
      rectangleRight to rectangleTop,
      rectangleRight to rectangleBottom,
      rectangleLeft to rectangleBottom,
    ).map { (x, y) ->
      viewportToPdf(x, y, pageLeft, pageTop, scrollX, scrollY)
    }
  }

  /** Android Matrix values mapping PDF points to local canvas pixels. */
  fun canvasMatrixValues(): FloatArray = floatArrayOf(
    cosine * scaleX,
    -sine * scaleX,
    -minX * scaleX,
    sine * scaleY,
    cosine * scaleY,
    -minY * scaleY,
    0f,
    0f,
    1f,
  )

  private fun rotate(x: Float, y: Float) = NativePdfPagePoint(
    x = cosine * x - sine * y,
    y = sine * x + cosine * y,
  )

}
