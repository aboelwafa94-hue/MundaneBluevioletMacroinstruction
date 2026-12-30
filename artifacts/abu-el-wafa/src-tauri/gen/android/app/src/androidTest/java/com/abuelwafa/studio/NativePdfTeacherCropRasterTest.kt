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
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativePdfTeacherCropRasterTest {
  @Test
  fun freehandCropKeepsPixelsInsideAndMakesPixelsOutsideTransparent() {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val context = instrumentation.targetContext
    val file = File(context.cacheDir, "teacher-crop-raster-${System.nanoTime()}.pdf")
    val pdf = PdfDocument()
    val pageInfo = PdfDocument.PageInfo.Builder(200, 200, 1).create()
    val page = pdf.startPage(pageInfo)
    page.canvas.drawColor(Color.WHITE)
    page.canvas.drawRect(0f, 0f, 200f, 200f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.rgb(40, 100, 180)
    })
    pdf.finishPage(page)
    file.outputStream().use { output -> pdf.writeTo(output) }
    pdf.close()

    val opened = CountDownLatch(1)
    val finished = CountDownLatch(1)
    val result = AtomicReference<String?>()
    val failure = AtomicReference<String?>()
    val reader = AtomicReference<NativePdfReaderView>()
    try {
      instrumentation.runOnMainSync {
        val view = NativePdfReaderView(
          context = context,
          file = file,
          initialPage = 1,
          initialAnnotations = emptyMap(),
          penStyleJson = JSONObject().toString(),
          onAnnotationOperationCommitted = { _, _, _, _ -> },
          onTextRequested = { _, _, _ -> },
          onQuestionRequested = { _, _, _ -> },
          onPageChanged = { _, _ -> opened.countDown() },
        )
        reader.set(view)
        view.measure(
          View.MeasureSpec.makeMeasureSpec(512, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(512, View.MeasureSpec.EXACTLY),
        )
        view.layout(0, 0, 512, 512)
      }

      assertTrue("Native PDF renderer did not open the fixture.", opened.await(10, TimeUnit.SECONDS))
      val points = listOf(30f, 30f, 130f, 30f, 30f, 130f)
      assertTrue(
        "Native renderer rejected a valid freehand crop.",
        reader.get().renderTeacherCrop(1, points, 200, 200) { image, error ->
          result.set(image)
          failure.set(error)
          finished.countDown()
        },
      )
      assertTrue("Native crop did not finish.", finished.await(10, TimeUnit.SECONDS))
      assertNull(failure.get())

      val encoded = result.get()
      assertNotNull("Native crop returned no image.", encoded)
      val bytes = Base64.decode(encoded, Base64.NO_WRAP)
      val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
      assertNotNull("Native crop returned invalid PNG data.", bitmap)
      val cropBitmap = bitmap!!
      try {
        assertEquals(
          "The crop should retain the selected square's proportions.",
          1f,
          cropBitmap.width.toFloat() / cropBitmap.height.toFloat(),
          0.01f,
        )
        val upperInside = cropBitmap.getPixel(cropBitmap.width * 75 / 100, cropBitmap.height * 5 / 100)
        val lowerInside = cropBitmap.getPixel(cropBitmap.width * 10 / 100, cropBitmap.height * 75 / 100)
        val outside = cropBitmap.getPixel(cropBitmap.width * 9 / 10, cropBitmap.height * 9 / 10)
        val expectedPageColor = Color.rgb(40, 100, 180)
        assertEquals("The upper selected point should map to the expected PDF content.", expectedPageColor, upperInside)
        assertEquals("The lower selected point should map to the expected PDF content.", expectedPageColor, lowerInside)
        assertEquals("A pixel outside the selected region should be transparent.", 0, Color.alpha(outside))
      } finally {
        cropBitmap.recycle()
      }
    } finally {
      reader.get()?.let { view -> instrumentation.runOnMainSync { view.release() } }
      file.delete()
    }
  }
}
