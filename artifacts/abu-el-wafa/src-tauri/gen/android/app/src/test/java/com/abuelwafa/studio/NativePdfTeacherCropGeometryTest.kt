package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativePdfTeacherCropGeometryTest {
  @Test
  fun mapsCanonicalSelectionPointsIntoTheCroppedRaster() {
    val mapped = nativePdfTeacherCropPathPoints(
      points = listOf(50f, 10f, 150f, 10f, 150f, 60f, 50f, 60f),
      sourcePageWidth = 200,
      sourcePageHeight = 100,
      rasterPageWidth = 400,
      rasterPageHeight = 200,
      cropLeft = 100,
      cropTop = 20,
      scale = 2f,
    )

    val expected = listOf(0f, 0f, 400f, 0f, 400f, 200f, 0f, 200f)
    assertEquals(expected.size, mapped?.size)
    expected.indices.forEach { index ->
      assertEquals(expected[index], mapped!![index], 0.001f)
    }
  }

  @Test
  fun clampsPointsToCanonicalPageBounds() {
    val mapped = nativePdfTeacherCropPathPoints(
      points = listOf(-10f, -5f, 210f, 110f, 190f, 90f),
      sourcePageWidth = 200,
      sourcePageHeight = 100,
      rasterPageWidth = 200,
      rasterPageHeight = 100,
      cropLeft = 0,
      cropTop = 0,
      scale = 1f,
    )

    assertEquals(listOf(0f, 0f, 200f, 100f, 190f, 90f), mapped)
  }

  @Test
  fun rejectsMalformedOrUnboundedSelectionGeometry() {
    assertNull(
      nativePdfTeacherCropPathPoints(
        points = listOf(0f, 0f, 10f),
        sourcePageWidth = 100,
        sourcePageHeight = 100,
        rasterPageWidth = 100,
        rasterPageHeight = 100,
        cropLeft = 0,
        cropTop = 0,
        scale = 1f,
      ),
    )
    assertNull(
      nativePdfTeacherCropPathPoints(
        points = listOf(0f, 0f, Float.NaN, 5f, 10f, 10f),
        sourcePageWidth = 100,
        sourcePageHeight = 100,
        rasterPageWidth = 100,
        rasterPageHeight = 100,
        cropLeft = 0,
        cropTop = 0,
        scale = 1f,
      ),
    )
  }
}
