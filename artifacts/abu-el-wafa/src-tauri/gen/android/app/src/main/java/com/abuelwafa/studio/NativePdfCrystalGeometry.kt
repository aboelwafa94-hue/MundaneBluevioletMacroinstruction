package com.abuelwafa.studio

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

internal fun rotateNativeCrystalAnnotation(
  annotation: JSONObject,
  deltaX: Double,
  deltaY: Double,
): JSONObject? {
  if (annotation.optString("type") != "polyline") return null
  if (!deltaX.isFinite() || !deltaY.isFinite()) return null
  val crystal = annotation.optJSONObject("crystal") ?: return null
  val verticesJson = crystal.optJSONArray("vertices") ?: return null
  if (verticesJson.length() !in 4..32) return null
  val vertices = ArrayList<Triple<Double, Double, Double>>(verticesJson.length())
  for (index in 0 until verticesJson.length()) {
    val vertex = verticesJson.optJSONArray(index) ?: return null
    if (vertex.length() < 3) return null
    val x = vertex.optDouble(0, Double.NaN)
    val y = vertex.optDouble(1, Double.NaN)
    val z = vertex.optDouble(2, Double.NaN)
    if (!x.isFinite() || !y.isFinite() || !z.isFinite()) return null
    vertices.add(Triple(x, y, z))
  }
  if (vertices.size < 4) return null

  val edgesJson = crystal.optJSONArray("edges") ?: return null
  if (edgesJson.length() !in 1..128) return null
  val edges = ArrayList<Pair<Int, Int>>(edgesJson.length())
  for (index in 0 until edgesJson.length()) {
    val edge = edgesJson.optJSONArray(index) ?: return null
    if (edge.length() < 2) return null
    val from = edge.optInt(0, -1)
    val to = edge.optInt(1, -1)
    if (from !in vertices.indices || to !in vertices.indices) return null
    edges.add(from to to)
  }
  if (edges.isEmpty()) return null

  val frame = crystal.optJSONObject("frame") ?: return null
  val frameX = frame.optDouble("x", Double.NaN)
  val frameY = frame.optDouble("y", Double.NaN)
  val frameWidth = frame.optDouble("width", Double.NaN)
  val frameHeight = frame.optDouble("height", Double.NaN)
  if (!frameX.isFinite() || !frameY.isFinite() ||
    !frameWidth.isFinite() || !frameHeight.isFinite() ||
    frameWidth <= 0.0 || frameHeight <= 0.0
  ) return null

  val initialRotationX = crystal.optDouble("rotationX", 0.0)
  val initialRotationY = crystal.optDouble("rotationY", 0.0)
  if (!initialRotationX.isFinite() || !initialRotationY.isFinite()) return null
  val rotationX = (initialRotationX + deltaY).coerceIn(-85.0, 85.0)
  val rotationY = ((initialRotationY + deltaX + 180.0) % 360.0 + 360.0) % 360.0 - 180.0
  val centerX = vertices.sumOf { it.first } / vertices.size
  val centerY = vertices.sumOf { it.second } / vertices.size
  val centerZ = vertices.sumOf { it.third } / vertices.size
  val radiansX = (-24.0 + rotationX) * PI / 180.0
  val radiansY = (32.0 + rotationY) * PI / 180.0
  val projected = vertices.map { (x, y, z) ->
    val relativeX = x - centerX
    val relativeY = y - centerY
    val relativeZ = z - centerZ
    val rotatedY = relativeY * cos(radiansX) - relativeZ * sin(radiansX)
    val rotatedZ = relativeY * sin(radiansX) + relativeZ * cos(radiansX)
    (relativeX * cos(radiansY) + rotatedZ * sin(radiansY)) to rotatedY
  }

  val minX = projected.minOf { it.first }
  val maxX = projected.maxOf { it.first }
  val minY = projected.minOf { it.second }
  val maxY = projected.maxOf { it.second }
  val projectedWidth = max(maxX - minX, 0.001)
  val projectedHeight = max(maxY - minY, 0.001)
  val fitScale = max(0.0, min(frameWidth / projectedWidth, frameHeight / projectedHeight) * 0.86)
  if (!fitScale.isFinite()) return null
  val storedProjectionScale = crystal.optDouble("projectionScale", fitScale)
  if (!storedProjectionScale.isFinite()) return null
  val projectionScale = storedProjectionScale.coerceAtLeast(0.0)
  val scale = min(projectionScale, fitScale)
  val pageCenterX = frameX + frameWidth / 2.0
  val pageCenterY = frameY + frameHeight / 2.0
  val screenPoints = projected.map { (x, y) ->
    (pageCenterX + x * scale) to (pageCenterY - y * scale)
  }

  val points = JSONArray()
  edges.forEach { (from, to) ->
    val first = screenPoints[from]
    val second = screenPoints[to]
    points.put(first.first).put(first.second)
    points.put(second.first).put(second.second)
  }
  val breaks = JSONArray()
  for (index in 1 until edges.size) breaks.put(index * 2)

  val nextCrystal = JSONObject(crystal.toString())
    .put("rotationX", rotationX)
    .put("rotationY", rotationY)
    .put("projectionScale", projectionScale)
  return JSONObject(annotation.toString())
    .put("points", points)
    .put("breaks", breaks)
    .put("closed", false)
    .put("crystal", nextCrystal)
}
