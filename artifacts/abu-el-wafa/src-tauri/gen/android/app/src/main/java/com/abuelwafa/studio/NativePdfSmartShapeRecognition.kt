package com.abuelwafa.studio

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

internal data class NativePdfRecognizedShape(
  val type: String,
  val confidence: Float,
  val x1: Float = 0f,
  val y1: Float = 0f,
  val x2: Float = 0f,
  val y2: Float = 0f,
  val points: List<Float> = emptyList(),
  val closed: Boolean = false,
  val straightSegments: Boolean = false,
)

private data class SmartPoint(val x: Float, val y: Float)
private data class SmartBounds(val minX: Float, val minY: Float, val maxX: Float, val maxY: Float) {
  val width: Float get() = maxX - minX
  val height: Float get() = maxY - minY
}
private data class SmartProfile(
  val minConfidence: Float,
  val closureRatio: Float,
  val circleClosureRatio: Float,
  val circleCoverageRadians: Float,
)

internal fun recognizeNativePdfSmartShape(
  flatPoints: List<Float>,
  sensitivity: String,
): NativePdfRecognizedShape? {
  val profile = when (sensitivity) {
    "conservative" -> SmartProfile(0.96f, 0.06f, 0.14f, (Math.PI * 1.85).toFloat())
    "sensitive" -> SmartProfile(0.88f, 0.20f, 0.25f, (Math.PI * 1.62).toFloat())
    else -> SmartProfile(0.92f, 0.16f, 0.22f, (Math.PI * 1.70).toFloat())
  }
  if (flatPoints.size < 16 || flatPoints.size % 2 != 0) return null

  val points = mutableListOf<SmartPoint>()
  for (index in flatPoints.indices step 2) {
    val x = flatPoints[index]
    val y = flatPoints[index + 1]
    if (!x.isFinite() || !y.isFinite()) return null
    val point = SmartPoint(x, y)
    if (points.isEmpty() || distance(points.last(), point) > 0.01f) points.add(point)
  }
  if (points.size > MAX_RECOGNITION_POINTS) {
    val sampled = List(MAX_RECOGNITION_POINTS) { index ->
      points[(index * (points.lastIndex) / (MAX_RECOGNITION_POINTS - 1)).coerceIn(0, points.lastIndex)]
    }
    points.clear()
    points.addAll(sampled)
  }
  if (points.size < MIN_RECOGNITION_POINTS) return null

  val bounds = bounds(points)
  val diagonal = hypot(bounds.width, bounds.height)
  if (!diagonal.isFinite() || diagonal < MIN_SHAPE_DIAGONAL) return null

  val line = lineCandidate(points)
  if (line != null && line.confidence >= profile.minConfidence) return line

  val closure = distance(points.first(), points.last())
  val isClosed = closure <= max(4f, diagonal * profile.closureRatio)
  val nearlyClosedCircle = !isClosed &&
    closure <= max(6f, diagonal * profile.circleClosureRatio) &&
    circleCoverage(points, bounds) >= profile.circleCoverageRadians
  if (isClosed || nearlyClosedCircle) {
    val ellipse = ellipseCandidate(points, bounds)
    if (ellipse != null && ellipse.confidence >= profile.minConfidence) return ellipse
  }
  if (!isClosed) {
    val rightAngle = rightAngleCandidate(points, diagonal)
    return rightAngle?.takeIf { it.confidence >= profile.minConfidence }
  }

  val closed = points.toMutableList()
  if (distance(closed.first(), closed.last()) > 0.01f) closed.add(closed.first())
  val vertices = simplifyClosed(closed, max(1.6f, diagonal * 0.045f))
  if (vertices.size == 3) {
    val triangle = triangleCandidate(points, vertices, diagonal)
    if (triangle != null && triangle.confidence >= profile.minConfidence) return triangle
  }

  val rectangle = rectangleCandidate(points, bounds, diagonal)
  if (rectangle != null && rectangle.confidence >= profile.minConfidence) return rectangle

  val polygon = polygonCandidate(points, vertices, diagonal)
  return polygon?.takeIf { it.confidence >= profile.minConfidence }
}

