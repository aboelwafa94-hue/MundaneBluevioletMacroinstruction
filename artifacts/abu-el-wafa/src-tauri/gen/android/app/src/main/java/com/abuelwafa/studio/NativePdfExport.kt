package com.abuelwafa.studio

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

internal object NativePdfExportOptions {
  fun parsePageRange(value: String, pageCount: Int): List<Int> {
    require(pageCount in 1..MAX_DOCUMENT_PAGES) { "عدد صفحات PDF غير صالح." }
    val selected = sortedSetOf<Int>()
    val terms = value.split(',', '،').map(String::trim).filter(String::isNotEmpty)
    require(terms.isNotEmpty()) { "اكتب رقم صفحة أو نطاق صفحات." }

    terms.forEach { term ->
      val parts = term.split('-').map(String::trim)
      require(parts.size in 1..2 && parts.all { it.matches(Regex("\\d{1,6}")) }) {
        "صيغة الصفحات غير صالحة. استخدم مثلًا: 1-3، 5."
      }
      val first = parts[0].toInt()
      val last = parts.getOrNull(1)?.toInt() ?: first
      require(first in 1..pageCount && last in 1..pageCount && first <= last) {
        "يوجد رقم صفحة خارج نطاق الملف."
      }
      for (page in first..last) selected += page
    }

    require(selected.isNotEmpty()) { "لم يتم تحديد أي صفحات." }
    return selected.toList()
  }

  private const val MAX_DOCUMENT_PAGES = 100_000
}

/**
 * Builds a separate, flattened PDF copy using Android's PdfRenderer/PdfDocument.
 * The source file and the canonical annotation records are never modified.
 */
