package com.abuelwafa.studio

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min

/** Builds a one-page paper surface for the native annotation renderer. */
internal object NativeMiniWhiteboardPdfFactory {
  fun create(
    context: Context,
    extension: JSONObject,
    pageWidth: Int,
    displayHeight: Float,
  ): File {
    require(pageWidth in 1..20_000 && displayHeight.isFinite() && displayHeight in 1f..4096f) {
      "Mini Whiteboard dimensions are invalid."
    }
    val width = pageWidth
    val height = displayHeight.toInt().coerceAtLeast(1)
    val document = PdfDocument()
    var image: Bitmap? = null
    val file = File(context.cacheDir, "mini-whiteboard-${java.util.UUID.randomUUID()}.pdf")
    try {
      val imageData = extension.optString("backgroundImageDataUrl")
      if (imageData.isNotBlank()) {
        image = decodeImage(imageData)
          ?: throw IllegalArgumentException("Mini Whiteboard background image is invalid or exceeds its local size limit.")
      }
      val pageInfo = PdfDocument.PageInfo.Builder(width, height, 1).create()
      val page = document.startPage(pageInfo)
      drawPaper(page.canvas, extension, width, height, image)
      document.finishPage(page)
      FileOutputStream(file, false).use(document::writeTo)
      return file
    } catch (error: Exception) {
      file.delete()
      throw error
    } finally {
      image?.recycle()
      document.close()
    }
  }

  private fun drawPaper(canvas: Canvas, extension: JSONObject, width: Int, height: Int, image: Bitmap?) {
    val background = safeColor(extension.optString("backgroundColor"), Color.WHITE)
    val lineColor = safeColor(extension.optString("lineColor"), Color.rgb(169, 201, 200))
    val template = extension.optString("template", "blank")
    val spacing = extension.optDouble("lineSpacing", 28.0).toFloat().coerceIn(12f, 96f)
    val alpha = (extension.optDouble("lineOpacity", 46.0).toInt().coerceIn(0, 100) * 255 / 100)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    canvas.drawColor(background)
    image?.let { drawBackgroundImage(canvas, it, extension.optString("backgroundImageFit", "cover"), width, height, paint) }

    paint.color = lineColor
    paint.alpha = alpha
    paint.strokeWidth = 0.8f
    when (template) {
      "ruled" -> {
        var y = spacing
        while (y < height) {
          canvas.drawLine(0f, y, width.toFloat(), y, paint)
          y += spacing
        }
      }
      "grid" -> {
        var x = spacing
        while (x < width) {
          canvas.drawLine(x, 0f, x, height.toFloat(), paint)
          x += spacing
        }
        var y = spacing
        while (y < height) {
          canvas.drawLine(0f, y, width.toFloat(), y, paint)
          y += spacing
        }
      }
      "dot-grid" -> {
        paint.style = Paint.Style.FILL
        var y = spacing / 2f
        while (y < height) {
          var x = spacing / 2f
          while (x < width) {
            canvas.drawCircle(x, y, 0.9f, paint)
            x += spacing
          }
          y += spacing
        }
      }
    }
    val watermark = extension.optString("watermarkText").take(80)
    if (watermark.isNotBlank()) {
      paint.alpha = 74
      paint.color = lineColor
      paint.textSize = min(18f, max(10f, width / 32f))
      canvas.drawText(watermark, 14f, min(height - 10f, paint.textSize + 8f), paint)
    }
  }

  private fun drawBackgroundImage(canvas: Canvas, image: Bitmap, fit: String, width: Int, height: Int, paint: Paint) {
    val sourceWidth = image.width.toFloat().coerceAtLeast(1f)
    val sourceHeight = image.height.toFloat().coerceAtLeast(1f)
    val sx = width / sourceWidth
    val sy = height / sourceHeight
    val scale = when (fit) {
      "contain" -> min(sx, sy)
      "original" -> 1f
      "fill" -> -1f
      else -> max(sx, sy)
    }
    val target = if (scale < 0f) RectF(0f, 0f, width.toFloat(), height.toFloat()) else {
      val targetWidth = sourceWidth * scale
      val targetHeight = sourceHeight * scale
      val targetTop = if (fit == "contain") (height - targetHeight) / 2f else 0f
      RectF((width - targetWidth) / 2f, targetTop, (width + targetWidth) / 2f, targetTop + targetHeight)
    }
    canvas.save()
    canvas.clipRect(0f, 0f, width.toFloat(), height.toFloat())
    canvas.drawBitmap(image, null, target, paint)
    canvas.restore()
  }

  private fun decodeImage(dataUrl: String): Bitmap? {
    if (!dataUrl.startsWith("data:image/") || dataUrl.length > MAX_BACKGROUND_IMAGE_BASE64_CHARS) return null
    val separator = dataUrl.indexOf(',')
    if (separator < 0) return null
    val bytes = runCatching { Base64.decode(dataUrl.substring(separator + 1), Base64.DEFAULT) }.getOrNull() ?: return null
    if (bytes.isEmpty() || bytes.size > MAX_BACKGROUND_IMAGE_BYTES) return null
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    val sampleSize = calculateInSampleSize(bounds.outWidth, bounds.outHeight)
    return BitmapFactory.decodeByteArray(
      bytes,
      0,
      bytes.size,
      BitmapFactory.Options().apply {
        inSampleSize = sampleSize
        inPreferredConfig = Bitmap.Config.ARGB_8888
      },
    )
  }

  private fun calculateInSampleSize(width: Int, height: Int): Int {
    var sample = 1
    while (sample < MAX_BITMAP_SAMPLE && (
      width / sample > MAX_DECODED_IMAGE_EDGE || height / sample > MAX_DECODED_IMAGE_EDGE ||
      width.toLong() / sample * (height.toLong() / sample) > MAX_DECODED_IMAGE_PIXELS
    )) sample *= 2
    return sample
  }

  private fun safeColor(value: String, fallback: Int): Int =
    runCatching { Color.parseColor(value) }.getOrDefault(fallback)

  private const val MAX_BACKGROUND_IMAGE_BYTES = 2 * 1024 * 1024
  private const val MAX_BACKGROUND_IMAGE_BASE64_CHARS = MAX_BACKGROUND_IMAGE_BYTES * 4 / 3 + 16
  private const val MAX_DECODED_IMAGE_EDGE = 4096
  private const val MAX_DECODED_IMAGE_PIXELS = 4L * 1024L * 1024L
  private const val MAX_BITMAP_SAMPLE = 1 shl 29
}