internal fun nativePdfSmartShapePressureWidthFactor(widthFactors: List<Float>?): Float {
  val factors = widthFactors
    .orEmpty()
    .filter { it.isFinite() && it > 0f }
    .sorted()
  if (factors.size < 2 || factors.last() - factors.first() < MIN_PRESSURE_VARIATION) return 1f
  val middle = factors.size / 2
  return if (factors.size % 2 == 1) factors[middle]
  else (factors[middle - 1] + factors[middle]) / 2f
}

internal fun nativePdfSmartShapeHoldIsStable(
  elapsedMs: Long,
  holdDelayMs: Int,
  endX: Float,
  endY: Float,
  anchorX: Float,
  anchorY: Float,
  tolerance: Float,
): Boolean = elapsedMs >= holdDelayMs && tolerance >= 0f &&
  endX.isFinite() && endY.isFinite() && anchorX.isFinite() && anchorY.isFinite() &&
  hypot(endX - anchorX, endY - anchorY) <= tolerance

private fun lineCandidate(points: List<SmartPoint>): NativePdfRecognizedShape? {
  val start = points.first()
  val end = points.last()
  val length = distance(start, end)
  if (length < MIN_SHAPE_DIAGONAL) return null
  val errors = points.map { pointSegmentDistance(it, start, end) }
  val pathRatio = pathLength(points) / length
  val p90 = percentile(errors, 0.9f) / length
  val maximum = errors.maxOrNull()?.div(length) ?: return null
  if (pathRatio > 1.65f || p90 > 0.045f || maximum > 0.12f) return null
  val confidence = min(0.99f, 0.985f - p90 * 1.5f - max(0f, pathRatio - 1f) * 0.035f)
  return NativePdfRecognizedShape(
    type = "line",
    confidence = confidence,
    x1 = start.x,
    y1 = start.y,
    x2 = end.x,
    y2 = end.y,
  )
}

private fun ellipseCandidate(points: List<SmartPoint>, box: SmartBounds): NativePdfRecognizedShape? {
  val rx = box.width / 2f
  val ry = box.height / 2f
  if (min(rx, ry) < 6f || max(rx, ry) / min(rx, ry) > 5f) return null
  val centerX = (box.minX + box.maxX) / 2f
  val centerY = (box.minY + box.maxY) / 2f
  val errors = points.map { point ->
    abs(hypot((point.x - centerX) / rx, (point.y - centerY) / ry) - 1f)
  }
  val average = errors.average().toFloat()
  val p90 = percentile(errors, 0.9f)
  if (average > 0.09f || p90 > 0.18f) return null
  val nearRound = max(rx, ry) / min(rx, ry) < 1.18f
  if (nearRound) {
    val radius = (rx + ry) / 2f
    return NativePdfRecognizedShape(
      type = "circle",
      confidence = min(0.99f, 0.97f - average * 0.5f - p90 * 0.2f),
      x1 = centerX - radius,
      y1 = centerY - radius,
      x2 = centerX + radius,
      y2 = centerY + radius,
    )
  }
  return NativePdfRecognizedShape(
    type = "ellipse",
    confidence = min(0.99f, 0.97f - average * 0.5f - p90 * 0.2f),
    x1 = box.minX,
    y1 = box.minY,
    x2 = box.maxX,
    y2 = box.maxY,
  )
}

private fun rectangleCandidate(
  points: List<SmartPoint>,
  box: SmartBounds,
  diagonal: Float,
): NativePdfRecognizedShape? {
  if (box.width < 8f || box.height < 8f) return null
  val corners = listOf(
    SmartPoint(box.minX, box.minY),
    SmartPoint(box.maxX, box.minY),
    SmartPoint(box.maxX, box.maxY),
    SmartPoint(box.minX, box.maxY),
  )
  val residual = polygonResidual(points, corners) / diagonal
  if (residual > 0.035f) return null
  return NativePdfRecognizedShape(
    type = "rect",
    confidence = min(0.99f, 0.98f - residual * 1.2f),
    x1 = box.minX,
    y1 = box.minY,
    x2 = box.maxX,
    y2 = box.maxY,
  )
}

