package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativePdfBookModeTest {
  @Test
  fun rtlAndLtrSwipesMapToTheCorrectPageDirection() {
    assertEquals(1, resolveNativePdfBookPageDelta(80f, 4f, 120L, 48f, "rtl"))
    assertEquals(-1, resolveNativePdfBookPageDelta(-80f, 4f, 120L, 48f, "rtl"))
    assertEquals(-1, resolveNativePdfBookPageDelta(80f, 4f, 120L, 48f, "ltr"))
    assertEquals(1, resolveNativePdfBookPageDelta(-80f, 4f, 120L, 48f, "ltr"))
  }

  @Test
  fun shortVerticalOrInvalidSwipesDoNotTurnThePage() {
    assertNull(resolveNativePdfBookPageDelta(47f, 0f, 100L, 48f))
    assertNull(resolveNativePdfBookPageDelta(90f, 96f, 100L, 48f))
    assertNull(resolveNativePdfBookPageDelta(90f, 0f, 250L, 48f))
    assertNull(resolveNativePdfBookPageDelta(Float.NaN, 0f, 100L, 48f))
    assertNull(resolveNativePdfBookPageDelta(90f, 0f, 100L, 48f, "sideways"))
  }

  @Test
  fun pageSweepOffsetsStayContinuousInBothDirections() {
    val nextAtStart = nativePdfBookTurnOffsets(0f, 800f, 1)!!
    assertEquals(0f, nextAtStart.outgoingX, 0.001f)
    assertEquals(800f, nextAtStart.incomingX, 0.001f)

    val nextAtEnd = nativePdfBookTurnOffsets(1f, 800f, 1)!!
    assertEquals(-800f, nextAtEnd.outgoingX, 0.001f)
    assertEquals(0f, nextAtEnd.incomingX, 0.001f)

    val previousAtHalf = nativePdfBookTurnOffsets(0.5f, 800f, -1)!!
    assertEquals(400f, previousAtHalf.outgoingX, 0.001f)
    assertEquals(-400f, previousAtHalf.incomingX, 0.001f)
    assertNull(nativePdfBookTurnOffsets(Float.NaN, 800f, 1))
  }

  @Test
  fun pageIsCenteredWithoutChangingCanonicalPdfPointMapping() {
    val pageTop = nativePdfBookPageTop(pageHeight = 900f, frameHeight = 1200f, scaleY = 0.5f)!!
    assertEquals(375f, pageTop, 0.001f)

    val original = NativePdfPagePoint(155f, 620f)
    val transform = NativePdfPageTransform(612f, 900f, 90f, 0.75f, 0.5f)
    val screen = transform.pdfToViewport(
      original.x,
      original.y,
      pageLeft = 211f,
      pageTop = pageTop,
      scrollX = 17f,
      scrollY = 33f,
    )
    val restored = transform.viewportToPdf(
      screen.x,
      screen.y,
      pageLeft = 211f,
      pageTop = pageTop,
      scrollX = 17f,
      scrollY = 33f,
    )
    assertEquals(original.x, restored.x, 0.002f)
    assertEquals(original.y, restored.y, 0.002f)
    assertNull(nativePdfBookPageTop(Float.NaN, 1200f, 1f))
  }
}