internal class NativePdfExportService(private val context: Context) {
  fun export(
    sourceFile: File,
    pageNumbers: List<Int>,
    annotationsForPage: (Int) -> List<JSONObject>,
    annotationAssets: Map<String, File>,
    highlightBehindInk: Boolean,
    pageRotationForPage: (Int) -> Float,
    pendingAnnotationJournalJson: String,
    annotationDocId: String,
    annotationLayer: String,
    onProgress: (Int, Int) -> Unit,
  ): File {
    require(sourceFile.isFile && sourceFile.canRead()) { "ملف PDF الأصلي غير متاح." }
    require(pageNumbers.isNotEmpty() && pageNumbers.size <= MAX_EXPORT_PAGES) {
      "عدد صفحات التصدير غير صالح."
    }
    require(pageNumbers.all { it > 0 } && pageNumbers.distinct().size == pageNumbers.size) {
      "قائمة صفحات التصدير غير صالحة."
    }
    require(annotationDocId.isNotBlank()) { "معرّف مستند التعليقات غير متاح." }
    require(annotationLayer == "page" || annotationLayer == "board") { "طبقة التعليقات غير صالحة." }

    val output = File.createTempFile("native-annotated-", ".pdf", context.cacheDir)
    var completed = false
    try {
      val descriptor = ParcelFileDescriptor.open(sourceFile, ParcelFileDescriptor.MODE_READ_ONLY)
      val renderer = PdfRenderer(descriptor)
      val document = PdfDocument()
      try {
        require(pageNumbers.all { it <= renderer.pageCount }) { "رقم صفحة خارج نطاق الملف." }
        pageNumbers.forEachIndexed { outputIndex, pageNumber ->
          val sourcePage = renderer.openPage(pageNumber - 1)
          try {
            val pageWidth = sourcePage.width
            val pageHeight = sourcePage.height
            require(pageWidth > 0 && pageHeight > 0
              && pageWidth <= MAX_PAGE_DIMENSION && pageHeight <= MAX_PAGE_DIMENSION
            ) { "مقاس إحدى الصفحات لا يسمح بالتصدير الآمن." }

            val rotation = normalizeNativePdfRotation(pageRotationForPage(pageNumber))
            val pageTransform = NativePdfPageTransform(
              pageWidth.toFloat(),
              pageHeight.toFloat(),
              rotation,
              1f,
              1f,
            )
            val displayWidth = pageTransform.displayBounds.width
            val displayHeight = pageTransform.displayBounds.height
            val outputScale = min(1f, MAX_PAGE_DIMENSION.toFloat() / max(displayWidth, displayHeight))
            val outputWidth = max(1, ceil(displayWidth * outputScale).toInt())
            val outputHeight = max(1, ceil(displayHeight * outputScale).toInt())
            val requestedRasterScale = min(MAX_RENDER_SCALE, MAX_RENDER_EDGE.toFloat() / max(pageWidth, pageHeight))
            val rasterScale = max(MIN_RENDER_SCALE, requestedRasterScale)
            val bitmapWidth = max(1, ceil(pageWidth * rasterScale).toInt())
            val bitmapHeight = max(1, ceil(pageHeight * rasterScale).toInt())
            require(bitmapWidth.toLong() * bitmapHeight <= MAX_RENDER_PIXELS) {
              "إحدى الصفحات أكبر من حد التصدير الآمن."
            }

            val pageBitmap = Bitmap.createBitmap(bitmapWidth, bitmapHeight, Bitmap.Config.ARGB_8888)
            try {
              pageBitmap.eraseColor(Color.WHITE)
              val renderMatrix = Matrix().apply { setScale(rasterScale, rasterScale) }
              sourcePage.render(
                pageBitmap,
                null,
                renderMatrix,
                PdfRenderer.Page.RENDER_MODE_FOR_PRINT,
              )

              val pageInfo = PdfDocument.PageInfo.Builder(outputWidth, outputHeight, outputIndex + 1).create()
              val outputPage = document.startPage(pageInfo)
              try {
                val canvas = outputPage.canvas
                canvas.save()
                canvas.scale(outputWidth / displayWidth, outputHeight / displayHeight)
                canvas.concat(Matrix().apply { setValues(pageTransform.canvasMatrixValues()) })
                canvas.drawBitmap(
                  pageBitmap,
                  null,
                  RectF(0f, 0f, pageWidth.toFloat(), pageHeight.toFloat()),
                  Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG),
                )
                val imageCache = ExportImageCache(annotationAssets)
                try {
                  NativePdfAnnotationRenderer(imageCache::bitmapFor)
                    .draw(
                      canvas,
                      NativePdfExportJournal.mergePageAnnotations(
                        annotationsForPage(pageNumber),
                        pendingAnnotationJournalJson,
                        annotationDocId,
                        annotationLayer,
                        pageNumber,
                      ),
                      highlightBehindInk,
                    )
                } finally {
                  imageCache.recycle()
                }
                canvas.restore()
              } finally {
                document.finishPage(outputPage)
              }
            } finally {
              pageBitmap.recycle()
            }
          } finally {
            sourcePage.close()
          }
          onProgress(outputIndex + 1, pageNumbers.size)
        }

        FileOutputStream(output).buffered().use(document::writeTo)
      } finally {
        document.close()
        renderer.close()
      }
      require(output.isFile && output.length() > 0L) { "تعذر إنشاء ملف PDF الناتج." }
      completed = true
      return output
    } catch (error: OutOfMemoryError) {
      throw IOException("الذاكرة المتاحة لا تكفي لتصدير هذه الصفحات.", error)
    } finally {
      if (!completed) output.delete()
    }
  }

  private class ExportImageCache(private val assets: Map<String, File>) {
    private val bitmaps = linkedMapOf<String, Bitmap>()
    private var allocatedBytes = 0L

    fun bitmapFor(key: String): Bitmap {
      bitmaps[key]?.let { return it }
      val decoded = if (key.startsWith("asset:")) {
        val file = assets[key.removePrefix("asset:")]
          ?: throw IOException("ملف صورة تعليق غير متاح للتصدير.")
        decodeNativePdfAnnotationImage(file)
      } else {
        decodeNativePdfAnnotationImage(key)
      } ?: throw IOException("تعذر قراءة صورة محفوظة داخل التعليقات.")

      val bytes = decoded.allocationByteCount.toLong()
      if (allocatedBytes + bytes > MAX_ANNOTATION_IMAGE_BYTES_PER_PAGE) {
        decoded.recycle()
        throw IOException("تجاوزت صور التعليقات حد الذاكرة الآمن لهذه الصفحة.")
      }
      bitmaps[key] = decoded
      allocatedBytes += bytes
      return decoded
    }

    fun recycle() {
      bitmaps.values.forEach { bitmap -> if (!bitmap.isRecycled) bitmap.recycle() }
      bitmaps.clear()
      allocatedBytes = 0L
    }
  }

  private companion object {
    const val MAX_PAGE_DIMENSION = 14_400
    const val MAX_RENDER_EDGE = 2_400f
    const val MAX_RENDER_SCALE = 2.5f
    const val MIN_RENDER_SCALE = 0.25f
    const val MAX_RENDER_PIXELS = 5_760_000L
    const val MAX_ANNOTATION_IMAGE_BYTES_PER_PAGE = 48L * 1024L * 1024L
    const val MAX_EXPORT_PAGES = 100_000
  }
}