private fun triangleCandidate(
  points: List<SmartPoint>,
  vertices: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? {
  if (vertices.size != 3) return null
  val sideLengths = vertices.indices.map { index ->
    distance(vertices[index], vertices[(index + 1) % vertices.size])
  }
  if (sideLengths.any { it < diagonal * 0.16f }) return null
  val residual = polygonResidual(points, vertices) / diagonal
  if (residual > 0.045f) return null
  return NativePdfRecognizedShape(
    type = "triangle",
    confidence = min(0.99f, 0.97f - residual),
    points = vertices.flatMap { listOf(it.x, it.y) },
    closed = true,
    straightSegments = true,
  )
}

private fun polygonCandidate(
  points: List<SmartPoint>,
  vertices: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? {
  if (vertices.size !in 4..8) return null
  val sides = vertices.indices.map { index ->
    distance(vertices[index], vertices[(index + 1) % vertices.size])
  }
  if (sides.any { it < max(10f, diagonal * 0.045f) }) return null
  if (hasSelfIntersection(vertices)) return null
  val residual = polygonResidual(points, vertices) / diagonal
  if (residual > 0.018f) return null
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = min(0.96f, 0.96f - residual * 2f),
    points = vertices.flatMap { listOf(it.x, it.y) },
    closed = true,
    straightSegments = true,
  )
}

private fun hasSelfIntersection(vertices: List<SmartPoint>): Boolean {
  for (first in vertices.indices) {
    val firstNext = (first + 1) % vertices.size
    for (second in first + 1 until vertices.size) {
      val secondNext = (second + 1) % vertices.size
      if (first == second || firstNext == second || secondNext == first) continue
      if (segmentsCross(vertices[first], vertices[firstNext], vertices[second], vertices[secondNext])) return true
    }
  }
  return false
}

private fun rightAngleCandidate(points: List<SmartPoint>, diagonal: Float): NativePdfRecognizedShape? {
  val vertices = simplifyOpen(points, max(1.5f, diagonal * 0.035f))
  if (vertices.size != 3) return null
  val first = vertices[0]
  val corner = vertices[1]
  val last = vertices[2]
  val firstLength = distance(first, corner)
  val secondLength = distance(corner, last)
  if (min(firstLength, secondLength) < diagonal * 0.16f) return null
  val residual = (points.sumOf { point ->
    min(pointSegmentDistance(point, first, corner), pointSegmentDistance(point, corner, last)).toDouble()
  } / points.size / diagonal).toFloat()
  if (residual > 0.018f) return null

  val firstAngle = atan2(first.y - corner.y, first.x - corner.x)
  val secondAngle = atan2(last.y - corner.y, last.x - corner.x)
  val difference = wrapRadians(secondAngle - firstAngle)
  val target = if (difference >= 0f) (Math.PI / 2).toFloat() else (-Math.PI / 2).toFloat()
  val correction = wrapRadians(difference - target)
  if (abs(correction) > Math.toRadians(35.0).toFloat()) return null

  val correctedFirstAngle = firstAngle + correction / 2f
  val correctedSecondAngle = secondAngle - correction / 2f
  val correctedFirst = SmartPoint(
    corner.x + cos(correctedFirstAngle) * firstLength,
    corner.y + sin(correctedFirstAngle) * firstLength,
  )
  val correctedLast = SmartPoint(
    corner.x + cos(correctedSecondAngle) * secondLength,
    corner.y + sin(correctedSecondAngle) * secondLength,
  )
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = min(0.96f, 0.96f - residual * 2f),
    points = listOf(correctedFirst, corner, correctedLast).flatMap { listOf(it.x, it.y) },
    straightSegments = true,
  )
}

private fun circleCoverage(points: List<SmartPoint>, box: SmartBounds): Float {
  val centerX = (box.minX + box.maxX) / 2f
  val centerY = (box.minY + box.maxY) / 2f
  val angles = points.map { atan2(it.y - centerY, it.x - centerX) }.sorted()
  if (angles.size < 3) return 0f
  var largestGap = 0f
  for (index in angles.indices) {
    val next = angles[(index + 1) % angles.size] + if (index == angles.lastIndex) (Math.PI * 2).toFloat() else 0f
    largestGap = max(largestGap, next - angles[index])
  }
  return (Math.PI * 2).toFloat() - largestGap
}

