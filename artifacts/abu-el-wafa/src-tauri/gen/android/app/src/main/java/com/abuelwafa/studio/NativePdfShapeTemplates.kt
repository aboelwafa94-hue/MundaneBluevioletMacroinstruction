package com.abuelwafa.studio

import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

private data class NativeOpenTemplate(
  val kind: String,
  val points: List<SmartPoint>,
  val tall: Boolean = false,
  val wide: Boolean = false,
  val straight: Boolean = false,
  val smooth: Boolean = false,
  val xmark: Boolean = false,
)

internal data class ChamferScore(val mean: Float, val worst: Float)

internal fun matchNativePdfOpenTemplate(
  points: List<SmartPoint>,
  box: SmartBounds,
): NativePdfRecognizedShape? {
  val width = box.width
  val height = box.height
  val diagonal = hypot(width, height)
  if (diagonal < 30f) return null
  val localPoints = points.map { SmartPoint(it.x - box.minX, it.y - box.minY) }
  val stroke = resample(localPoints, 64, closed = false) ?: return null
  var bestTemplate: NativeOpenTemplate? = null
  var bestOutline: List<SmartPoint>? = null
  var bestMean = Float.POSITIVE_INFINITY

  for (template in openTemplates(width, height)) {
    if (template.tall && height < width * 1.5f) continue
    if (template.wide && width < height * 1.4f) continue
    val dense = resample(template.points, 200, closed = false) ?: continue
    val forward = chamfer(stroke, dense)
    val backward = chamfer(dense, stroke)
    val mean = (forward.mean + backward.mean) / 2f / diagonal
    val worst = max(forward.worst, backward.worst) / diagonal
    if (worst > 0.085f || mean > 0.03f || mean >= bestMean) continue
    bestTemplate = template
    bestOutline = template.points
    bestMean = mean
  }

  val template = bestTemplate ?: return null
  val outline = bestOutline ?: return null
  val resultPoints = if (template.xmark) {
    listOf(
      SmartPoint(box.minX, box.minY),
      SmartPoint(box.maxX, box.maxY),
      SmartPoint(box.maxX, box.minY),
      SmartPoint(box.minX, box.maxY),
    )
  } else {
    outline.map { SmartPoint(it.x + box.minX, it.y + box.minY) }
  }
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = 0.97f,
    points = resultPoints.flatMap { listOf(it.x, it.y) },
    straightSegments = template.straight,
    shapeKind = template.kind,
    smooth = template.smooth,
    breaks = if (template.xmark) listOf(2) else emptyList(),
  )
}

private fun openTemplates(width: Float, height: Float): List<NativeOpenTemplate> {
  val templates = mutableListOf<NativeOpenTemplate>()
  for (apex in listOf(0.22f, 0.32f, 0.42f)) {
    for (startY in listOf(0.42f, 0.56f)) {
      templates.add(
        NativeOpenTemplate(
          kind = "check",
          points = scale(
            listOf(SmartPoint(0f, startY), SmartPoint(apex, 1f), SmartPoint(1f, 0f)),
            width,
            height,
          ),
          straight = true,
        ),
      )
    }
  }

  val corners = listOf(
    SmartPoint(0f, 0f),
    SmartPoint(1f, 0f),
    SmartPoint(0f, 1f),
    SmartPoint(1f, 1f),
  )
  for (start in corners) {
    val end = SmartPoint(1f - start.x, 1f - start.y)
    for (connectorAtEnd in listOf(false, true)) {
      val connector = if (connectorAtEnd) SmartPoint(end.x, start.y) else SmartPoint(start.x, end.y)
      val other = SmartPoint(1f - connector.x, 1f - connector.y)
      templates.add(
        NativeOpenTemplate(
          kind = "xmark",
          points = scale(listOf(start, end, connector, other), width, height),
          xmark = true,
        ),
      )
    }
  }

  val square = listOf(
    SmartPoint(1f, 0f),
    SmartPoint(0f, 0f),
    SmartPoint(0f, 1f),
    SmartPoint(1f, 1f),
  )
  templates.add(NativeOpenTemplate("bracket-square", scale(square, width, height), tall = true, straight = true))
  templates.add(
    NativeOpenTemplate(
      "bracket-square",
      scale(square.map { SmartPoint(1f - it.x, it.y) }, width, height),
      tall = true,
      straight = true,
    ),
  )

  val parenthesis = (0..24).map { index ->
    val y = index / 24f
    SmartPoint(1f - 4f * y * (1f - y), y)
  }
  templates.add(
    NativeOpenTemplate(
      "paren",
      catmull(scale(parenthesis, width, height)),
      tall = true,
      smooth = true,
    ),
  )
  templates.add(
    NativeOpenTemplate(
      "paren",
      catmull(scale(parenthesis.map { SmartPoint(1f - it.x, it.y) }, width, height)),
      tall = true,
      smooth = true,
    ),
  )

  val curly = listOf(
    SmartPoint(1f, 0f), SmartPoint(0.74f, 0.02f), SmartPoint(0.55f, 0.1f),
    SmartPoint(0.5f, 0.22f), SmartPoint(0.5f, 0.38f), SmartPoint(0.38f, 0.46f),
    SmartPoint(0.16f, 0.49f), SmartPoint(0f, 0.5f), SmartPoint(0.16f, 0.51f),
    SmartPoint(0.38f, 0.54f), SmartPoint(0.5f, 0.62f), SmartPoint(0.5f, 0.78f),
    SmartPoint(0.55f, 0.9f), SmartPoint(0.74f, 0.98f), SmartPoint(1f, 1f),
  )
  templates.add(
    NativeOpenTemplate(
      "bracket-curly",
      catmull(scale(curly, width, height)),
      tall = true,
      smooth = true,
    ),
  )
  templates.add(
    NativeOpenTemplate(
      "bracket-curly",
      catmull(scale(curly.map { SmartPoint(1f - it.x, it.y) }, width, height)),
      tall = true,
      smooth = true,
    ),
  )

  templates.add(
    NativeOpenTemplate(
      "infinity",
      lemniscate(width, height),
      wide = true,
    ),
  )
  val angle = listOf(SmartPoint(1f, 0f), SmartPoint(0f, 0.5f), SmartPoint(1f, 1f))
  templates.add(
    NativeOpenTemplate(
      "bracket-angle",
      scale(angle, width, height),
      straight = true,
    ),
  )
  templates.add(
    NativeOpenTemplate(
      "bracket-angle",
      scale(angle.map { SmartPoint(1f - it.x, it.y) }, width, height),
      straight = true,
    ),
  )
  return templates
}

