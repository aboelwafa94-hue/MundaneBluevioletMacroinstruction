package com.abuelwafa.studio

import org.json.JSONObject
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativePdfSmartShapeRestoreTest {
  @Test
  fun restoresOnlyTheUnchangedRecognitionWithinItsShortWindow() {
    val recognized = JSONObject("""{"id":"stroke-1","type":"polyline","points":[1,2,3,4]}""")
    val candidate = NativePdfSmartShapeRestore(
      pageIndex = 0,
      objectId = "stroke-1",
      original = JSONObject("""{"id":"stroke-1","type":"pen","points":[1,2,3,4]}"""),
      recognized = JSONObject(recognized.toString()),
      expiresAtUptimeMillis = 5_000L,
    )

    assertTrue(canRestoreNativePdfSmartShape(candidate, JSONObject(recognized.toString()), 4_999L))
    assertFalse(canRestoreNativePdfSmartShape(candidate, JSONObject(recognized.toString()), 5_000L))
    assertFalse(
      canRestoreNativePdfSmartShape(
        candidate,
        JSONObject("""{"id":"stroke-1","type":"polyline","points":[1,2,3,5]}"""),
        4_999L,
      ),
    )
    assertFalse(
      canRestoreNativePdfSmartShape(
        candidate,
        JSONObject("""{"id":"different","type":"polyline","points":[1,2,3,4]}"""),
        4_999L,
      ),
    )
  }
}
