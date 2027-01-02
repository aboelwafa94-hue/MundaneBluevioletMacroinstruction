package com.abuelwafa.studio

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativePdfExportTest {
  @Test
  fun exportsUnannotatedPdfPagesWithOriginalDimensionsAndDoesNotModifySource() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val source = createPdf(context.cacheDir, listOf(200 to 100, 120 to 180))
    val sourceDigest = source.sha256()
    var generated: File? = null
    try {
      generated = export(source, listOf(1, 2))

      withRenderer(generated!!) { renderer ->
        assertEquals(2, renderer.pageCount)
        renderer.openPage(0).use { page ->
          assertEquals(200, page.width)
          assertEquals(100, page.height)
        }
        renderer.openPage(1).use { page ->
          assertEquals(120, page.width)
          assertEquals(180, page.height)
        }
      }
      assertEquals("The source PDF bytes must stay unchanged.", sourceDigest, source.sha256())
    } finally {
      generated?.delete()
      source.delete()
    }
  }

  @Test
  fun exportsPenArabicTextShapesAndImagesInNativePageCoordinates() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val source = createPdf(context.cacheDir, listOf(240 to 180))
    val sourceDigest = source.sha256()
    val image = solidPng(Color.rgb(20, 180, 70))
    val imageData = "data:image/png;base64," + Base64.encodeToString(image, Base64.NO_WRAP)
    val annotations = listOf(
      JSONObject()
        .put("id", "export-highlight")
        .put("type", "highlight")
        .put("color", "#f5d742")
        .put("width", 20)
        .put("opacity", 0.55)
        .put("points", JSONArray().put(40).put(80).put(180).put(80)),
      JSONObject()
        .put("id", "export-pen")
        .put("type", "pen")
        .put("color", "#e02020")
        .put("width", 10)
        .put("opacity", 1.0)
        .put("points", JSONArray().put(40).put(80).put(180).put(80)),
      JSONObject()
        .put("id", "export-rect")
        .put("type", "rect")
        .put("color", "#144cc7")
        .put("width", 4)
        .put("x1", 24)
        .put("y1", 104)
        .put("x2", 80)
        .put("y2", 150),
      JSONObject()
        .put("id", "export-arabic")
        .put("type", "text")
        .put("text", "اللغة العربية")
        .put("color", "#101010")
        .put("size", 22)
        .put("x", 92)
        .put("y", 20)
        .put("width", 130),
      JSONObject()
        .put("id", "export-image")
        .put("type", "image")
        .put("src", imageData)
        .put("x", 180)
        .put("y", 112)
        .put("width", 36)
        .put("height", 36),
    )
    var generated: File? = null
    try {
      generated = export(source, listOf(1), annotations = { annotations }, highlightBehindInk = true)
      withRenderedPage(generated!!, 0) { bitmap ->
        assertColorNear(
          "The native pen stroke should be flattened into the exported PDF.",
          bitmap,
          100,
          80,
          red = 224,
          green = 32,
          blue = 32,
        )
        assertColorNear(
          "The native closed shape should be flattened into the exported PDF.",
          bitmap,
          50,
          104,
          red = 20,
          green = 76,
          blue = 199,
        )
        assertColorNear(
          "The native image annotation should be flattened into the exported PDF.",
          bitmap,
          198,
          130,
          red = 20,
          green = 180,
          blue = 70,
        )
        assertTrue(
          "Arabic annotation glyphs should remain visible after export.",
          countNonWhitePixels(bitmap, 88, 15, 232, 74) > 24,
        )
      }
      assertEquals("The source PDF bytes must stay unchanged.", sourceDigest, source.sha256())
    } finally {
      generated?.delete()
      source.delete()
    }
  }

  @Test
  fun exportsMixedPageSizesAndQuarterTurnRotationsWithoutMovingAnnotations() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val source = createPdf(context.cacheDir, listOf(120 to 200, 200 to 120, 160 to 100))
    val rotations = mapOf(1 to 90f, 2 to 180f, 3 to 270f)
    val annotations = mapOf(
      1 to listOf(redStroke("rotated-90", 20, 30)),
      2 to listOf(redStroke("rotated-180", 20, 20)),
      3 to listOf(redStroke("rotated-270", 20, 20)),
    )
    var generated: File? = null
    try {
      generated = export(
        source,
        listOf(1, 2, 3),
        annotations = { annotations[it].orEmpty() },
        rotations = rotations,
      )
      withRenderer(generated!!) { renderer ->
        assertEquals(3, renderer.pageCount)
        val expectedSizes = listOf(200 to 120, 200 to 120, 100 to 160)
        expectedSizes.forEachIndexed { index, (width, height) ->
          renderer.openPage(index).use { page ->
            assertEquals("Unexpected width on rotated page ${index + 1}.", width, page.width)
            assertEquals("Unexpected height on rotated page ${index + 1}.", height, page.height)
          }
        }
      }

      val expectedPoints = listOf(170 to 20, 180 to 100, 20 to 140)
      expectedPoints.forEachIndexed { index, (x, y) ->
        withRenderedPage(generated!!, index) { bitmap ->
          assertColorNear(
            "Annotation on page ${index + 1} must follow its page rotation.",
            bitmap,
            x,
            y,
            red = 224,
            green = 32,
            blue = 32,
          )
        }
      }
    } finally {
      generated?.delete()
      source.delete()
    }
  }

  @Test
  fun pendingJournalEditsAreIncludedAndRemainAvailableAfterExportAndReopen() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val source = createPdf(context.cacheDir, listOf(200 to 200))
    val docId = "native-export-journal-${System.nanoTime()}"
    val operationId = "native-export-operation-${System.nanoTime()}"
    val annotation = redStroke("journal-pen", 40, 80)
    var firstExport: File? = null
    var reopenedExport: File? = null
    try {
      NativePdfAnnotationJournal.appendOperation(
        context,
        docId,
        1,
        operationId,
        "upsert",
        "journal-pen",
        annotation,
      )
      val pendingJournal = NativePdfAnnotationJournal.readPendingJson(context)

      firstExport = export(
        source,
        listOf(1),
        docId = docId,
        pendingJournalJson = pendingJournal,
      )
      withRenderedPage(firstExport!!, 0) { bitmap ->
        assertColorNear("The pending journal stroke must be exported.", bitmap, 100, 80, 224, 32, 32)
      }

      val pendingAfterFirstExport = JSONArray(NativePdfAnnotationJournal.readPendingJson(context))
      assertTrue(
        "Export must not acknowledge or delete the durable native journal.",
        (0 until pendingAfterFirstExport.length()).any {
          pendingAfterFirstExport.optJSONObject(it)?.optString("id") == operationId
        },
      )

      reopenedExport = export(
        source,
        listOf(1),
        docId = docId,
        pendingJournalJson = NativePdfAnnotationJournal.readPendingJson(context),
      )
      withRenderedPage(reopenedExport!!, 0) { bitmap ->
        assertColorNear("Reopening and exporting again must retain the pending stroke.", bitmap, 100, 80, 224, 32, 32)
      }
    } finally {
      firstExport?.delete()
      reopenedExport?.delete()
      val ids = JSONArray().put(operationId)
      NativePdfAnnotationJournal.acknowledge(context, ids.toString())
      source.delete()
    }
  }

  private fun export(
    source: File,
    pages: List<Int>,
    annotations: (Int) -> List<JSONObject> = { emptyList() },
    rotations: Map<Int, Float> = emptyMap(),
    docId: String = "native-export-test",
    pendingJournalJson: String = "[]",
    highlightBehindInk: Boolean = false,
  ): File {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    return NativePdfExportService(context).export(
      sourceFile = source,
      pageNumbers = pages,
      annotationsForPage = annotations,
      annotationAssets = emptyMap(),
      highlightBehindInk = highlightBehindInk,
      pageRotationForPage = { page -> rotations[page] ?: 0f },
      pendingAnnotationJournalJson = pendingJournalJson,
      annotationDocId = docId,
      annotationLayer = "page",
      onProgress = { _, _ -> },
    )
  }

  private fun createPdf(cacheDir: File, pageSizes: List<Pair<Int, Int>>): File {
    val source = File(cacheDir, "native-export-source-${System.nanoTime()}.pdf")
    val document = PdfDocument()
    try {
      pageSizes.forEachIndexed { index, (width, height) ->
        val page = document.startPage(PdfDocument.PageInfo.Builder(width, height, index + 1).create())
        page.canvas.drawColor(Color.WHITE)
        document.finishPage(page)
      }
      source.outputStream().use(document::writeTo)
    } finally {
      document.close()
    }
    return source
  }

  private fun redStroke(id: String, x: Int, y: Int) = JSONObject()
    .put("id", id)
    .put("type", "pen")
    .put("color", "#e02020")
    .put("width", 10)
    .put("opacity", 1.0)
    .put("points", JSONArray().put(x).put(y).put(x + 80).put(y))

  private fun solidPng(color: Int): ByteArray {
    val bitmap = Bitmap.createBitmap(4, 4, Bitmap.Config.ARGB_8888)
    val output = ByteArrayOutputStream()
    try {
      bitmap.eraseColor(color)
      check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, output))
      return output.toByteArray()
    } finally {
      bitmap.recycle()
      output.close()
    }
  }

  private fun withRenderer(file: File, block: (PdfRenderer) -> Unit) {
    ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { descriptor ->
      PdfRenderer(descriptor).use(block)
    }
  }

  private fun withRenderedPage(file: File, pageIndex: Int, block: (Bitmap) -> Unit) {
    withRenderer(file) { renderer ->
      renderer.openPage(pageIndex).use { page ->
        val bitmap = Bitmap.createBitmap(page.width, page.height, Bitmap.Config.ARGB_8888)
        try {
          bitmap.eraseColor(Color.TRANSPARENT)
          page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          block(bitmap)
        } finally {
          bitmap.recycle()
        }
      }
    }
  }

  private fun assertColorNear(
    message: String,
    bitmap: Bitmap,
    x: Int,
    y: Int,
    red: Int,
    green: Int,
    blue: Int,
  ) {
    assertTrue("$message (pixel outside page: $x,$y)", x in 0 until bitmap.width && y in 0 until bitmap.height)
    val pixel = bitmap.getPixel(x, y)
    assertTrue(
      "$message (actual RGB ${Color.red(pixel)},${Color.green(pixel)},${Color.blue(pixel)})",
      kotlin.math.abs(Color.red(pixel) - red) < 80
        && kotlin.math.abs(Color.green(pixel) - green) < 80
        && kotlin.math.abs(Color.blue(pixel) - blue) < 80,
    )
  }

  private fun countNonWhitePixels(bitmap: Bitmap, left: Int, top: Int, right: Int, bottom: Int): Int {
    var count = 0
    for (y in top.coerceAtLeast(0) until bottom.coerceAtMost(bitmap.height)) {
      for (x in left.coerceAtLeast(0) until right.coerceAtMost(bitmap.width)) {
        val pixel = bitmap.getPixel(x, y)
        if (Color.red(pixel) < 235 || Color.green(pixel) < 235 || Color.blue(pixel) < 235) count++
      }
    }
    return count
  }

  private fun File.sha256(): String = MessageDigest.getInstance("SHA-256")
    .digest(readBytes())
    .joinToString("") { byte -> "%02x".format(byte) }
}
