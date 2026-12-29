package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NativePdfEraserTest {
  @Test
  fun areaEraseSplitsStraightLineAroundSweep() {
    val runs = NativePdfEraser.eraseLineSegments(
      NativeLineSegment(0.0, 0.0, 100.0, 0.0),
      2.0,
      listOf(NativeEraserSample(50f, 0f, 10f)),
    )

    assertEquals(2, runs.size)
    assertEquals(0.0, runs[0].x1, 0.0001)
    assertEquals(100.0, runs[1].x2, 0.0001)
    assertTrue(runs[0].x2 < 50.0)
    assertTrue(runs[1].x1 > 50.0)
  }

  @Test
  fun areaEraseLeavesUntouchedLineByIdentity() {
    val line = NativeLineSegment(0.0, 0.0, 100.0, 0.0)

    val runs = NativePdfEraser.eraseLineSegments(
      line,
      2.0,
      listOf(NativeEraserSample(50f, 50f, 4f)),
    )

    assertEquals(1, runs.size)
    assertEquals(line, runs.first())
  }

  @Test
  fun areaEraseCanRemoveEntireStraightLine() {
    val runs = NativePdfEraser.eraseLineSegments(
      NativeLineSegment(0.0, 0.0, 100.0, 0.0),
      2.0,
      listOf(NativeEraserSample(50f, 0f, 60f)),
    )

    assertEquals(0, runs.size)
  }
}