private fun simplifyOpen(points: List<SmartPoint>, epsilon: Float): List<SmartPoint> {
  if (points.size <= 2) return points
  var maxDistance = 0f
  var split = 0
  for (index in 1 until points.lastIndex) {
    val distance = pointSegmentDistance(points[index], points.first(), points.last())
    if (distance > maxDistance) {
      maxDistance = distance
      split = index
    }
  }
  if (maxDistance <= epsilon) return listOf(points.first(), points.last())
  return simplifyOpen(points.subList(0, split + 1), epsilon).dropLast(1) +
    simplifyOpen(points.subList(split, points.size), epsilon)
}

private fun simplifyClosed(points: List<SmartPoint>, epsilon: Float): List<SmartPoint> {
  if (points.size < 5) return emptyList()
  var farthest = 1
  var farthestDistance = 0f
  for (index in 1 until points.lastIndex) {
    val distance = distance(points.first(), points[index])
    if (distance > farthestDistance) {
      farthestDistance = distance
      farthest = index
    }
  }
  val firstArc = simplifyOpen(points.subList(0, farthest + 1), epsilon)
  val secondArc = simplifyOpen(points.subList(farthest, points.size) + points.first(), epsilon)
  val vertices = (firstArc.dropLast(1) + secondArc.dropLast(1)).toMutableList()
  while (vertices.size > 3 && distance(vertices.first(), vertices.last()) < epsilon * 1.5f) {
    vertices.removeAt(vertices.lastIndex)
  }
  return vertices
}

private fun polygonResidual(points: List<SmartPoint>, vertices: List<SmartPoint>): Float {
  if (vertices.size < 3) return Float.POSITIVE_INFINITY
  return percentile(points.map { point ->
    vertices.indices.minOf { index ->
      pointSegmentDistance(point, vertices[index], vertices[(index + 1) % vertices.size])
    }
  }, 0.9f)
}

private fun segmentsCross(a: SmartPoint, b: SmartPoint, c: SmartPoint, d: SmartPoint): Boolean {
  fun orient(p: SmartPoint, q: SmartPoint, r: SmartPoint) =
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  val abC = orient(a, b, c)
  val abD = orient(a, b, d)
  val cdA = orient(c, d, a)
  val cdB = orient(c, d, b)
  return abC * abD < 0f && cdA * cdB < 0f
}

private fun bounds(points: List<SmartPoint>) = SmartBounds(
  minX = points.minOf { it.x },
  minY = points.minOf { it.y },
  maxX = points.maxOf { it.x },
  maxY = points.maxOf { it.y },
)

private fun pathLength(points: List<SmartPoint>): Float =
  points.zipWithNext().sumOf { (first, second) -> distance(first, second).toDouble() }.toFloat()

private fun distance(first: SmartPoint, second: SmartPoint): Float = hypot(first.x - second.x, first.y - second.y)

private fun pointSegmentDistance(point: SmartPoint, start: SmartPoint, end: SmartPoint): Float {
  val dx = end.x - start.x
  val dy = end.y - start.y
  val lengthSquared = dx * dx + dy * dy
  val t = if (lengthSquared > 0f) {
    (((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared).coerceIn(0f, 1f)
  } else {
    0f
  }
  return hypot(point.x - start.x - t * dx, point.y - start.y - t * dy)
}

private fun percentile(values: List<Float>, fraction: Float): Float {
  if (values.isEmpty()) return Float.POSITIVE_INFINITY
  val sorted = values.sorted()
  val index = ((sorted.lastIndex) * fraction).toInt().coerceIn(0, sorted.lastIndex)
  return sorted[index]
}

private fun wrapRadians(value: Float): Float {
  var wrapped = value
  val fullTurn = (Math.PI * 2).toFloat()
  while (wrapped <= -Math.PI) wrapped += fullTurn
  while (wrapped > Math.PI) wrapped -= fullTurn
  return wrapped
}

private const val MIN_RECOGNITION_POINTS = 8
private const val MAX_RECOGNITION_POINTS = 320
private const val MIN_SHAPE_DIAGONAL = 24f
private const val MIN_PRESSURE_VARIATION = 0.035f
