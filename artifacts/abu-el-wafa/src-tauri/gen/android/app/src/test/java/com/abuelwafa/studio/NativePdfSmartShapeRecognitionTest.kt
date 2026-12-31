package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

class NativePdfSmartShapeRecognitionTest {
  @Test
  fun recognizesNoisyLineInCanonicalPdfCoordinates() {
    val points = (0..32).flatMap { index ->
      val t = index / 32f
      listOf(120f + 240f * t, 240f + (index % 3 - 1) * 0.22f)
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertNotNull(shape)
    assertEquals("line", shape?.type)
    assertEquals(120f, shape?.x1 ?: 0f, 0.001f)
    assertEquals(360f, shape?.x2 ?: 0f, 0.001f)
    assertEquals(240f, shape?.y1 ?: 0f, 0.5f)
  }

  @Test
  fun convertsAnUnevenRoundStrokeToACenteredCircle() {
    val points = (0..63).flatMap { index ->
      val angle = 2.0 * PI * index / 63
      val wobble = if (index % 2 == 0) 1.4 else -1.1
      listOf(
        420f + ((54.0 + wobble) * cos(angle)).toFloat(),
        310f + ((53.0 - wobble) * sin(angle)).toFloat(),
      )
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertNotNull(shape)
    assertEquals("circle", shape?.type)
    val circleWidth = (shape?.x2 ?: 0f) - (shape?.x1 ?: 0f)
    val circleHeight = (shape?.y2 ?: 0f) - (shape?.y1 ?: 0f)
    assertEquals(
      1f,
      circleWidth / circleHeight,
      0.02f,
    )
    assertEquals(420f, ((shape?.x1 ?: 0f) + (shape?.x2 ?: 0f)) / 2f, 1.5f)
    assertEquals(310f, ((shape?.y1 ?: 0f) + (shape?.y2 ?: 0f)) / 2f, 1.5f)
  }

  @Test
  fun recognizesAClosedRectangleWithoutMovingItsPageCoordinates() {
    val points = buildList {
      fun edge(x1: Float, y1: Float, x2: Float, y2: Float, count: Int) {
        repeat(count) { index ->
          val t = index / (count - 1f)
          add(230f + x1 + (x2 - x1) * t)
          add(410f + y1 + (y2 - y1) * t)
        }
      }
      edge(0f, 0f, 100f, 2f, 12)
      edge(100f, 2f, 102f, 62f, 9)
      edge(102f, 62f, 1f, 60f, 12)
      edge(1f, 60f, 0f, 3f, 10)
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertNotNull(shape)
    assertEquals("rect", shape?.type)
    assertEquals(230f, shape?.x1 ?: 0f, 1.5f)
    assertEquals(332f, shape?.x2 ?: 0f, 1.5f)
    assertEquals(410f, shape?.y1 ?: 0f, 1.5f)
    assertEquals(472f, shape?.y2 ?: 0f, 1.5f)
  }

  @Test
  fun recognizesTriangleAsThreeStraightCanonicalSegments() {
    val vertices = listOf(80f to 160f, 130f to 70f, 180f to 160f)
    val points = buildList {
      vertices.indices.forEach { index ->
        val start = vertices[index]
        val end = vertices[(index + 1) % vertices.size]
        repeat(12) { step ->
          val t = step / 11f
          add(150f + start.first + (end.first - start.first) * t)
          add(220f + start.second + (end.second - start.second) * t)
        }
      }
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertNotNull(shape)
    assertEquals("triangle", shape?.type)
    assertEquals(6, shape?.points?.size)
    assertTrue(shape?.closed == true)
    assertTrue(shape?.straightSegments == true)
    assertTrue(shape?.points?.all { it > 0f } == true)
  }

  @Test
  fun recognizesChevronArrowAndKeepsItsShaftEndpointsInPdfCoordinates() {
    val points = buildList {
      fun segment(startX: Float, startY: Float, endX: Float, endY: Float, steps: Int) {
        repeat(steps + 1) { index ->
          val t = index / steps.toFloat()
          add(startX + (endX - startX) * t)
          add(startY + (endY - startY) * t)
        }
      }
      segment(100f, 100f, 340f, 100f, 20)
      segment(340f, 100f, 300f, 60f, 6)
      segment(300f, 60f, 340f, 100f, 6)
      segment(340f, 100f, 300f, 140f, 6)
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("arrow", shape?.type)
    assertEquals(true, shape?.chevronHead)
    assertEquals(100f, shape?.x1 ?: 0f, 0.5f)
    assertEquals(340f, shape?.x2 ?: 0f, 0.5f)
    assertEquals(100f, shape?.y2 ?: 0f, 0.5f)
  }

  @Test
  fun recognizesASingleWingArrowAsAnEditableChevron() {
    val points = buildList {
      fun segment(startX: Float, startY: Float, endX: Float, endY: Float, steps: Int) {
        repeat(steps + 1) { index ->
          val t = index / steps.toFloat()
          add(startX + (endX - startX) * t)
          add(startY + (endY - startY) * t)
        }
      }
      segment(100f, 100f, 340f, 100f, 24)
      segment(340f, 100f, 300f, 60f, 8)
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("arrow", shape?.type)
    assertTrue(shape?.chevronHead == true)
    assertEquals(100f, shape?.x1 ?: 0f, 0.5f)
    assertEquals(340f, shape?.x2 ?: 0f, 0.5f)
  }

  @Test
  fun recognizesBothSingleWingEndsAsADoubleHeadedArrow() {
    val points = buildList {
      fun segment(startX: Float, startY: Float, endX: Float, endY: Float, steps: Int) {
        repeat(steps + 1) { index ->
          val t = index / steps.toFloat()
          add(startX + (endX - startX) * t)
          add(startY + (endY - startY) * t)
        }
      }
      segment(200f, 160f, 160f, 200f, 8)
      segment(160f, 200f, 560f, 200f, 30)
      segment(560f, 200f, 520f, 160f, 8)
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("arrow", shape?.type)
    assertTrue(shape?.chevronHead == true)
    assertTrue(shape?.doubleHead == true)
    assertEquals(160f, shape?.x1 ?: 0f, 1f)
    assertEquals(560f, shape?.x2 ?: 0f, 1f)
  }

  @Test
  fun recognizesACurvedTwoWingArrowAsASmoothPdfPointPath() {
    val points = curvedArrowStroke(twoWings = true)

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("polyline", shape?.type)
    assertTrue(shape?.arrowHead == true)
    assertTrue(shape?.chevronHead == true)
    assertTrue(shape?.smooth == true)
    val shapePoints = shape?.points ?: emptyList()
    assertTrue(shapePoints.size >= 18)
    assertEquals(400f, shapePoints.getOrNull(shapePoints.lastIndex - 1) ?: 0f, 2f)
    assertEquals(300f, shapePoints.lastOrNull() ?: 0f, 2f)
  }

  @Test
  fun recognizesACurvedSingleWingArrowAsASmoothPdfPointPath() {
    val points = curvedArrowStroke(twoWings = false)

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("polyline", shape?.type)
    assertTrue(shape?.arrowHead == true)
    assertTrue(shape?.chevronHead == true)
    assertTrue(shape?.smooth == true)
    assertTrue((shape?.points?.size ?: 0) >= 18)
  }

  @Test
  fun doesNotClassifyAnOrdinaryRightAngleAsAnArrow() {
    val points = buildList {
      repeat(15) { step ->
        val t = step / 14f
        add(120f + 70f * t)
        add(200f + 2f * t)
      }
      repeat(15) { step ->
        val t = step / 14f
        add(190f + 1f * t)
        add(202f + 80f * t)
      }
    }

    assertNotNull(recognizeNativePdfSmartShape(points, "balanced"))
    assertEquals("polyline", recognizeNativePdfSmartShape(points, "balanced")?.type)
  }

  @Test
  fun regularFivePointStarBecomesAClosedEditableStarPolyline() {
    val points = buildList {
      repeat(11) { index ->
        val angle = -PI / 2.0 + PI * index / 5.0
        val radius = if (index % 2 == 0) 65.0 else 28.0
        add(300f + (radius * cos(angle)).toFloat())
        add(400f + (radius * sin(angle)).toFloat())
      }
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("polyline", shape?.type)
    assertEquals("star", shape?.shapeKind)
    assertEquals(20, shape?.points?.size)
    assertTrue(shape?.closed == true)
    assertTrue(shape?.straightSegments == true)
  }

  @Test
  fun recognizesAnOpenCircleArcAsCanonicalSampledPath() {
    val points = (0..80).flatMap { index ->
      val angle = -PI / 2.0 + PI * index / 80.0
      listOf(
        300f + (70.0 * cos(angle)).toFloat(),
        400f + (70.0 * sin(angle)).toFloat(),
      )
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("polyline", shape?.type)
    assertEquals("arc", shape?.shapeKind)
    assertTrue(shape?.smooth == true)
    assertTrue((shape?.points?.size ?: 0) > 30)
  }

  @Test
  fun recognizesHeartAndPersistsItsShapeFlags() {
    val points = (0..64).flatMap { index ->
      val angle = 2.0 * PI * index / 64.0
      val hx = 16.0 * sin(angle) * sin(angle) * sin(angle)
      val hy = 13.0 * cos(angle) - 5.0 * cos(2.0 * angle) -
        2.0 * cos(3.0 * angle) - cos(4.0 * angle)
      listOf(
        (200.0 + 4.0 * hx).toFloat(),
        (200.0 + 4.0 * (12.0 - hy)).toFloat(),
      )
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("polyline", shape?.type)
    assertEquals("heart", shape?.shapeKind)
    assertTrue(shape?.closed == true)
    assertTrue(shape?.heart == true)
    assertTrue(shape?.cloud == true)
    assertEquals(128, shape?.points?.size)
  }

  @Test
  fun recognizesScallopedCloudWithoutFallingBackToAnEllipse() {
    val points = (0..240).flatMap { index ->
      val angle = 2.0 * PI * index / 240.0
      val radius = 60.0 + 12.0 * cos(6.0 * angle)
      listOf(
        (200.0 + radius * cos(angle)).toFloat(),
        (300.0 + radius * sin(angle)).toFloat(),
      )
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("polyline", shape?.type)
    assertEquals("cloud", shape?.shapeKind)
    assertTrue(shape?.closed == true)
    assertTrue(shape?.smooth == true)
    assertTrue(shape?.cloud == true)
    assertTrue((shape?.points?.size ?: 0) >= 70)
  }

  @Test
  fun recognizesCheckMarkAndKeepsItAsTwoCleanSegments() {
    val points = buildList {
      fun segment(startX: Float, startY: Float, endX: Float, endY: Float, steps: Int) {
        repeat(steps + 1) { index ->
          val t = index / steps.toFloat()
          add(startX + (endX - startX) * t)
          add(startY + (endY - startY) * t)
        }
      }
      segment(100f, 173f, 132f, 230f, 12)
      segment(132f, 230f, 200f, 100f, 20)
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("polyline", shape?.type)
    assertEquals("check", shape?.shapeKind)
    assertTrue(shape?.straightSegments == true)
    assertEquals(6, shape?.points?.size)
  }

  @Test
  fun recognizesXMarkAsTwoSeparateCanonicalStrokes() {
    val points = buildList {
      fun segment(startX: Float, startY: Float, endX: Float, endY: Float, steps: Int) {
        repeat(steps + 1) { index ->
          val t = index / steps.toFloat()
          add(startX + (endX - startX) * t)
          add(startY + (endY - startY) * t)
        }
      }
      segment(100f, 100f, 200f, 200f, 16)
      segment(200f, 200f, 100f, 200f, 10)
      segment(100f, 200f, 200f, 100f, 16)
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertEquals("polyline", shape?.type)
    assertEquals("xmark", shape?.shapeKind)
    assertEquals(listOf(2), shape?.breaks)
    assertEquals(8, shape?.points?.size)
  }

  @Test
  fun recognizesAClosedPlusTemplateInCanonicalPdfPoints() {
    val polygon = listOf(
      193f to 100f, 227f to 100f, 227f to 133f, 260f to 133f,
      260f to 167f, 227f to 167f, 227f to 200f, 193f to 200f,
      193f to 167f, 160f to 167f, 160f to 133f, 193f to 133f,
    )
    val shape = recognizeNativePdfSmartShape(sampleClosedPolygon(polygon), "balanced")

    assertEquals("polyline", shape?.type)
    assertEquals("plus", shape?.shapeKind)
    assertTrue(shape?.closed == true)
    assertTrue((shape?.templateScore ?: 1f) <= 0.028f)
  }

  @Test
  fun recognizesTheClosedBlockArrowTemplate() {
    val polygon = listOf(
      250f to 100f, 330f to 136f, 282f to 136f,
      282f to 180f, 218f to 180f, 218f to 136f, 170f to 136f,
    )
    val shape = recognizeNativePdfSmartShape(sampleClosedPolygon(polygon), "balanced")

    assertEquals("polyline", shape?.type)
    assertEquals("blockarrow", shape?.shapeKind)
    assertTrue(shape?.closed == true)
  }

  @Test
  fun correctsRoundedRightAngleWithoutMovingTheCornerOrChangingArmLengths() {
    val points = buildList {
      repeat(15) { step ->
        val t = step / 14f
        add(120f + 70f * t)
        add(200f + 2f * t)
      }
      repeat(15) { step ->
        val t = step / 14f
        add(190f + 1f * t)
        add(202f + 80f * t)
      }
    }

    val shape = recognizeNativePdfSmartShape(points, "balanced")

    assertNotNull(shape)
    assertEquals("polyline", shape?.type)
    assertEquals("axes", shape?.shapeKind)
    assertEquals(6, shape?.points?.size)
    val values = shape?.points ?: emptyList()
    val cornerX = values[2]
    val cornerY = values[3]
    assertEquals(190.5f, cornerX, 1.5f)
    assertEquals(201f, cornerY, 1.5f)
    val firstLength = kotlin.math.hypot(values[0] - cornerX, values[1] - cornerY)
    val secondLength = kotlin.math.hypot(values[4] - cornerX, values[5] - cornerY)
    val dot = (values[0] - cornerX) * (values[4] - cornerX) +
      (values[1] - cornerY) * (values[5] - cornerY)
    assertEquals(70f, firstLength, 2f)
    assertEquals(80f, secondLength, 2f)
    assertEquals(0f, dot, 2f)
    assertTrue(shape?.straightSegments == true)
  }

  @Test
  fun ambiguousScribblesAndShortStrokesRemainFreehand() {
    val scribble = (0..24).flatMap { index ->
      listOf(index * 4f, if (index % 2 == 0) 10f else 42f)
    }
    val tinyLine = listOf(1f, 1f, 3f, 3f, 5f, 5f, 7f, 7f, 9f, 9f, 11f, 11f, 13f, 13f, 15f, 15f)

    assertNull(recognizeNativePdfSmartShape(scribble, "balanced"))
    assertNull(recognizeNativePdfSmartShape(tinyLine, "balanced"))
  }

  @Test
  fun onlyUsesMedianPressureWhenVariableFactorsAreActuallyPresent() {
    assertEquals(1f, nativePdfSmartShapePressureWidthFactor(listOf(1f, 1f, 1f)), 0.001f)
    assertEquals(1.25f, nativePdfSmartShapePressureWidthFactor(listOf(0.8f, 1.2f, 1.3f, 1.7f)), 0.001f)
  }

  @Test
  fun recognitionRequiresTheConfiguredHoldAndAStableEndpoint() {
    assertTrue(!nativePdfSmartShapeHoldIsStable(499L, 500, 30f, 40f, 30f, 40f, 3.5f))
    assertTrue(nativePdfSmartShapeHoldIsStable(500L, 500, 33f, 40f, 30f, 40f, 3.5f))
    assertTrue(!nativePdfSmartShapeHoldIsStable(700L, 500, 34f, 40f, 30f, 40f, 3.5f))
  }

  private fun sampleClosedPolygon(vertices: List<Pair<Float, Float>>): List<Float> = buildList {
    val steps = 12
    vertices.indices.forEach { index ->
      val start = vertices[index]
      val end = vertices[(index + 1) % vertices.size]
      repeat(steps) { sample ->
        val t = sample / steps.toFloat()
        add(start.first + (end.first - start.first) * t)
        add(start.second + (end.second - start.second) * t)
      }
    }
    add(vertices.first().first)
    add(vertices.first().second)
  }

  private fun curvedArrowStroke(twoWings: Boolean): List<Float> = buildList {
    fun segment(startX: Float, startY: Float, endX: Float, endY: Float, steps: Int) {
      repeat(steps + 1) { index ->
        val t = index / steps.toFloat()
        add(startX + (endX - startX) * t)
        add(startY + (endY - startY) * t)
      }
    }
    repeat(41) { index ->
      val angle = -PI / 2.0 + PI * index / 80.0
      add(300f + (100.0 * cos(angle)).toFloat())
      add(300f + (100.0 * sin(angle)).toFloat())
    }
    segment(400f, 300f, 438f, 262f, 8)
    if (twoWings) {
      segment(438f, 262f, 400f, 300f, 8)
      segment(400f, 300f, 362f, 262f, 8)
    }
  }
}
