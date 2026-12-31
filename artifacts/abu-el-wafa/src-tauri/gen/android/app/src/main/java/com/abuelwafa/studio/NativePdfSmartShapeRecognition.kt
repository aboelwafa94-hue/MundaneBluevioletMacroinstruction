package com.abuelwafa.studio

import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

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
  val shapeKind: String? = null,
  val chevronHead: Boolean = false,
  val doubleHead: Boolean = false,
  val smooth: Boolean = false,
  val cloud: Boolean = false,
  val heart: Boolean = false,
  val breaks: List<Int> = emptyList(),
  val templateScore: Float? = null,
  val arrowHead: Boolean = false,
)

internal data class SmartPoint(val x: Float, val y: Float)
private data class SmartCircle(
  val centerX: Float,
  val centerY: Float,
  val radius: Float,
  val rms: Float,
  val worst: Float,
)
private data class SmartPeak(val index: Int)
internal data class SmartBounds(val minX: Float, val minY: Float, val maxX: Float, val maxY: Float) {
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

  val doubleArrow = doubleArrowCandidate(points, diagonal)
  if (doubleArrow != null && doubleArrow.confidence >= profile.minConfidence) return doubleArrow
  val oneWingDoubleArrow = singleWingDoubleArrowCandidate(points, diagonal)
  if (oneWingDoubleArrow != null && oneWingDoubleArrow.confidence >= profile.minConfidence) {
    return oneWingDoubleArrow
  }
  val arrow = arrowCandidate(points, diagonal)
  if (arrow != null && arrow.confidence >= profile.minConfidence) return arrow
  val curvedArrow = curvedArrowCandidate(points, diagonal)
  if (curvedArrow != null && curvedArrow.confidence >= profile.minConfidence) return curvedArrow
  val oneWingArrow = oneWingArrowCandidate(points, diagonal)
  if (oneWingArrow != null && oneWingArrow.confidence >= profile.minConfidence) return oneWingArrow
  val curvedOneWingArrow = curvedOneWingArrowCandidate(points, diagonal)
  if (curvedOneWingArrow != null && curvedOneWingArrow.confidence >= profile.minConfidence) {
    return curvedOneWingArrow
  }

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
    val template = matchNativePdfOpenTemplate(points, bounds)
    if (template != null && template.confidence >= profile.minConfidence) return template
    val arc = arcCandidate(points, diagonal)
    if (arc != null && arc.confidence >= profile.minConfidence) return arc
    val axes = axesCandidate(points, diagonal)
    if (axes != null && axes.confidence >= profile.minConfidence) return axes
    val rightAngle = rightAngleCandidate(points, diagonal)
    return rightAngle?.takeIf { it.confidence >= profile.minConfidence }
  }

  val closed = points.toMutableList()
  if (distance(closed.first(), closed.last()) > 0.01f) closed.add(closed.first())
  val vertices = simplifyClosed(closed, max(1.6f, diagonal * 0.045f))
  val star = starCandidate(vertices, diagonal)
  if (star != null && star.confidence >= profile.minConfidence) return star
  val heart = heartCandidate(points, bounds)
  if (heart != null && heart.confidence >= profile.minConfidence) return heart
  val cloud = cloudCandidate(closed, bounds, diagonal)
  val template = matchNativePdfClosedTemplate(points, bounds)
  if (template != null && template.confidence >= profile.minConfidence &&
    (cloud == null || (template.templateScore ?: Float.POSITIVE_INFINITY) <= 0.02f)
  ) return template
  if (cloud != null && cloud.confidence >= profile.minConfidence) return cloud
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

private fun fitCircle(points: List<SmartPoint>): SmartCircle? {
  val count = points.size
  if (count < 3) return null
  val meanX = points.sumOf { it.x.toDouble() } / count
  val meanY = points.sumOf { it.y.toDouble() } / count
  var suu = 0.0
  var suv = 0.0
  var svv = 0.0
  var suuu = 0.0
  var svvv = 0.0
  var suvv = 0.0
  var svuu = 0.0
  for (point in points) {
    val u = point.x - meanX
    val v = point.y - meanY
    suu += u * u
    suv += u * v
    svv += v * v
    suuu += u * u * u
    svvv += v * v * v
    suvv += u * v * v
    svuu += v * u * u
  }
  val determinant = suu * svv - suv * suv
  if (abs(determinant) < 1e-9) return null
  val rhsU = (suuu + suvv) / 2.0
  val rhsV = (svvv + svuu) / 2.0
  val centerU = (rhsU * svv - rhsV * suv) / determinant
  val centerV = (suu * rhsV - suv * rhsU) / determinant
  val centerX = meanX + centerU
  val centerY = meanY + centerV
  val radius = sqrt(centerU * centerU + centerV * centerV + (suu + svv) / count)
  if (!radius.isFinite() || radius <= 0.0) return null
  val rms = sqrt(points.sumOf { point ->
    val dx = point.x - centerX
    val dy = point.y - centerY
    val error = hypot(dx, dy) - radius
    error * error
  } / count)
  val worst = points.maxOf { point ->
    abs(hypot(point.x - centerX, point.y - centerY) - radius)
  }
  return SmartCircle(centerX.toFloat(), centerY.toFloat(), radius.toFloat(), rms.toFloat(), worst.toFloat())
}

