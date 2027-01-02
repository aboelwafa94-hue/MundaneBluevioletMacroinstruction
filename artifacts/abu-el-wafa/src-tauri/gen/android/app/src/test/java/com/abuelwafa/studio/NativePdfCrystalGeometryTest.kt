package com.abuelwafa.studio

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class NativePdfCrystalGeometryTest {
  @Test
  fun dragRotatesSavedCrystalAxesAndReprojectsCanonicalPagePoints() {
    val original = crystalAnnotation()
    val baseline = rotateNativeCrystalAnnotation(original, deltaX = 0.0, deltaY = 0.0)!!
    val originalPoints = baseline.getJSONArray("points").toString()

    val rotated = rotateNativeCrystalAnnotation(original, deltaX = 12.0, deltaY = -8.0)

    assertNotNull(rotated)
    val result = rotated!!
    val crystal = result.getJSONObject("crystal")
    assertEquals(-8.0, crystal.getDouble("rotationX"), 0.0)
    assertEquals(12.0, crystal.getDouble("rotationY"), 0.0)
    assertEquals(original.getJSONObject("crystal").getJSONObject("frame").toString(), crystal.getJSONObject("frame").toString())
    assertNotEquals(originalPoints, result.getJSONArray("points").toString())
    assertEquals(48, result.getJSONArray("points").length())
    assertEquals(11, result.getJSONArray("breaks").length())
    assertEquals("crystal-1", result.getString("id"))
  }

  @Test
  fun rotationClampsAndWrapsLikeTheExistingCrystalTool() {
    val rotated = rotateNativeCrystalAnnotation(crystalAnnotation(), deltaX = 200.0, deltaY = 120.0)

    assertNotNull(rotated)
    val crystal = rotated!!.getJSONObject("crystal")
    assertEquals(85.0, crystal.getDouble("rotationX"), 0.0)
    assertEquals(-160.0, crystal.getDouble("rotationY"), 0.0)
  }

  @Test
  fun malformedCrystalOrNonPolylineDoesNotProduceAnEdit() {
    assertNull(rotateNativeCrystalAnnotation(JSONObject().put("type", "line"), 1.0, 1.0))
    assertNull(
      rotateNativeCrystalAnnotation(
        JSONObject().put("type", "polyline").put("crystal", JSONObject().put("vertices", JSONArray())),
        1.0,
        1.0,
      ),
    )
  }

  private fun crystalAnnotation(): JSONObject {
    val vertices = JSONArray()
      .put(JSONArray().put(-1).put(-1).put(-1))
      .put(JSONArray().put(1).put(-1).put(-1))
      .put(JSONArray().put(1).put(1).put(-1))
      .put(JSONArray().put(-1).put(1).put(-1))
      .put(JSONArray().put(-1).put(-1).put(1))
      .put(JSONArray().put(1).put(-1).put(1))
      .put(JSONArray().put(1).put(1).put(1))
      .put(JSONArray().put(-1).put(1).put(1))
    val edges = JSONArray()
      .put(edge(0, 1)).put(edge(1, 2)).put(edge(2, 3)).put(edge(3, 0))
      .put(edge(4, 5)).put(edge(5, 6)).put(edge(6, 7)).put(edge(7, 4))
      .put(edge(0, 4)).put(edge(1, 5)).put(edge(2, 6)).put(edge(3, 7))
    return JSONObject()
      .put("id", "crystal-1")
      .put("type", "polyline")
      .put("points", JSONArray())
      .put("crystal", JSONObject()
        .put("model", "cubic-cell")
        .put("vertices", vertices)
        .put("edges", edges)
        .put("frame", JSONObject().put("x", 10).put("y", 20).put("width", 100).put("height", 80))
        .put("rotationX", 0)
        .put("rotationY", 0)
        .put("projectionScale", 40))
  }

  private fun edge(from: Int, to: Int) = JSONArray().put(from).put(to)
}
