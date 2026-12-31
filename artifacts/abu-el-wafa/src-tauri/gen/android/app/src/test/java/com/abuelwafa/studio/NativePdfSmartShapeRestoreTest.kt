package com.abuelwafa.studio

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativePdfSmartShapeRestoreTest {
  @Test
  fun restoresOnlyTheUnchangedRecognitionWithinItsShortWindow() {
    val recognized = """{"id":"stroke-1","type":"polyline","points":[1,2,3,4]}"""
    val candidate = NativePdfSmartShapeRestore(
      pageIndex = 0,
      objectId = "stroke-1",
      originalJson = """{"id":"stroke-1","type":"pen","points":[1,2,3,4]}""",
      recognizedJson = recognized,
      expiresAtUptimeMillis = 5_000L,
    )

    assertTrue(canRestoreNativePdfSmartShape(candidate, "stroke-1", recognized, 4_999L))
    assertFalse(canRestoreNativePdfSmartShape(candidate, "stroke-1", recognized, 5_000L))
    assertFalse(
      canRestoreNativePdfSmartShape(
        candidate,
        "stroke-1",
        """{"id":"stroke-1","type":"polyline","points":[1,2,3,5]}""",
        4_999L,
      ),
    )
    assertFalse(
      canRestoreNativePdfSmartShape(
        candidate,
        "different",
        """{"id":"different","type":"polyline","points":[1,2,3,4]}""",
        4_999L,
      ),
    )
    assertFalse(canRestoreNativePdfSmartShape(candidate, null, null, 4_999L))
  }
}
