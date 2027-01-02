package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Test

class NativePdfExportOptionsTest {
  @Test
  fun parsesArabicAndLatinCommaSeparatedRangesWithoutDuplicates() {
    assertEquals(
      listOf(1, 2, 3, 5, 8, 9),
      NativePdfExportOptions.parsePageRange("1-3، 5, 8-9, 2", 10),
    )
  }

  @Test(expected = IllegalArgumentException::class)
  fun rejectsPagesOutsideTheDocument() {
    NativePdfExportOptions.parsePageRange("2-11", 10)
  }

  @Test(expected = IllegalArgumentException::class)
  fun rejectsReversedRanges() {
    NativePdfExportOptions.parsePageRange("5-2", 10)
  }
}
