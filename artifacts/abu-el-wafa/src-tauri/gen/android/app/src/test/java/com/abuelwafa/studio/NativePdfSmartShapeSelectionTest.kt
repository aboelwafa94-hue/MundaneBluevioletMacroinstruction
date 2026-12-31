package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Test

class NativePdfSmartShapeSelectionTest {
  @Test
  fun restoresTheInkToolThatMatchesTheOriginalBrush() {
    assertEquals("highlight", nativePdfSmartShapeResumeTool("highlight", "pen"))
    assertEquals("highlight", nativePdfSmartShapeResumeTool("pen", "marker"))
    assertEquals("pencil", nativePdfSmartShapeResumeTool("pen", "pencil"))
    assertEquals("pencil", nativePdfSmartShapeResumeTool("pen", "pencil-2b"))
    assertEquals("pen", nativePdfSmartShapeResumeTool("pen", "fountain"))
  }
}
