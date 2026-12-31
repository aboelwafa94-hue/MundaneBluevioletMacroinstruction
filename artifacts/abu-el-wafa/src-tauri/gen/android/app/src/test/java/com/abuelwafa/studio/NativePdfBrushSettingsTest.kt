package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NativePdfBrushSettingsTest {
  @Test
  fun fastUnfilteredPenKeepsTheExactCanonicalPdfPoint() {
    val filtered = nativePdfFilterStrokePoint(
      previousX = 10f,
      previousY = 20f,
      nextX = 90f,
      nextY = 70f,
      smoothing = 0,
      stabilizer = "low",
      speedPreset = "fast",
      lowLatency = true,
    )

    assertEquals(90f, filtered.first, 0.001f)
    assertEquals(70f, filtered.second, 0.001f)
  }

  @Test
  fun smoothingAndStabilizationKeepFilteredCoordinatesOnTheSegment() {
    val filtered = nativePdfFilterStrokePoint(
      previousX = 10f,
      previousY = 20f,
      nextX = 90f,
      nextY = 70f,
      smoothing = 100,
      stabilizer = "high",
      speedPreset = "precise",
      lowLatency = false,
    )

    assertTrue(filtered.first > 10f && filtered.first < 90f)
    assertTrue(filtered.second > 20f && filtered.second < 70f)
    assertTrue(filtered.first < 30f)
  }

  @Test
  fun brushStudioPresetsProduceDifferentNativeRenderProfiles() {
    val solid = nativePdfBrushRenderProfile("solid-line", "pen")
    val ballpoint = nativePdfBrushRenderProfile("ballpoint-pen", "pen")
    val soft = nativePdfBrushRenderProfile("pressure-soft-edge", "brush")
    val hb = nativePdfBrushRenderProfile("hb-pencil", "pencil")
    val hair = nativePdfBrushRenderProfile("hair-strands", "brush")
    val ruqah = nativePdfBrushRenderProfile("arabic-ruqah", "fountain")

    assertNotEquals(solid, ballpoint)
    assertNotEquals(ballpoint, soft)
    assertNotEquals(hb, hair)
    assertTrue(soft.outerWidthScale > 1f)
    assertEquals(5, hair.trackCount)
    assertEquals(32f, ruqah.nibAngleDegrees!!, 0.001f)
  }

  @Test
  fun handwritingEnhancementAddsTheSameExtraFilteringAsTheWebSetting() {
    val withoutEnhancement = nativePdfFilterStrokePoint(
      0f, 0f, 100f, 0f, 0, "low", "fast", true, false,
    )
    val withEnhancement = nativePdfFilterStrokePoint(
      0f, 0f, 100f, 0f, 0, "low", "fast", true, true,
    )

    assertTrue(withEnhancement.first < withoutEnhancement.first)
    assertNotEquals(withoutEnhancement, withEnhancement)
  }
}
