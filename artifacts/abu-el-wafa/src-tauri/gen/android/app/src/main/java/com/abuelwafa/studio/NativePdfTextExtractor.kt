package com.abuelwafa.studio

import android.content.Context
import android.graphics.RectF
import com.tom_roush.pdfbox.Loader
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.text.PDFTextStripperByArea
import java.io.File

internal data class NativePdfTextRegion(
  val left: Float,
  val top: Float,
  val right: Float,
  val bottom: Float,
  val quadPoints: List<Float>? = null,
)

internal object NativePdfTextExtractor {
  private const val REGION_NAME = "native-selection"
  private const val MAX_TEXT_LENGTH = 12_000

  fun normalizeRegion(
    points: List<Float>,
    pageWidth: Int,
    pageHeight: Int,
  ): NativePdfTextRegion? {
    if (pageWidth <= 0 || pageHeight <= 0 || points.size !in 6..2_400 || points.size % 2 != 0) return null
    if (points.any { !it.isFinite() }) return null
    val xs = points.filterIndexed { index, _ -> index % 2 == 0 }
    val ys = points.filterIndexed { index, _ -> index % 2 == 1 }
    val left = (xs.minOrNull() ?: return null).coerceIn(0f, pageWidth.toFloat())
    val top = (ys.minOrNull() ?: return null).coerceIn(0f, pageHeight.toFloat())
    val right = (xs.maxOrNull() ?: return null).coerceIn(0f, pageWidth.toFloat())
    val bottom = (ys.maxOrNull() ?: return null).coerceIn(0f, pageHeight.toFloat())
    if (right - left < 1f || bottom - top < 1f) return null
    return NativePdfTextRegion(
      left = left / pageWidth,
      top = top / pageHeight,
      right = right / pageWidth,
      bottom = bottom / pageHeight,
    )
  }

  fun normalizeOcrRegion(
    points: List<Float>,
    pageWidth: Int,
    pageHeight: Int,
  ): NativePdfTextRegion? {
    val bounds = normalizeRegion(points, pageWidth, pageHeight) ?: return null
    if (points.size != 8) return bounds

    val normalizedQuad = points.mapIndexed { index, value ->
      val limit = if (index % 2 == 0) pageWidth.toFloat() else pageHeight.toFloat()
      value.coerceIn(0f, limit) / limit
    }
    if (!isValidOcrQuadrilateral(normalizedQuad, pageWidth, pageHeight)) return null
    return bounds.copy(quadPoints = normalizedQuad)
  }

  private fun isValidOcrQuadrilateral(points: List<Float>, pageWidth: Int, pageHeight: Int): Boolean {
    if (points.size != 8) return false
    val coordinates = points.mapIndexed { index, value ->
      value * if (index % 2 == 0) pageWidth else pageHeight
    }
    val crossProducts = (0 until 4).map { index ->
      val current = index * 2
      val next = ((index + 1) % 4) * 2
      val afterNext = ((index + 2) % 4) * 2
      val firstX = coordinates[next] - coordinates[current]
      val firstY = coordinates[next + 1] - coordinates[current + 1]
      val secondX = coordinates[afterNext] - coordinates[next]
      val secondY = coordinates[afterNext + 1] - coordinates[next + 1]
      firstX * secondY - firstY * secondX
    }
    if (crossProducts.any { !it.isFinite() || kotlin.math.abs(it) < 1f }) return false
    val allPositive = crossProducts.all { it > 0f }
    val allNegative = crossProducts.all { it < 0f }
    if (!allPositive && !allNegative) return false

    var twiceArea = 0f
    for (index in 0 until 4) {
      val current = index * 2
      val next = ((index + 1) % 4) * 2
      twiceArea += coordinates[current] * coordinates[next + 1] -
        coordinates[next] * coordinates[current + 1]
    }
    return kotlin.math.abs(twiceArea) >= 2f
  }

  fun extract(
    context: Context,
    pdfFile: File,
    pageNumber: Int,
    region: NativePdfTextRegion,
  ): String {
    require(pdfFile.isFile && pdfFile.canRead()) { "ملف PDF غير متاح للاستخراج المحلي." }
    require(pageNumber > 0) { "رقم الصفحة غير صالح." }
    PDFBoxResourceLoader.init(context.applicationContext)
    return Loader.loadPDF(pdfFile).use { document ->
      require(pageNumber <= document.numberOfPages) { "رقم الصفحة خارج نطاق الملف." }
      val page = document.getPage(pageNumber - 1)
      val cropBox = page.cropBox
      val rect = RectF(
        region.left.coerceIn(0f, 1f) * cropBox.width,
        region.top.coerceIn(0f, 1f) * cropBox.height,
        region.right.coerceIn(0f, 1f) * cropBox.width,
        region.bottom.coerceIn(0f, 1f) * cropBox.height,
      )
      if (rect.width() < 1f || rect.height() < 1f) return@use ""
      val stripper = PDFTextStripperByArea()
      stripper.addRegion(REGION_NAME, rect)
      stripper.extractRegions(page)
      stripper.getTextForRegion(REGION_NAME)
        .replace('\u0000', ' ')
        .trim()
        .take(MAX_TEXT_LENGTH)
    }
  }
}