private fun arcCandidate(points: List<SmartPoint>, diagonal: Float): NativePdfRecognizedShape? {
  if (pathLength(points) < 40f) return null
  val circle = fitCircle(points) ?: return null
  if (circle.rms / circle.radius > 0.035f || circle.radius > diagonal * 3f) return null
  val angles = points.map { atan2(it.y - circle.centerY, it.x - circle.centerX) }
  var sweep = 0f
  for (index in 1 until angles.size) {
    var delta = angles[index] - angles[index - 1]
    while (delta > Math.PI.toFloat()) delta -= (Math.PI * 2).toFloat()
    while (delta < -Math.PI.toFloat()) delta += (Math.PI * 2).toFloat()
    sweep += delta
  }
  val degrees = abs(sweep) * 180f / Math.PI.toFloat()
  if (degrees < 45f || degrees > 270f) return null
  val start = angles.first()
  val steps = max(8, ceil(abs(sweep) / 0.1f).toInt())
  val fittedPoints = (0..steps).flatMap { index ->
    val angle = start + sweep * index / steps
    listOf(
      circle.centerX + circle.radius * cos(angle),
      circle.centerY + circle.radius * sin(angle),
    )
  }
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = min(0.97f, 0.99f - circle.rms / circle.radius),
    points = fittedPoints,
    shapeKind = "arc",
    smooth = true,
  )
}

private fun arrowCandidate(points: List<SmartPoint>, diagonal: Float): NativePdfRecognizedShape? =
  arrowCandidateForward(points, diagonal) ?: arrowCandidateForward(points.asReversed(), diagonal)

private fun arrowCandidateForward(points: List<SmartPoint>, diagonal: Float): NativePdfRecognizedShape? {
  if (points.size < MIN_RECOGNITION_POINTS ||
    distance(points.first(), points.last()) <= max(5f, diagonal * 0.16f)
  ) return null
  val samples = if (points.size > MAX_ARROW_SAMPLES) {
    List(MAX_ARROW_SAMPLES) { index ->
      points[(index * points.lastIndex / (MAX_ARROW_SAMPLES - 1)).coerceIn(0, points.lastIndex)]
    }
  } else {
    points
  }
  val start = samples.first()
  val total = pathLength(samples)
  if (total < MIN_ARROW_PATH_LENGTH) return null
  val tolerance = max(5f, diagonal * 0.09f)
  var bestShape: NativePdfRecognizedShape? = null
  var bestShaftLength = 0f

  for (tipIndex in 3 until samples.size - 3) {
    val tip = samples[tipIndex]
    val shaftLength = distance(start, tip)
    if (shaftLength < total * 0.4f) continue
    for (returnIndex in tipIndex + 2 until samples.lastIndex) {
      if (distance(tip, samples[returnIndex]) > tolerance) continue
      val branchA = farthestFrom(tip, samples, tipIndex + 1, returnIndex) ?: continue
      val branchB = farthestFrom(
        tip,
        samples,
        returnIndex + 1,
        min(samples.size, returnIndex + MAX_ARROW_BRANCH_SAMPLES),
      ) ?: continue
      val branchALength = distance(tip, branchA)
      val branchBLength = distance(tip, branchB)
      if (branchALength < diagonal * 0.07f || branchBLength < diagonal * 0.07f ||
        branchALength > diagonal * 0.32f || branchBLength > diagonal * 0.32f
      ) continue

      val shaftX = tip.x - start.x
      val shaftY = tip.y - start.y
      val branchAX = branchA.x - tip.x
      val branchAY = branchA.y - tip.y
      val branchBX = branchB.x - tip.x
      val branchBY = branchB.y - tip.y
      val crossA = shaftX * branchAY - shaftY * branchAX
      val crossB = shaftX * branchBY - shaftY * branchBX
      if (crossA * crossB >= 0f) continue
      fun branchAngle(branchX: Float, branchY: Float): Float = acos(
        ((-shaftX * branchX - shaftY * branchY) /
          (shaftLength * hypot(branchX, branchY))).coerceIn(-1f, 1f),
      )
      val angleA = branchAngle(branchAX, branchAY)
      val angleB = branchAngle(branchBX, branchBY)
      if (angleA < 0.25f || angleA > 1.45f || angleB < 0.25f || angleB > 1.45f) continue
      val shaftErrors = samples.subList(0, tipIndex + 1)
        .map { pointSegmentDistance(it, start, tip) }
      if (percentile(shaftErrors, 0.9f) / shaftLength > 0.045f) continue
      if (shaftLength <= bestShaftLength) continue
      bestShaftLength = shaftLength
      bestShape = NativePdfRecognizedShape(
        type = "arrow",
        confidence = min(0.99f, 0.965f - max(angleA, angleB) * 0.01f),
        x1 = start.x,
        y1 = start.y,
        x2 = tip.x,
        y2 = tip.y,
        chevronHead = true,
      )
    }
  }
  return bestShape
}

