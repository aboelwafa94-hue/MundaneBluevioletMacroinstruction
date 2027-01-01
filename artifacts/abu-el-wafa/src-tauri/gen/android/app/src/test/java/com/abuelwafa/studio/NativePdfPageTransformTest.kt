package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class NativePdfPageTransformTest {
  @Test
  fun quarterTurnBoundsMatchTheRotatedPageAndKeepPdfCoordinatesReversible() {
    val width = 612f
    val height = 792f
    val point = NativePdfPagePoint(137.25f, 501.75f)

    for (rotation in listOf(0f, 90f, 180f, 270f)) {
      val transform = NativePdfPageTransform(width, height, rotation, 1.7f, 1.25f)
      val expectedBounds = if (rotation == 90f || rotation == 270f) {
        NativePdfPageBounds(height, width)
      } else {
        NativePdfPageBounds(width, height)
      }
      assertEquals(expectedBounds.width, transform.displayBounds.width, 0.001f)
      assertEquals(expectedBounds.height, transform.displayBounds.height, 0.001f)

      val display = transform.pdfToDisplay(point.x, point.y)
      val restored = transform.displayToPdf(display.x, display.y)
      assertEquals(point.x, restored.x, 0.001f)
      assertEquals(point.y, restored.y, 0.001f)
    }
  }

  @Test
  fun fitFillStretchZoomAndScrollNeverChangeTheStoredPdfPoint() {
    val original = NativePdfPagePoint(209.5f, 410.25f)
    val rotations = listOf(0f, 90f, 180f, 270f)
    val scales = listOf(
      1f to 1f,       // Fit
      1.8f to 1.8f,   // Fill
      1.15f to 0.82f, // Stretch
      2.4f to 2.4f,   // Zoom
    )

    for (rotation in rotations) {
      for ((scaleX, scaleY) in scales) {
        val transform = NativePdfPageTransform(612f, 792f, rotation, scaleX, scaleY)
        val screen = transform.pdfToViewport(
          original.x,
          original.y,
          pageLeft = 83f,
          pageTop = 121f,
          scrollX = 37f,
          scrollY = 59f,
        )
        val restored = transform.viewportToPdf(
          screen.x,
          screen.y,
          pageLeft = 83f,
          pageTop = 121f,
          scrollX = 37f,
          scrollY = 59f,
        )
        assertEquals(original.x, restored.x, 0.002f)
        assertEquals(original.y, restored.y, 0.002f)
      }
    }
  }

  @Test
  fun canvasMatrixUsesTheSamePdfToDisplayMappingAsPointerCoordinates() {
    val transform = NativePdfPageTransform(612f, 792f, 270f, 1.5f, 0.75f)
    val values = transform.canvasMatrixValues()
    val pdfX = 123f
    val pdfY = 456f
    val matrixX = values[0] * pdfX + values[1] * pdfY + values[2]
    val matrixY = values[3] * pdfX + values[4] * pdfY + values[5]
    val display = transform.pdfToDisplay(pdfX, pdfY)
    assertTrue(abs(matrixX - display.x * 1.5f) < 0.001f)
    assertTrue(abs(matrixY - display.y * 0.75f) < 0.001f)
  }

  @Test
  fun miniMapKeepsTheWholeRotatedPageInsideItsBoundsAndReturnsCanonicalPoints() {
    val original = NativePdfPagePoint(183.25f, 624.5f)
    for (rotation in listOf(0f, 90f, 180f, 270f)) {
      val transform = nativePdfMiniMapTransform(612f, 792f, rotation, 128f, 156f)
      assertNotNull(transform)
      val map = transform!!
      assertTrue(map.displayBounds.width * map.scaleX <= 128f + 0.001f)
      assertTrue(map.displayBounds.height * map.scaleY <= 156f + 0.001f)
      val screen = map.pdfToViewport(original.x, original.y, 3f, 5f, 0f, 0f)
      val restored = map.viewportToPdf(screen.x, screen.y, 3f, 5f, 0f, 0f)
      assertEquals(original.x, restored.x, 0.002f)
      assertEquals(original.y, restored.y, 0.002f)
    }
  }

  @Test
  fun miniMapRejectsEmptyBoundsRatherThanProducingAnInvalidTransform() {
    assertEquals(null, nativePdfMiniMapTransform(612f, 792f, 0f, 0f, 100f))
    assertEquals(null, nativePdfMiniMapTransform(612f, 792f, 0f, 100f, Float.NaN))
  }

  @Test
  fun quarterTurnOcrSelectionMapsBackToTheSelectedPdfCrop() {
    val transform = NativePdfPageTransform(612f, 792f, 90f, 1f, 1f)
    val viewCorners = listOf(
      100f to 200f,
      300f to 200f,
      300f to 350f,
      100f to 350f,
    )
    val pdfPoints = viewCorners.flatMap { (x, y) ->
      val point = transform.viewportToPdf(
        x = x,
        y = y,
        pageLeft = 0f,
        pageTop = 0f,
        scrollX = 0f,
        scrollY = 0f,
      )
      listOf(point.x, point.y)
    }

    val region = NativePdfTextExtractor.normalizeRegion(pdfPoints, 612, 792)
    assertNotNull(region)
    assertEquals(150f / 612f, region!!.right - region.left, 0.001f)
    assertEquals(200f / 792f, region.bottom - region.top, 0.001f)
  }

  @Test
  fun tiltedSelectionKeepsItsFourPdfCornersForOcrRectification() {
    val transform = NativePdfPageTransform(1000f, 1000f, 45f, 1f, 1f)
    val corners = transform.viewportRectangleToPdf(
      left = 400f,
      top = 400f,
      right = 600f,
      bottom = 550f,
      pageLeft = 0f,
      pageTop = 0f,
      scrollX = 0f,
      scrollY = 0f,
    )
    assertEquals(4, corners.size)
    assertTrue(abs(corners[1].x - corners[0].x) > 1f)
    assertTrue(abs(corners[1].y - corners[0].y) > 1f)
    assertTrue(abs(corners[2].x - corners[1].x) > 1f)
    assertTrue(abs(corners[2].y - corners[1].y) > 1f)

    val points = corners.flatMap { listOf(it.x, it.y) }
    val normalizedBounds = NativePdfTextExtractor.normalizeRegion(points, 1000, 1000)
    assertNotNull(normalizedBounds)
  }

  @Test
  fun nativeOcrRegionRetainsTiltedCornersAndRejectsCrossingQuads() {
    val pagePoints = listOf(200f, 300f, 800f, 450f, 700f, 800f, 100f, 650f)
    val expectedQuad = pagePoints.map { it / 1000f }
    val region = NativePdfTextExtractor.normalizeOcrRegion(pagePoints, 1000, 1000)

    assertNotNull(region)
    assertEquals(expectedQuad, region!!.quadPoints)
    assertTrue(region.left <= expectedQuad.filterIndexed { index, _ -> index % 2 == 0 }.min())
    assertTrue(region.right >= expectedQuad.filterIndexed { index, _ -> index % 2 == 0 }.max())
    assertEquals(
      null,
      NativePdfTextExtractor.normalizeOcrRegion(
        listOf(200f, 200f, 800f, 800f, 800f, 200f, 200f, 800f),
        1000,
        1000,
      ),
    )
  }
}
