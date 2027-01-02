package com.abuelwafa.studio

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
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

  @Test
  fun areaEraseSplitsBezierCurveIntoCanonicalCurveFragments() {
    val curve = curveAnnotation()
    val fragments = NativePdfEraser.eraseCurvePartially(
      curve,
      listOf(NativeEraserSample(50f, 0f, 10f)),
      createId = { "fragment-id" },
    )

    assertEquals(2, fragments?.size)
    assertEquals("curve-id", fragments?.get(0)?.optString("id"))
    assertEquals("fragment-id", fragments?.get(1)?.optString("id"))
    fragments!!.forEach { fragment ->
      assertEquals("curve", fragment.optString("type"))
      assertEquals("bezier", fragment.optString("mode"))
      val anchors = fragment.getJSONArray("anchors")
      assertEquals(2, anchors.length())
      assertTrue(anchors.getJSONObject(0).getJSONObject("handleOut").getDouble("x") >=
        anchors.getJSONObject(0).getDouble("x"))
    }
    assertTrue(fragments[0].getJSONArray("anchors").getJSONObject(1).getDouble("x") < 50.0)
    assertTrue(fragments[1].getJSONArray("anchors").getJSONObject(0).getDouble("x") > 50.0)
    assertNotEquals(curve.getJSONArray("anchors").toString(), fragments[0].getJSONArray("anchors").toString())
  }

  @Test
  fun areaEraseLeavesUntouchedBezierCurveUnchanged() {
    assertNull(
      NativePdfEraser.eraseCurvePartially(
        curveAnnotation(),
        listOf(NativeEraserSample(50f, 100f, 5f)),
      ),
    )
  }

  @Test
  fun areaEraseSplitsOutlineOnlyRectangleIntoOpenCanonicalRuns() {
    val rectangle = JSONObject()
      .put("id", "rect-id")
      .put("type", "rect")
      .put("x1", 0.0).put("y1", 0.0)
      .put("x2", 100.0).put("y2", 100.0)
      .put("color", "#176d70")
      .put("width", 2.0)
    val fragments = NativePdfEraser.eraseClosedOutlinePartially(
      rectangle,
      listOf(NativeEraserSample(50f, 0f, 8f)),
      createId = { "rect-fragment" },
    )

    assertEquals(2, fragments?.size)
    assertEquals("rect-id", fragments?.get(0)?.optString("id"))
    assertEquals("rect-fragment", fragments?.get(1)?.optString("id"))
    fragments!!.forEach { fragment ->
      assertEquals("polyline", fragment.optString("type"))
      assertEquals(false, fragment.optBoolean("closed", true))
      assertTrue(fragment.getJSONArray("points").length() >= 4)
      assertTrue(fragment.optString("fillColor").isBlank())
    }
  }

  @Test
  fun filledClosedShapeIsNotPartiallyErasedAsAnOutline() {
    val filled = JSONObject()
      .put("id", "filled-id")
      .put("type", "ellipse")
      .put("x1", 0.0).put("y1", 0.0)
      .put("x2", 100.0).put("y2", 100.0)
      .put("fillColor", "#ffff00")

    assertTrue(!NativePdfEraser.canPartiallyEraseClosedOutline(filled))
    assertNull(
      NativePdfEraser.eraseClosedOutlinePartially(
        filled,
        listOf(NativeEraserSample(50f, 0f, 8f)),
      ),
    )
  }

  @Test
  fun crystalAndTemplatePolylinesAreNotFlattenedByTheAreaEraser() {
    val crystal = JSONObject()
      .put("id", "crystal-id")
      .put("type", "polyline")
      .put("closed", true)
      .put("points", JSONArray().put(0).put(0).put(10).put(0).put(10).put(10))
      .put("crystal", JSONObject().put("model", "cubic-cell"))
    val cloud = JSONObject()
      .put("id", "cloud-id")
      .put("type", "polyline")
      .put("closed", true)
      .put("cloud", true)
      .put("points", JSONArray().put(0).put(0).put(10).put(0).put(10).put(10))

    assertTrue(!NativePdfEraser.canPartiallyEraseClosedOutline(crystal))
    assertTrue(!NativePdfEraser.canPartiallyEraseClosedOutline(cloud))
  }

  private fun curveAnnotation() = JSONObject()
    .put("id", "curve-id")
    .put("type", "curve")
    .put("mode", "bezier")
    .put("color", "#176d70")
    .put("width", 2.0)
    .put(
      "anchors",
      JSONArray()
        .put(
          JSONObject()
            .put("x", 0.0).put("y", 0.0)
            .put("handleIn", JSONObject().put("x", 0.0).put("y", 0.0))
            .put("handleOut", JSONObject().put("x", 33.0).put("y", 0.0)),
        )
        .put(
          JSONObject()
            .put("x", 100.0).put("y", 0.0)
            .put("handleIn", JSONObject().put("x", 67.0).put("y", 0.0))
            .put("handleOut", JSONObject().put("x", 100.0).put("y", 0.0)),
        ),
    )
}
