package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI

class NativePdfStrokeGeometryTest {
  @Test
  fun stylusAxesAreNormalizedAndStoredRelativeToCanonicalPageRotation() {
    val sample = nativePdfStylusSample(
      orientationRadians = (PI / 4.0).toFloat(),
      tiltRadians = (PI / 4.0).toFloat(),
      pageRotationDegrees = 90f,
    )

    assertEquals(225f, sample.nibRotationDegrees!!, 0.001f)
    assertEquals(0.5f, sample.tiltFactor!!, 0.001f)
  }

  @Test
  fun zeroAxesDoNotInventUnsupportedTiltOrNibData() {
    val sample = nativePdfStylusSample(0f, 0f, 0f)

    assertNull(sample.nibRotationDegrees)
    assertNull(sample.tiltFactor)
  }

  @Test
  fun markerOutlineChangesWithReportedRotationAndTilt() {
    val points = listOf(0f, 0f, 40f, 0f, 80f, 20f)
    val upright = nativePdfNibContours(points, null, emptySet(), null, null, "marker", 6f)
    val tilted = nativePdfNibContours(
      points,
      null,
      emptySet(),
      listOf(45f, 45f, 45f),
      listOf(0.8f, 0.8f, 0.8f),
      "marker",
      6f,
    )

    assertEquals(1, upright.size)
    assertEquals(1, tilted.size)
    assertNotNull(upright.first().points)
    assertTrue(upright.first().points != tilted.first().points)
  }

  @Test
  fun configuredPresetNibAngleChangesTheNativeOutlineWithoutTouchCoordinates() {
    val points = listOf(0f, 0f, 40f, 0f, 80f, 20f)
    val ruqahAngle = nativePdfBrushRenderProfile("arabic-ruqah", "fountain").nibAngleDegrees
    val thuluthAngle = nativePdfBrushRenderProfile("arabic-thuluth", "fountain").nibAngleDegrees
    val ruqah = nativePdfNibContours(points, null, emptySet(), null, null, "fountain", 6f, ruqahAngle)
    val thuluth = nativePdfNibContours(points, null, emptySet(), null, null, "fountain", 6f, thuluthAngle)

    assertEquals(1, ruqah.size)
    assertEquals(1, thuluth.size)
    assertTrue(ruqah.first().points != thuluth.first().points)
  }

  @Test
  fun brushWidthFactorsUseOnlyReportedGeometryAndPressure() {
    val points = listOf(0f, 0f, 20f, 0f, 40f, 20f)
    val noTilt = nativePdfWidthFactors(points, null, "brush", emptySet(), null, null)
    val tilted = nativePdfWidthFactors(points, listOf(1f, 1f, 1f), "brush", emptySet(), listOf(0f, 0f, 0f), listOf(1f, 1f, 1f))

    assertEquals(3, noTilt.size)
    assertEquals(3, tilted.size)
    assertTrue(tilted.zip(noTilt).all { (withTilt, withoutTilt) -> withTilt > withoutTilt })
  }
}
