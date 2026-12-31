package com.abuelwafa.studio

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

internal data class NativePdfStylusSample(
  val nibRotationDegrees: Float?,
  val tiltFactor: Float?,
)

internal data class NativePdfNibContour(val points: List<Pair<Float, Float>>)

/** Convert Android stylus axes into the existing optional, canonical annotation fields. */
internal fun nativePdfStylusSample(
  orientationRadians: Float?,
  tiltRadians: Float?,
  pageRotationDegrees: Float,
): NativePdfStylusSample {
  val orientation = orientationRadians?.takeIf { it.isFinite() && abs(it) > 0.0001f }
  val tilt = tiltRadians?.takeIf { it.isFinite() && it > 0.0001f }
  val rotation = orientation?.let {
    // Android reports 0° upward and positive angles clockwise. Convert it to the
    // annotation model's x-axis bearing and undo the page display rotation.
    normalizeDegrees(Math.toDegrees(it.toDouble()).toFloat() - 90f - pageRotationDegrees)
  }
  val tiltFactor = tilt?.let { (it / (PI.toFloat() / 2f)).coerceIn(0f, 1f) }
  return NativePdfStylusSample(rotation, tiltFactor)
}

internal fun nativePdfWidthFactors(
  points: List<Float>,
  pressureWidths: List<Float>?,
  brush: String,
  breaks: Set<Int>,
  nibRotations: List<Float>?,
  tilts: List<Float>?,
  baseAngleOverride: Float? = null,
): List<Float> {
  val count = points.size / 2
  if (count == 0) return emptyList()
  val baseAngle = baseAngleOverride ?: if (brush == "marker") 20f else 45f
  return List(count) { index ->
    val start = (0 until index).lastOrNull { it in breaks }?.plus(1) ?: 0
    val end = (index + 1 until count).firstOrNull { it in breaks } ?: count
    val before = max(start, index - 1)
    val after = min(end - 1, index + 1)
    var dx = points[after * 2] - points[before * 2]
    var dy = points[after * 2 + 1] - points[before * 2 + 1]
    var length = hypot(dx, dy)
    if (length < 0.0001f && index + 1 < end) {
      dx = points[(index + 1) * 2] - points[index * 2]
      dy = points[(index + 1) * 2 + 1] - points[index * 2 + 1]
      length = hypot(dx, dy)
    }
    val direction = if (length > 0.0001f) atan2(dy, dx) else PI.toFloat() / 4f
    val bearing = Math.toRadians((baseAngle + (nibRotations?.getOrNull(index) ?: 0f)).toDouble()).toFloat()
    val orientation = abs(sin(direction - bearing))
    val turnFactor = if (brush == "brush" && index > start && index + 1 < end) {
      val inX = points[index * 2] - points[(index - 1) * 2]
      val inY = points[index * 2 + 1] - points[(index - 1) * 2 + 1]
      val outX = points[(index + 1) * 2] - points[index * 2]
      val outY = points[(index + 1) * 2 + 1] - points[index * 2 + 1]
      val inLength = hypot(inX, inY)
      val outLength = hypot(outX, outY)
      if (inLength > 0.0001f && outLength > 0.0001f) {
        val cosine = ((inX * outX + inY * outY) / (inLength * outLength)).coerceIn(-1f, 1f)
        min(1f, kotlin.math.acos(cosine) / (PI.toFloat() / 2f))
      } else 0f
    } else 0f
    val geometryFactor = when (brush) {
      "fountain" -> 0.08f + orientation * 2.3f
      "marker" -> 0.22f + orientation * 1.45f
      else -> 0.25f + turnFactor * 1.7f + orientation * 0.95f
    }
    val pressure = pressureWidths?.getOrNull(index)?.takeIf { it.isFinite() }?.coerceIn(0.1f, 2.5f) ?: 1f
    val tilt = (tilts?.getOrNull(index) ?: 0f).coerceIn(0f, 1f)
    val spread = when (brush) {
      "brush" -> 0.55f
      "marker" -> 0.24f
      else -> 0.12f
    }
    (geometryFactor * pressure * (1f + tilt * spread)).coerceIn(0.1f, 4f)
  }
}

