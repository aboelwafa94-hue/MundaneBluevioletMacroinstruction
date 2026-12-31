package com.abuelwafa.studio

import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import android.util.Base64
import android.view.View
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativePdfTiltedOcrRegionTest {
  @Test
  fun tiltedRectangleIsRectifiedAndExcludesContentOutsideTheSelection() {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val context = instrumentation.targetContext
    val file = File(context.cacheDir, "tilted-ocr-region-${System.nanoTime()}.pdf")
    val pdf = PdfDocument()
    val page = pdf.startPage(PdfDocument.PageInfo.Builder(240, 240, 1).create())
    page.canvas.drawColor(Color.GREEN)
    page.canvas.save()
    page.canvas.rotate(30f, 120f, 120f)
    page.canvas.drawRect(
      40f,
      90f,
      200f,
      150f,
      Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLUE },
    )
    page.canvas.restore()
    pdf.finishPage(page)
    file.outputStream().use(pdf::writeTo)
    pdf.close()

    val opened = CountDownLatch(1)
    val finished = CountDownLatch(1)
    val imageResult = AtomicReference<String?>()
    val failure = AtomicReference<String?>()
    val reader = AtomicReference<NativePdfReaderView>()
    try {
      instrumentation.runOnMainSync {
        val view = NativePdfReaderView(
          context = context,
          file = file,
          initialPage = 1,
          initialAnnotations = emptyMap(),
          penStyleJson = "{}",
          onAnnotationOperationCommitted = { _, _, _, _ -> },
          onTextRequested = { _, _, _ -> },
          onQuestionRequested = { _, _, _ -> },
          onPageChanged = { _, _ -> opened.countDown() },
        )
        reader.set(view)
        view.measure(
          View.MeasureSpec.makeMeasureSpec(480, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(480, View.MeasureSpec.EXACTLY),
        )
        view.layout(0, 0, 480, 480)
      }
      assertTrue("Native renderer did not open the tilted OCR fixture.", opened.await(10, TimeUnit.SECONDS))

      val radians = Math.toRadians(30.0)
      val corners = listOf(
        -80f to -30f,
        80f to -30f,
        80f to 30f,
        -80f to 30f,
      ).flatMap { (x, y) ->
        listOf(
          (120.0 + x * kotlin.math.cos(radians) - y * kotlin.math.sin(radians)).toFloat(),
          (120.0 + x * kotlin.math.sin(radians) + y * kotlin.math.cos(radians)).toFloat(),
        )
      }
      val region = NativePdfTextExtractor.normalizeOcrRegion(corners, 240, 240)
      assertNotNull("Native OCR rejected a valid tilted selection.", region)
      assertTrue(
        "Native OCR rejected the tilted PDF region.",
        reader.get().renderTextRegionAsOcrImage(1, region!!) { image, error ->
          imageResult.set(image)
          failure.set(error)
          finished.countDown()
        },
      )
      assertTrue("Native OCR region rendering timed out.", finished.await(10, TimeUnit.SECONDS))
      assertNull(failure.get())

      val encoded = imageResult.get()
      assertNotNull("Native OCR did not return an image.", encoded)
      val bytes = Base64.decode(encoded, Base64.NO_WRAP)
      val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
      assertNotNull("Native OCR returned an invalid image.", bitmap)
      val output = bitmap!!
      try {
        assertEquals(
          "The tilted selection should be deskewed to its original 160:60 aspect ratio.",
          160f / 60f,
          output.width.toFloat() / output.height.toFloat(),
          0.08f,
        )
        for ((x, y) in listOf(
          output.width / 2 to output.height / 2,
          output.width / 4 to output.height / 4,
          output.width * 3 / 4 to output.height * 3 / 4,
        )) {
          val pixel = output.getPixel(x, y)
          assertTrue(
            "The rectified image included content outside the selected PDF region: $pixel",
            Color.blue(pixel) > Color.green(pixel) + 80,
          )
        }
      } finally {
        output.recycle()
      }
    } finally {
      reader.get()?.let { view -> instrumentation.runOnMainSync { view.release() } }
      file.delete()
    }
  }
}
