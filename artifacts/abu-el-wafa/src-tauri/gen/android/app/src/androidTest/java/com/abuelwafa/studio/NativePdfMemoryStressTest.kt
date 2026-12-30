package com.abuelwafa.studio

import android.os.Debug
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import java.io.File
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativePdfMemoryStressTest {
  @Test
  fun largePdfScrollingAndRepeatedOcrStayWithinRasterAndMemoryBounds() {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val context = instrumentation.targetContext
    PDFBoxResourceLoader.init(context)
    val pageCount = 180
    val file = File(context.cacheDir, "native-pdf-memory-${UUID.randomUUID()}.pdf")
    PDDocument().use { document ->
      repeat(pageCount) {
        document.addPage(PDPage(PDRectangle(612f, 792f)))
      }
      document.save(file)
    }

    val pageReady = CountDownLatch(1)
    val viewReference = AtomicReference<NativePdfReaderView?>()
    instrumentation.runOnMainSync {
      val view = NativePdfReaderView(
        context,
        file,
        1,
        emptyMap(),
        "{}",
        { _, _, _, _ -> },
        { _, _, _ -> },
        { _, _, _ -> },
        onPageChanged = { _, count -> if (count == pageCount) pageReady.countDown() },
      )
      view.layout(0, 0, 800, 1_200)
      viewReference.set(view)
    }

    val view = viewReference.get()
    assertNotNull(view)
    assertTrue("The native renderer did not open the test PDF.", pageReady.await(20, TimeUnit.SECONDS))

    val baselinePssKb = Debug.getPss()
    var peakPssKb = baselinePssKb
    repeat(48) { index ->
      val pageNumber = (index * 7 % pageCount) + 1
      val complete = CountDownLatch(1)
      val error = AtomicReference<String?>()
      val imageLength = AtomicReference(0)
      instrumentation.runOnMainSync {
        val currentView = viewReference.get() ?: return@runOnMainSync
        assertTrue(currentView.scrollToAnchor(pageNumber, (index % 4) / 4f))
        assertTrue(
          currentView.renderTextRegionAsOcrImage(
            pageNumber,
            NativePdfTextRegion(0.1f, 0.1f, 0.9f, 0.9f),
          ) { image, failure ->
            error.set(failure)
            imageLength.set(image?.length ?: 0)
            complete.countDown()
          },
        )
      }
      assertTrue("Timed out waiting for local OCR rasterization.", complete.await(20, TimeUnit.SECONDS))
      assertTrue(error.get() ?: "No OCR image was returned.", error.get().isNullOrEmpty())
      assertTrue("OCR raster exceeded its transfer cap.", imageLength.get() in 1..4_000_000)
      peakPssKb = maxOf(peakPssKb, Debug.getPss())
    }

    instrumentation.runOnMainSync { viewReference.get()?.release() }
    file.delete()
    assertTrue(
      "Native PDF/OCR memory grew by more than 160 MiB: ${(peakPssKb - baselinePssKb) / 1024} MiB",
      peakPssKb - baselinePssKb < 160 * 1024,
    )
  }
}