internal fun nativePdfNibContours(
  points: List<Float>,
  widths: List<Float>?,
  breaks: Set<Int>,
  nibRotations: List<Float>?,
  tilts: List<Float>?,
  brush: String,
  baseWidth: Float,
  baseAngleOverride: Float? = null,
): List<NativePdfNibContour> {
  val count = points.size / 2
  if (count < 2) return emptyList()
  val baseAngle = baseAngleOverride ?: if (brush == "marker") 20f else 45f
  val flat = brush == "marker"
  val ranges = mutableListOf<IntRange>()
  var start = 0
  for (index in 1 until count) {
    if (index in breaks) {
      if (index - start >= 2) ranges.add(start until index)
      start = index
    }
  }
  if (count - start >= 2) ranges.add(start until count)
  return ranges.mapNotNull { range ->
    val left = mutableListOf<Pair<Float, Float>>()
    val right = mutableListOf<Pair<Float, Float>>()
    for (index in range) {
      val before = max(range.first, index - 1)
      val after = min(range.last, index + 1)
      var tx = points[after * 2] - points[before * 2]
      var ty = points[after * 2 + 1] - points[before * 2 + 1]
      var tangentLength = hypot(tx, ty)
      if (tangentLength < 0.0001f) {
        tx = 1f
        ty = 0f
        tangentLength = 1f
      }
      val nx = -ty / tangentLength
      val ny = tx / tangentLength
      val rotation = nibRotations?.getOrNull(index) ?: 0f
      val tilt = (tilts?.getOrNull(index) ?: 0f).coerceIn(0f, 1f)
      val factor = widths?.getOrNull(index)?.coerceIn(0.1f, 2.5f) ?: 1f
      val sampleWidth = baseWidth * factor
      val angle = Math.toRadians((baseAngle + rotation).toDouble()).toFloat()
      val ux = cos(angle)
      val uy = sin(angle)
      val vx = -uy
      val vy = ux
      val baseAspect = if (flat) 0.32f else 0.1f
      val halfMajor = sampleWidth / 2f
      val halfMinor = max(0.15f, sampleWidth * (baseAspect + tilt * (0.76f - baseAspect)) / 2f)
      val shear = if (flat) sampleWidth * (0.34f + tilt * 0.12f) else 0f
      val corners = listOf(
        -ux * halfMajor - vx * halfMinor to -uy * halfMajor - vy * halfMinor,
        ux * halfMajor - vx * halfMinor to uy * halfMajor - vy * halfMinor,
        ux * halfMajor + vx * halfMinor + ux * shear to uy * halfMajor + vy * halfMinor + uy * shear,
        -ux * halfMajor + vx * halfMinor + ux * shear to -uy * halfMajor + vy * halfMinor + uy * shear,
      )
      val projections = corners.map { it.first * nx + it.second * ny }
      val maxProjection = projections.maxOrNull() ?: 0f
      val minProjection = projections.minOrNull() ?: 0f
      fun edgePoint(target: Float): Pair<Float, Float> {
        val edge = corners.zip(projections).filter { abs(it.second - target) < 0.001f }.map { it.first }
        val dx = edge.map { it.first }.average().toFloat()
        val dy = edge.map { it.second }.average().toFloat()
        return (points[index * 2] + dx) to (points[index * 2 + 1] + dy)
      }
      left.add(edgePoint(maxProjection))
      right.add(edgePoint(minProjection))
    }
    (left + right.asReversed()).takeIf { it.size >= 4 }?.let(::NativePdfNibContour)
  }
}

private fun normalizeDegrees(value: Float): Float = ((value % 360f) + 360f) % 360f