private fun curvedArrowCandidate(
  points: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? =
  curvedArrowCandidateForward(points, diagonal) ?: curvedArrowCandidateForward(points.asReversed(), diagonal)

private fun curvedArrowCandidateForward(
  points: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? {
  val samples = sampleArrowPoints(points)
  val total = pathLength(samples)
  if (samples.size < 10 || total < 60f) return null
  val tolerance = max(5f, diagonal * 0.09f)
  val candidates = mutableListOf<Triple<Float, Float, NativePdfRecognizedShape>>()

  for (tipIndex in 5 until samples.size - 3) {
    val tip = samples[tipIndex]
    val shaft = samples.subList(0, tipIndex + 1)
    if (pathLength(shaft) < total * 0.4f || distance(samples.first(), tip) < diagonal * 0.35f) continue
    val circle = fitCircle(shaft) ?: continue
    if (circle.rms / circle.radius > 0.07f || circle.worst / circle.radius > 0.14f ||
      !bendsEnough(shaft)
    ) continue
    val (startAngle, sweep) = sweepAround(shaft, circle)
    val degrees = abs(sweep) * 180f / Math.PI.toFloat()
    if (degrees < 25f || degrees > 260f) continue

    for (returnIndex in tipIndex + 2 until samples.lastIndex) {
      if (distance(tip, samples[returnIndex]) > tolerance) continue
      val wingA = farthestFrom(tip, samples, tipIndex + 1, returnIndex) ?: continue
      val wingB = farthestFrom(
        tip,
        samples,
        returnIndex + 1,
        min(samples.size, returnIndex + MAX_ARROW_BRANCH_SAMPLES),
      ) ?: continue
      val lengthA = distance(tip, wingA)
      val lengthB = distance(tip, wingB)
      if (lengthA < diagonal * 0.07f || lengthB < diagonal * 0.07f ||
        lengthA > diagonal * 0.32f || lengthB > diagonal * 0.32f
      ) continue

      val tipAngle = startAngle + sweep
      val direction = if (sweep < 0f) -1f else 1f
      val tangentX = -sin(tipAngle) * direction
      val tangentY = cos(tipAngle) * direction
      val aX = wingA.x - tip.x
      val aY = wingA.y - tip.y
      val bX = wingB.x - tip.x
      val bY = wingB.y - tip.y
      if ((tangentX * aY - tangentY * aX) * (tangentX * bY - tangentY * bX) >= 0f) continue
      val angleA = acos(((-tangentX * aX - tangentY * aY) / lengthA).coerceIn(-1f, 1f))
      val angleB = acos(((-tangentX * bX - tangentY * bY) / lengthB).coerceIn(-1f, 1f))
      if (angleA < 0.25f || angleA > 1.3f || angleB < 0.25f || angleB > 1.3f) continue

      val path = sampledArc(circle, startAngle, sweep)
      val shape = NativePdfRecognizedShape(
        type = "polyline",
        confidence = 0.96f,
        points = path.flatMap { listOf(it.x, it.y) },
        chevronHead = true,
        arrowHead = true,
        smooth = true,
      )
      val fit = circle.rms / circle.radius
      val balance = abs(lengthA - lengthB) / (lengthA + lengthB)
      candidates.add(Triple(fit, balance, shape))
    }
  }

  if (candidates.isEmpty()) return null
  val bestFit = candidates.minOf { it.first }
  return candidates
    .filter { it.first <= bestFit * 1.4f + 0.006f }
    .minByOrNull { it.second }
    ?.third
}

private fun curvedOneWingArrowCandidate(
  points: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? =
  curvedOneWingArrowCandidateForward(points, diagonal) ?:
    curvedOneWingArrowCandidateForward(points.asReversed(), diagonal)

private fun curvedOneWingArrowCandidateForward(
  points: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? {
  val samples = sampleArrowPoints(points)
  val total = pathLength(samples)
  if (samples.size < 14 || total < 70f) return null
  var best: NativePdfRecognizedShape? = null
  var bestFit = Float.POSITIVE_INFINITY

  for (tipIndex in (samples.size * 0.6f).toInt() until samples.size - 3) {
    val tip = samples[tipIndex]
    val wing = samples.last()
    val wingLength = distance(tip, wing)
    val shaft = samples.subList(0, tipIndex + 1)
    val shaftPath = pathLength(shaft)
    if (wingLength < diagonal * 0.08f || wingLength > diagonal * 0.3f ||
      shaftPath < total * 0.7f || distance(samples.first(), tip) < diagonal * 0.35f
    ) continue
    val wingError = percentile(
      samples.subList(tipIndex, samples.size).map { pointSegmentDistance(it, tip, wing) },
      0.9f,
    ) / wingLength
    if (wingError > 0.12f) continue
    val circle = fitCircle(shaft) ?: continue
    if (circle.rms / circle.radius > 0.05f || circle.worst / circle.radius > 0.09f ||
      !bendsEnough(shaft)
    ) continue
    val (startAngle, sweep) = sweepAround(shaft, circle)
    val degrees = abs(sweep) * 180f / Math.PI.toFloat()
    if (degrees < 25f || degrees > 260f) continue
    val tipAngle = startAngle + sweep
    val direction = if (sweep < 0f) -1f else 1f
    val tangentX = -sin(tipAngle) * direction
    val tangentY = cos(tipAngle) * direction
    val branchX = wing.x - tip.x
    val branchY = wing.y - tip.y
    val angle = acos((-(tangentX * branchX + tangentY * branchY) / wingLength).coerceIn(-1f, 1f))
    if (angle < 0.4f || angle > 1.25f) continue
    val fit = circle.rms / circle.radius
    if (fit >= bestFit) continue
    bestFit = fit
    best = NativePdfRecognizedShape(
      type = "polyline",
      confidence = 0.96f,
      points = sampledArc(circle, startAngle, sweep).flatMap { listOf(it.x, it.y) },
      chevronHead = true,
      arrowHead = true,
      smooth = true,
    )
  }
  return best
}

private fun sampleArrowPoints(points: List<SmartPoint>): List<SmartPoint> =
  if (points.size > MAX_ARROW_SAMPLES) {
    List(MAX_ARROW_SAMPLES) { index ->
      points[(index * points.lastIndex / (MAX_ARROW_SAMPLES - 1)).coerceIn(0, points.lastIndex)]
    }
  } else {
    points
  }

private fun bendsEnough(points: List<SmartPoint>): Boolean {
  val start = points.firstOrNull() ?: return false
  val end = points.lastOrNull() ?: return false
  val chord = distance(start, end)
  if (chord <= 0f) return false
  return points.maxOf { pointSegmentDistance(it, start, end) } >= chord * 0.07f
}

private fun sweepAround(points: List<SmartPoint>, circle: SmartCircle): Pair<Float, Float> {
  val angles = points.map { atan2(it.y - circle.centerY, it.x - circle.centerX) }
  var sweep = 0f
  for (index in 1 until angles.size) {
    var delta = angles[index] - angles[index - 1]
    while (delta > Math.PI.toFloat()) delta -= (Math.PI * 2).toFloat()
    while (delta < -Math.PI.toFloat()) delta += (Math.PI * 2).toFloat()
    sweep += delta
  }
  return angles.first() to sweep
}

private fun sampledArc(circle: SmartCircle, start: Float, sweep: Float): List<SmartPoint> {
  val steps = max(8, ceil(abs(sweep) / 0.1f).toInt())
  return (0..steps).map { index ->
    val angle = start + sweep * index / steps
    SmartPoint(
      circle.centerX + circle.radius * cos(angle),
      circle.centerY + circle.radius * sin(angle),
    )
  }
}

private fun oneWingArrowCandidate(points: List<SmartPoint>, diagonal: Float): NativePdfRecognizedShape? =
  oneWingArrowCandidateForward(points, diagonal) ?: oneWingArrowCandidateForward(points.asReversed(), diagonal)

private fun oneWingArrowCandidateForward(
  points: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? {
  val total = pathLength(points)
  if (points.size < MIN_RECOGNITION_POINTS || total < 50f) return null
  val tail = points.first()
  val wing = points.last()
  var bestShape: NativePdfRecognizedShape? = null
  var bestError = Float.POSITIVE_INFINITY

  for (tipIndex in (points.size * 0.55f).toInt() until points.size - 3) {
    val tip = points[tipIndex]
    val shaftLength = distance(tail, tip)
    val wingLength = distance(tip, wing)
    if (shaftLength < 40f || pathLength(points.subList(0, tipIndex + 1)) < total * 0.7f) continue
    if (wingLength < diagonal * 0.07f || wingLength > min(diagonal * 0.3f, shaftLength * 0.35f)) continue

    val shaftError = percentile(
      points.subList(0, tipIndex + 1).map { pointSegmentDistance(it, tail, tip) },
      0.9f,
    ) / shaftLength
    val wingError = percentile(
      points.subList(tipIndex, points.size).map { pointSegmentDistance(it, tip, wing) },
      0.9f,
    ) / wingLength
    if (shaftError > 0.04f || wingError > 0.12f) continue

    val backX = tail.x - tip.x
    val backY = tail.y - tip.y
    val branchX = wing.x - tip.x
    val branchY = wing.y - tip.y
    val angle = acos(
      ((backX * branchX + backY * branchY) / (shaftLength * wingLength)).coerceIn(-1f, 1f),
    )
    if (angle < 0.4f || angle > 1.25f) continue
    val error = shaftError + wingError
    if (error >= bestError) continue
    bestError = error
    bestShape = NativePdfRecognizedShape(
      type = "arrow",
      confidence = 0.96f,
      x1 = tail.x,
      y1 = tail.y,
      x2 = tip.x,
      y2 = tip.y,
      chevronHead = true,
    )
  }
  return bestShape
}

private fun singleWingDoubleArrowCandidate(
  points: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? {
  val vertices = simplifyOpen(points, max(1.5f, diagonal * 0.025f))
  if (vertices.size != 4) return null
  val (wingA, tipA, tipB, wingB) = vertices
  val shaftLength = distance(tipA, tipB)
  val total = pathLength(points)
  if (shaftLength < 60f || shaftLength < total * 0.7f) return null

  fun validWing(tip: SmartPoint, wing: SmartPoint, other: SmartPoint): Boolean {
    val wingLength = distance(tip, wing)
    if (wingLength < diagonal * 0.07f || wingLength > min(diagonal * 0.3f, shaftLength * 0.3f)) {
      return false
    }
    val backX = other.x - tip.x
    val backY = other.y - tip.y
    val branchX = wing.x - tip.x
    val branchY = wing.y - tip.y
    val angle = acos(
      ((backX * branchX + backY * branchY) / (shaftLength * wingLength)).coerceIn(-1f, 1f),
    )
    return angle in 0.4f..1.25f
  }

  if (!validWing(tipA, wingA, tipB) || !validWing(tipB, wingB, tipA)) return null
  val shaftErrors = points
    .filter { distance(it, wingA) > 1f && distance(it, wingB) > 1f }
    .filter { distance(it, tipA) > shaftLength * 0.2f && distance(it, tipB) > shaftLength * 0.2f }
    .map { pointSegmentDistance(it, tipA, tipB) }
  if (shaftErrors.size < 4 || percentile(shaftErrors, 0.9f) / shaftLength > 0.045f) return null

  return NativePdfRecognizedShape(
    type = "arrow",
    confidence = 0.96f,
    x1 = tipA.x,
    y1 = tipA.y,
    x2 = tipB.x,
    y2 = tipB.y,
    chevronHead = true,
    doubleHead = true,
  )
}

private fun doubleArrowCandidate(
  points: List<SmartPoint>,
  diagonal: Float,
): NativePdfRecognizedShape? {
  if (points.size < 14) return null
  var start = points.first()
  var end = points[1]
  var span = 0f
  for (firstIndex in points.indices) {
    for (secondIndex in firstIndex + 1 until points.size) {
      val distance = distance(points[firstIndex], points[secondIndex])
      if (distance > span) {
        span = distance
        start = points[firstIndex]
        end = points[secondIndex]
      }
    }
  }
  if (span < 60f || span < diagonal * 0.8f || pathLength(points) > span * 3f) return null

  val unitX = (end.x - start.x) / span
  val unitY = (end.y - start.y) / span
  val local = points.map { point ->
    val dx = point.x - start.x
    val dy = point.y - start.y
    (dx * unitX + dy * unitY) to (-dx * unitY + dy * unitX)
  }
  val tolerance = max(5f, span * 0.07f)
  val zone = span * 0.3f
  if (local.any { (t, d) -> abs(d) > tolerance && t > zone && t < span - zone }) return null
  val bins = local
    .filter { (_, d) -> abs(d) <= tolerance }
    .map { (t, _) -> (t / span).coerceIn(0f, 0.999f).let { (it * 6).toInt() } }
    .toSet()
  if (bins.size < 6) return null

  for (atFar in listOf(false, true)) {
    val wings = local.filter { (t, d) ->
      (if (atFar) t > span - zone else t < zone) && abs(d) > tolerance
    }
    for (sign in listOf(1f, -1f)) {
      val side = wings.filter { (_, d) -> d * sign > 0f }
      if (side.isEmpty()) return null
      val outer = side.maxByOrNull { (_, d) -> abs(d) } ?: return null
      val inward = if (atFar) span - outer.first else outer.first
      val angle = atan2(abs(outer.second), inward)
      val length = hypot(inward, outer.second)
      if (inward <= 0f || angle < 0.25f || angle > 1.2f ||
        length < span * 0.07f || length > span * 0.32f
      ) return null
    }
  }
  return NativePdfRecognizedShape(
    type = "arrow",
    confidence = 0.96f,
    x1 = start.x,
    y1 = start.y,
    x2 = end.x,
    y2 = end.y,
    chevronHead = true,
    doubleHead = true,
  )
}

private fun farthestFrom(
  origin: SmartPoint,
  points: List<SmartPoint>,
  startIndex: Int,
  endIndex: Int,
): SmartPoint? {
  if (startIndex !in points.indices || endIndex <= startIndex) return null
  val stop = endIndex.coerceAtMost(points.size)
  var farthest = points[startIndex]
  var farthestDistance = distance(origin, farthest)
  for (index in startIndex + 1 until stop) {
    val candidateDistance = distance(origin, points[index])
    if (candidateDistance > farthestDistance) {
      farthest = points[index]
      farthestDistance = candidateDistance
    }
  }
  return farthest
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

private fun starCandidate(vertices: List<SmartPoint>, diagonal: Float): NativePdfRecognizedShape? {
  if (vertices.size != 5 && vertices.size != 10) return null
  val center = SmartPoint(
    vertices.sumOf { it.x.toDouble() }.toFloat() / vertices.size,
    vertices.sumOf { it.y.toDouble() }.toFloat() / vertices.size,
  )
  val radii = vertices.map { distance(it, center) }
  if (radii.any { it <= 0f }) return null
  if (vertices.size == 5) {
    var crossings = 0
    for (firstIndex in vertices.indices) {
      for (secondIndex in firstIndex + 1 until vertices.size) {
        if (secondIndex == firstIndex + 1 ||
          (firstIndex == 0 && secondIndex == vertices.lastIndex)
        ) continue
        if (segmentsCross(
            vertices[firstIndex],
            vertices[(firstIndex + 1) % vertices.size],
            vertices[secondIndex],
            vertices[(secondIndex + 1) % vertices.size],
          )
        ) crossings++
      }
    }
    if (crossings != 5 || radii.maxOrNull()!! / max(1f, radii.minOrNull()!!) > 1.45f) return null
    return regularStar(vertices, center, 0.95f)
  }

  val ordered = vertices.sortedBy { atan2(it.y - center.y, it.x - center.x) }
  val orderedRadii = ordered.map { distance(it, center) }
  val gaps = ordered.indices.map { index ->
    val next = ordered[(index + 1) % ordered.size]
    (atan2(next.y - center.y, next.x - center.x) -
      atan2(ordered[index].y - center.y, ordered[index].x - center.x) +
      (Math.PI * 2).toFloat()) % (Math.PI * 2).toFloat()
  }
  if (gaps.any { it < 0.30f || it > 0.96f }) return null
  val bestRatio = (0..1).maxOf { parity ->
    val outer = orderedRadii.filterIndexed { index, _ -> index % 2 == parity }
    val inner = orderedRadii.filterIndexed { index, _ -> index % 2 != parity }
    (outer.minOrNull() ?: 0f) / max(1f, inner.maxOrNull() ?: 0f)
  }
  if (bestRatio < 1.22f || (orderedRadii.minOrNull() ?: 0f) < diagonal * 0.09f) return null
  val confidence = min(0.97f, 0.93f + min(0.04f, (bestRatio - 1.22f) * 0.1f))
  return regularStar(vertices, center, confidence)
}

private fun regularStar(
  vertices: List<SmartPoint>,
  center: SmartPoint,
  confidence: Float,
): NativePdfRecognizedShape {
  val count = vertices.size
  val radii = vertices.map { distance(it, center) }
  val angles = vertices.map { atan2(it.y - center.y, it.x - center.x) }
  val pentagram = count == 5
  val direction = if (wrapRadians(angles[1] - angles[0]) >= 0f) 1f else -1f
  val step = (if (pentagram) 4f * Math.PI.toFloat() / 5f else Math.PI.toFloat() / 5f) * direction
  var sine = 0f
  var cosine = 0f
  angles.forEachIndexed { index, angle ->
    sine += sin(angle - index * step)
    cosine += cos(angle - index * step)
  }
  val base = atan2(sine, cosine)
  val outerRadius: Float
  val innerRadius: Float
  if (pentagram) {
    outerRadius = radii.average().toFloat()
    innerRadius = outerRadius
  } else {
    val even = radii.filterIndexed { index, _ -> index % 2 == 0 }
    val odd = radii.filterIndexed { index, _ -> index % 2 == 1 }
    val meanEven = even.average().toFloat()
    val meanOdd = odd.average().toFloat()
    outerRadius = max(meanEven, meanOdd)
    innerRadius = min(0.6f * outerRadius, max(0.38f * outerRadius, min(meanEven, meanOdd)))
  }
  val evenIsOuter = pentagram ||
    radii.filterIndexed { index, _ -> index % 2 == 0 }.sum() >=
    radii.filterIndexed { index, _ -> index % 2 == 1 }.sum()
  val points = mutableListOf<Float>()
  for (index in 0 until count) {
    val angle = base + index * step
    val outer = pentagram || ((index % 2 == 0) == evenIsOuter)
    val radius = if (outer) outerRadius else innerRadius
    points.add(center.x + cos(angle) * radius)
    points.add(center.y + sin(angle) * radius)
  }
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = confidence,
    points = points,
    closed = true,
    straightSegments = true,
    shapeKind = "star",
  )
}

private fun heartCandidate(points: List<SmartPoint>, box: SmartBounds): NativePdfRecognizedShape? {
  val width = box.width
  val height = box.height
  val aspect = width / max(1f, height)
  if (aspect < 0.65f || aspect > 1.5f) return null
  val normalized = points.map { point ->
    SmartPoint(
      (point.x - box.minX) / max(1f, width),
      (point.y - box.minY) / max(1f, height),
    )
  }
  fun topAt(left: Float, right: Float): Float? = normalized
    .filter { it.x in left..right }
    .minOfOrNull { it.y }
  val centerTop = topAt(0.45f, 0.55f) ?: return null
  val leftTop = topAt(0.12f, 0.36f) ?: return null
  val rightTop = topAt(0.64f, 0.88f) ?: return null
  val dip = centerTop - min(leftTop, rightTop)
  if (dip < 0.07f || abs(leftTop - rightTop) > 0.16f || leftTop > 0.22f || rightTop > 0.22f) {
    return null
  }
  val bottom = normalized.filter { it.y > 0.9f }
  if (bottom.isEmpty()) return null
  val bottomWidth = (bottom.maxOf { it.x } - bottom.minOf { it.x })
  if (bottomWidth > 0.32f) return null
  val tip = normalized.maxByOrNull { it.y } ?: return null
  if (tip.x < 0.34f || tip.x > 0.66f) return null
  val middle = normalized.filter { it.y in 0.2f..0.5f }
  val widthAtMiddle = if (middle.isEmpty()) 0f else middle.maxOf { it.x } - middle.minOf { it.x }
  if (widthAtMiddle < 0.82f) return null
  val heartPoints = mutableListOf<Float>()
  for (index in 0 until HEART_SAMPLES) {
    val angle = Math.PI * 2.0 * index / HEART_SAMPLES
    val hx = 16.0 * sin(angle).let { it * it * it }
    val hy = 13.0 * cos(angle) - 5.0 * cos(2.0 * angle) -
      2.0 * cos(3.0 * angle) - cos(4.0 * angle)
    heartPoints.add(box.minX + (((hx + 16.0) / 32.0) * width).toFloat())
    heartPoints.add(box.minY + (((12.0 - hy) / 29.0) * height).toFloat())
  }
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = 0.96f,
    points = heartPoints,
    closed = true,
    shapeKind = "heart",
    smooth = true,
    cloud = true,
    heart = true,
  )
}

private fun cloudCandidate(
  points: List<SmartPoint>,
  box: SmartBounds,
  diagonal: Float,
): NativePdfRecognizedShape? {
  val aspect = box.width / max(1f, box.height)
  if (aspect < 0.22f || aspect > 4.6f) return null
  val centerX = (box.minX + box.maxX) / 2f
  val centerY = (box.minY + box.maxY) / 2f
  val radiusX = box.width / 2f
  val radiusY = box.height / 2f
  val radial = MutableList<Float?>(CLOUD_RADIAL_BINS) { null }
  for (point in points) {
    val normalizedX = (point.x - centerX) / max(1f, radiusX)
    val normalizedY = (point.y - centerY) / max(1f, radiusY)
    val angle = (atan2(normalizedY, normalizedX) + (Math.PI * 2).toFloat()) %
      (Math.PI * 2).toFloat()
    val bin = (angle / (Math.PI * 2).toFloat() * CLOUD_RADIAL_BINS)
      .toInt().coerceIn(0, CLOUD_RADIAL_BINS - 1)
    val radius = hypot(normalizedX, normalizedY)
    radial[bin] = max(radial[bin] ?: 0f, radius)
  }
  val occupied = radial.indices.filter { radial[it] != null }
  if (occupied.size < 44) return null
  for (index in radial.indices) {
    if (radial[index] != null) continue
    val nearest = occupied.minByOrNull { candidate ->
      min(
        (candidate - index + CLOUD_RADIAL_BINS) % CLOUD_RADIAL_BINS,
        (index - candidate + CLOUD_RADIAL_BINS) % CLOUD_RADIAL_BINS,
      )
    } ?: return null
    radial[index] = radial[nearest]
  }
  val weights = listOf(1f, 2f, 3f, 2f, 1f)
  val smoothed = radial.indices.map { index ->
    weights.indices.sumOf { offset ->
      val sample = radial[(index + offset - 2 + CLOUD_RADIAL_BINS) % CLOUD_RADIAL_BINS] ?: 0f
      (sample * weights[offset]).toDouble()
    }.toFloat() / 9f
  }
  val mean = smoothed.average().toFloat()
  val minimumRadius = smoothed.minOrNull() ?: return null
  val maximumRadius = smoothed.maxOrNull() ?: return null
  val ratio = maximumRadius / max(0.01f, minimumRadius)
  if (ratio < 1.09f || ratio > 2.6f) return null
  val peaks = mutableListOf<SmartPeak>()
  for (index in smoothed.indices) {
    val previous = smoothed[(index + CLOUD_RADIAL_BINS - 1) % CLOUD_RADIAL_BINS]
    val next = smoothed[(index + 1) % CLOUD_RADIAL_BINS]
    val value = smoothed[index]
    if (value <= previous || value < next) continue
    val nearbyMinimum = (-4..4).minOf { offset ->
      smoothed[(index + offset + CLOUD_RADIAL_BINS) % CLOUD_RADIAL_BINS]
    }
    if (value - nearbyMinimum < mean * 0.04f) continue
    val tooNear = peaks.any { peak ->
      min(
        (peak.index - index + CLOUD_RADIAL_BINS) % CLOUD_RADIAL_BINS,
        (index - peak.index + CLOUD_RADIAL_BINS) % CLOUD_RADIAL_BINS,
      ) < 5
    }
    if (!tooNear) peaks.add(SmartPeak(index))
  }
  if (peaks.size !in 4..14) return null
  val vertices = simplifyClosed(points, max(1.2f, diagonal * 0.009f))
  if (vertices.size !in 10..48) return null
  val bumps = peaks.size.coerceIn(5, 12)
  val phase = (peaks.first().index + 0.5f) / CLOUD_RADIAL_BINS * (Math.PI * 2).toFloat()
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = min(0.97f, 0.94f + min(0.03f, peaks.size * 0.002f)),
    points = scallopedCloudOutline(box, bumps, phase),
    closed = true,
    shapeKind = "cloud",
    smooth = true,
    cloud = true,
  )
}

private fun scallopedCloudOutline(box: SmartBounds, bumps: Int, phase: Float): List<Float> {
  val centerX = (box.minX + box.maxX) / 2f
  val centerY = (box.minY + box.maxY) / 2f
  val radiusX = box.width / 2f
  val radiusY = box.height / 2f
  val lift = 0.2f
  val baseX = radiusX / (1f + lift * 0.9f)
  val baseY = radiusY / (1f + lift * 0.9f)
  val points = mutableListOf<Float>()
  for (bump in 0 until bumps) {
    val angle0 = phase + (Math.PI * 2).toFloat() * bump / bumps
    val angle1 = phase + (Math.PI * 2).toFloat() * (bump + 1) / bumps
    val x0 = centerX + baseX * cos(angle0)
    val y0 = centerY + baseY * sin(angle0)
    val x1 = centerX + baseX * cos(angle1)
    val y1 = centerY + baseY * sin(angle1)
    val chord = hypot(x1 - x0, y1 - y0)
    var normalX = ((x0 + x1) / 2f - centerX) / max(1f, baseX)
    var normalY = ((y0 + y1) / 2f - centerY) / max(1f, baseY)
    val measuredNormal = hypot(normalX, normalY)
    val normalLength = if (measuredNormal > 0f) measuredNormal else 1f
    normalX /= normalLength
    normalY /= normalLength
    val height = chord * 0.34f
    for (sample in 0 until CLOUD_SAMPLES_PER_BUMP) {
      val t = sample / CLOUD_SAMPLES_PER_BUMP.toFloat()
      val bulge = height * sqrt(max(0f, 1f - (2f * t - 1f) * (2f * t - 1f)))
      points.add(x0 + (x1 - x0) * t + normalX * bulge)
      points.add(y0 + (y1 - y0) * t + normalY * bulge)
    }
  }
  return points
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

private fun axesCandidate(points: List<SmartPoint>, diagonal: Float): NativePdfRecognizedShape? {
  if (pathLength(points) / diagonal > 2.8f) return null
  val vertices = simplifyOpen(points, max(1.5f, diagonal * 0.1f))
  if (vertices.size !in 3..7) return null
  var best: NativePdfRecognizedShape? = null
  var bestScore = Float.POSITIVE_INFINITY
  for (cornerIndex in 1 until vertices.lastIndex) {
    val start = vertices.first()
    val corner = vertices[cornerIndex]
    val end = vertices.last()
    val residual = (points.sumOf { point ->
      min(
        pointSegmentDistance(point, start, corner),
        pointSegmentDistance(point, corner, end),
      ).toDouble()
    } / points.size / diagonal).toFloat()
    if (residual > 0.03f) continue
    val shape = exactRightAngleAxes(start, corner, end, residual, diagonal) ?: continue
    val firstX = start.x - corner.x
    val firstY = start.y - corner.y
    val secondX = end.x - corner.x
    val secondY = end.y - corner.y
    val firstLength = hypot(firstX, firstY)
    val secondLength = hypot(secondX, secondY)
    val perpendicularity = abs(firstX * secondX + firstY * secondY) /
      (firstLength * secondLength)
    val score = residual + perpendicularity * 0.04f
    if (score < bestScore) {
      best = shape
      bestScore = score
    }
  }
  return best
}

private fun exactRightAngleAxes(
  start: SmartPoint,
  corner: SmartPoint,
  end: SmartPoint,
  residual: Float,
  diagonal: Float,
): NativePdfRecognizedShape? {
  val firstX = start.x - corner.x
  val firstY = start.y - corner.y
  val secondX = end.x - corner.x
  val secondY = end.y - corner.y
  val firstLength = hypot(firstX, firstY)
  val secondLength = hypot(secondX, secondY)
  if (min(firstLength, secondLength) < max(16f, diagonal * 0.2f)) return null
  val perpendicularity = abs(firstX * secondX + firstY * secondY) /
    (firstLength * secondLength)
  if (perpendicularity > 0.2f) return null
  val sweep = atan2(firstX * secondY - firstY * secondX, firstX * secondX + firstY * secondY)
  val targetSweep = if (sweep >= 0f) (Math.PI / 2).toFloat() else (-Math.PI / 2).toFloat()
  val correction = (targetSweep - sweep) / 2f
  val correctedFirstX = firstX * cos(-correction) - firstY * sin(-correction)
  val correctedFirstY = firstX * sin(-correction) + firstY * cos(-correction)
  val correctedSecondX = secondX * cos(correction) - secondY * sin(correction)
  val correctedSecondY = secondX * sin(correction) + secondY * cos(correction)
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = min(0.99f, 0.98f - residual * 0.25f - perpendicularity * 0.02f),
    points = listOf(
      corner.x + correctedFirstX,
      corner.y + correctedFirstY,
      corner.x,
      corner.y,
      corner.x + correctedSecondX,
      corner.y + correctedSecondY,
    ),
    straightSegments = true,
    shapeKind = "axes",
  )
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
private const val MAX_ARROW_SAMPLES = 180
private const val MAX_ARROW_BRANCH_SAMPLES = 40
private const val MIN_ARROW_PATH_LENGTH = 38f
private const val HEART_SAMPLES = 64
private const val CLOUD_RADIAL_BINS = 72
private const val CLOUD_SAMPLES_PER_BUMP = 14
