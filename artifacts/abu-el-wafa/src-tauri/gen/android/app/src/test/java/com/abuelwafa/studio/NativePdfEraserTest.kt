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

  @Test
  fun areaEraseKeepsSingleArrowHeadOnlyOnOriginalTipSegment() {
    val runs = NativePdfEraser.eraseArrowSegments(
      NativeLineSegment(0.0, 0.0, 100.0, 0.0),
      2.0,
      listOf(NativeEraserSample(50f, 0f, 10f)),
      doubleHead = false,
    )

    assertEquals(2, runs.size)
    assertEquals(false, runs[0].hasArrowHead)
    assertEquals(true, runs[1].hasArrowHead)
    assertEquals(false, runs[1].reversedForStartHead)
  }

  @Test
  fun areaErasePreservesDoubleChevronAtBothSurvivingOriginalEnds() {
    val runs = NativePdfEraser.eraseArrowSegments(
      NativeLineSegment(0.0, 0.0, 100.0, 0.0),
      2.0,
      listOf(NativeEraserSample(50f, 0f, 10f)),
      doubleHead = true,
    )

    assertEquals(2, runs.size)
    assertEquals(true, runs[0].hasArrowHead)
    assertEquals(true, runs[0].reversedForStartHead)
    assertEquals(true, runs[1].hasArrowHead)
    assertEquals(false, runs[1].reversedForStartHead)
  }

  @Test
  fun areaEraseDoesNotInventArrowHeadWhenOriginalTipIsRemoved() {
    val runs = NativePdfEraser.eraseArrowSegments(
      NativeLineSegment(0.0, 0.0, 100.0, 0.0),
      2.0,
      listOf(NativeEraserSample(96f, 0f, 10f)),
      doubleHead = false,
    )

    assertTrue(runs.isNotEmpty())
    assertTrue(runs.none { it.hasArrowHead })
  }

  @Test
  fun areaEraseSplitsOpenPolylineIntoVisibleRuns() {
    val runs = NativePdfEraser.erasePolylinePoints(
      listOf(0.0, 0.0, 50.0, 0.0, 100.0, 0.0),
      4.0,
      listOf(NativeEraserSample(50f, 0f, 8f)),
    )!!

    assertEquals(2, runs.size)
    assertEquals(0.0, runs[0].first(), 0.0001)
    assertEquals(100.0, runs[1][runs[1].size - 2], 0.0001)
    assertTrue(runs[0][runs[0].size - 2] < 50.0)
    assertTrue(runs[1].first() > 50.0)
  }

  @Test
  fun areaEraseLeavesUntouchedPolylineGeometryUnchanged() {
    val runs = NativePdfEraser.erasePolylinePoints(
      listOf(0.0, 0.0, 100.0, 0.0),
      2.0,
      listOf(NativeEraserSample(50f, 50f, 2f)),
    )

    assertEquals(null, runs)
  }
}
