package com.abuelwafa.studio

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle
import com.tom_roush.pdfbox.pdmodel.font.PDType0Font
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativePdfArabicTextOrderTest {
  @Test
  fun extractedArabicKeepsThePdfLogicalWordOrder() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    PDFBoxResourceLoader.init(context)
    val arabicFont = listOf(
      "/system/fonts/NotoNaskhArabic-Regular.ttf",
      "/system/fonts/NotoSansArabic-Regular.ttf",
    ).map(::File).firstOrNull(File::isFile)
      ?: throw AssertionError("No Android Arabic font is available for the extraction fixture.")
    val expected = "التعليم طريق النجاح"
    val file = File(context.cacheDir, "arabic-text-order-${System.nanoTime()}.pdf")

    PDDocument().use { document ->
      val page = PDPage(PDRectangle(612f, 792f))
      document.addPage(page)
      val font = arabicFont.inputStream().use { PDType0Font.load(document, it, true) }
      PDPageContentStream(document, page).use { stream ->
        stream.beginText()
        stream.setFont(font, 18f)
        stream.newLineAtOffset(48f, 700f)
        stream.showText(expected)
        stream.endText()
      }
      document.save(file)
    }

    val region = NativePdfTextExtractor.normalizeRegion(
      listOf(8f, 8f, 604f, 8f, 604f, 784f, 8f, 784f),
      612,
      792,
    )
    assertNotNull(region)
    val extracted = NativePdfTextExtractor.extract(context, file, 1, region!!)
    assertEquals(expected, extracted)
    file.delete()
  }
}