private fun scale(points: List<SmartPoint>, width: Float, height: Float): List<SmartPoint> =
  points.map { SmartPoint(it.x * width, it.y * height) }

private fun lemniscate(width: Float, height: Float): List<SmartPoint> =
  (0 until 72).map { index ->
    val angle = (Math.PI * 2.0 * index / 72.0)
    SmartPoint(
      width * (1f + kotlin.math.cos(angle).toFloat()) / 2f,
      height * (1f + kotlin.math.sin(2.0 * angle).toFloat()) / 2f,
    )
  }

private fun catmull(points: List<SmartPoint>, perSegment: Int = 8): List<SmartPoint> {
  if (points.size < 2) return points
  val result = mutableListOf<SmartPoint>()
  for (index in 0 until points.lastIndex) {
    val p0 = points[max(0, index - 1)]
    val p1 = points[index]
    val p2 = points[index + 1]
    val p3 = points[min(points.lastIndex, index + 2)]
    for (sample in 0 until perSegment) {
      val t = sample / perSegment.toFloat()
      val t2 = t * t
      val t3 = t2 * t
      fun interpolate(a: Float, b: Float, c: Float, d: Float): Float =
        0.5f * (2f * b + (-a + c) * t + (2f * a - 5f * b + 4f * c - d) * t2 +
          (-a + 3f * b - 3f * c + d) * t3)
      result.add(
        SmartPoint(
          interpolate(p0.x, p1.x, p2.x, p3.x),
          interpolate(p0.y, p1.y, p2.y, p3.y),
        ),
      )
    }
  }
  result.add(points.last())
  return result
}

internal fun resample(points: List<SmartPoint>, count: Int, closed: Boolean): List<SmartPoint>? {
  if (points.size < 2 || count < 2) return null
  val source = if (closed) points + points.first() else points
  val cumulative = FloatArray(source.size)
  for (index in 1 until source.size) {
    cumulative[index] = cumulative[index - 1] + distance(source[index - 1], source[index])
  }
  val total = cumulative.last()
  if (!total.isFinite() || total <= 0f) return null
  val result = ArrayList<SmartPoint>(count)
  var segment = 1
  val denominator = if (closed) count else count - 1
  for (index in 0 until count) {
    val target = total * index / denominator
    while (segment < cumulative.lastIndex && cumulative[segment] < target) segment++
    val span = cumulative[segment] - cumulative[segment - 1]
    val t = if (span > 0f) ((target - cumulative[segment - 1]) / span).coerceIn(0f, 1f) else 0f
    val start = source[segment - 1]
    val end = source[segment]
    result.add(SmartPoint(start.x + (end.x - start.x) * t, start.y + (end.y - start.y) * t))
  }
  return result
}

internal fun chamfer(from: List<SmartPoint>, to: List<SmartPoint>): ChamferScore {
  var sum = 0f
  var worst = 0f
  for (point in from) {
    var nearest = Float.POSITIVE_INFINITY
    for (candidate in to) nearest = min(nearest, distance(point, candidate))
    sum += nearest
    worst = max(worst, nearest)
  }
  return ChamferScore(sum / from.size, worst)
}

internal fun distance(first: SmartPoint, second: SmartPoint): Float =
  hypot(first.x - second.x, first.y - second.y)
