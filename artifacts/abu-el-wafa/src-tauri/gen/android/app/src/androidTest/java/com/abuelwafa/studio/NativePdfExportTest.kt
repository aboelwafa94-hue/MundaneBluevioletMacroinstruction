package com.abuelwafa.studio

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativePdfExportTest {
  @Test
  fun exportsTheRequestedPageWithNativeAnnotationsAndLeavesSourceUntouched() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val source = File(context.cacheDir, "native-export-source-${System.nanoTime()}.pdf")
    val sourcePdf = PdfDocument()
    try {
      val sourcePage = sourcePdf.startPage(PdfDocument.PageInfo.Builder(200, 200, 1).create())
      sourcePage.canvas.drawColor(Color.WHITE)
      sourcePdf.finishPage(sourcePage)
      source.outputStream().use(sourcePdf::writeTo)
    } finally {
      sourcePdf.close()
    }
    val sourceSize = source.length()
    val annotations = listOf(
      JSONObject()
        .put("id", "export-test-pen")
        .put("type", "pen")
        .put("color", "#e02020")
        .put("width", 10)
        .put("opacity", 1.0)
        .put("points", JSONArray().put(40).put(80).put(160).put(80)),
    )

    var generated: File? = null
    try {
      generated = NativePdfExportService(context).export(
        sourceFile = source,
        pageNumbers = listOf(1),
        annotationsForPage = { annotations },
        annotationAssets = emptyMap(),
        highlightBehindInk = false,
        onProgress = { _, _ -> },
      )
      assertTrue(generated!!.isFile && generated!!.length() > 0)

      ParcelFileDescriptor.open(generated!!, ParcelFileDescriptor.MODE_READ_ONLY).use { descriptor ->
        PdfRenderer(descriptor).use { renderer ->
          assertEquals(1, renderer.pageCount)
          renderer.openPage(0).use { page ->
            val bitmap = Bitmap.createBitmap(200, 200, Bitmap.Config.ARGB_8888)
            try {
              bitmap.eraseColor(Color.TRANSPARENT)
              page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
              val strokePixel = bitmap.getPixel(100, 80)
              assertTrue(
                "The exported page should contain the native red annotation.",
                Color.red(strokePixel) > 150 && Color.green(strokePixel) < 100 && Color.blue(strokePixel) < 100,
              )
              assertEquals("The untouched page background should remain white.", Color.WHITE, bitmap.getPixel(20, 20))
            } finally {
              bitmap.recycle()
            }
          }
        }
      }
      assertEquals("Native export must not modify the source PDF.", sourceSize, source.length())
    } finally {
      generated?.delete()
      source.delete()
    }
  }
}
