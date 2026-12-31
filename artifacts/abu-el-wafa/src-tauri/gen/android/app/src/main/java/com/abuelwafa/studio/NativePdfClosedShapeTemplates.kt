package com.abuelwafa.studio

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

private data class NativeClosedTemplate(val kind: String, val points: List<SmartPoint>, val wide: Boolean = false)

internal fun matchNativePdfClosedTemplate(
  points: List<SmartPoint>,
  box: SmartBounds,
): NativePdfRecognizedShape? {
  val width = box.width
  val height = box.height
  val diagonal = hypot(width, height)
  if (width < 12f || height < 12f) return null
  val stroke = resample(
    points.map { SmartPoint(it.x - box.minX, it.y - box.minY) },
    72,
    closed = true,
  ) ?: return null
  var best: NativeClosedTemplate? = null
  var bestMean = Float.POSITIVE_INFINITY
  for (template in closedTemplates(width, height)) {
    if (template.wide && width < height * 1.4f) continue
    val dense = resample(template.points, 160, closed = true) ?: continue
    val forward = chamfer(stroke, dense)
    val backward = chamfer(dense, stroke)
    val mean = (forward.mean + backward.mean) / 2f / diagonal
    val worst = max(forward.worst, backward.worst) / diagonal
    if (mean > 0.028f || worst > 0.09f || mean >= bestMean) continue
    if (template.kind == "roundrect" && !hasRoundedCorners(stroke, width, height)) continue
    best = template
    bestMean = mean
  }
  val matched = best ?: return null
  return NativePdfRecognizedShape(
    type = "polyline",
    confidence = 0.97f,
    points = matched.points.flatMap {
      listOf(it.x + box.minX, it.y + box.minY)
    },
    closed = true,
    shapeKind = matched.kind,
    templateScore = bestMean,
  )
}

private fun hasRoundedCorners(stroke: List<SmartPoint>, width: Float, height: Float): Boolean {
  val corners = listOf(
    SmartPoint(0f, 0f),
    SmartPoint(width, 0f),
    SmartPoint(width, height),
    SmartPoint(0f, height),
  )
  val nearestCornerDistance = corners.minOf { corner ->
    stroke.minOf { point -> distance(point, corner) }
  }
  return nearestCornerDistance >= min(width, height) * 0.06f
}

private fun closedTemplates(width: Float, height: Float): List<NativeClosedTemplate> {
  val templates = mutableListOf<NativeClosedTemplate>()
  val minDimension = min(width, height)
  for (radiusFactor in listOf(0.13f, 0.2f, 0.28f, 0.36f)) {
    templates.add(
      NativeClosedTemplate(
        "roundrect",
        roundRect(width, height, minDimension * radiusFactor),
      ),
    )
  }

  val plusHalf = (1f - 0.34f) / 2f
  val plusHigh = (1f + 0.34f) / 2f
  val plus = listOf(
    SmartPoint(plusHalf, 0f), SmartPoint(plusHigh, 0f),
    SmartPoint(plusHigh, plusHalf), SmartPoint(1f, plusHalf),
    SmartPoint(1f, plusHigh), SmartPoint(plusHigh, plusHigh),
    SmartPoint(plusHigh, 1f), SmartPoint(plusHalf, 1f),
    SmartPoint(plusHalf, plusHigh), SmartPoint(0f, plusHigh),
    SmartPoint(0f, plusHalf), SmartPoint(plusHalf, plusHalf),
  )
  templates.add(NativeClosedTemplate("plus", scale(plus, width, height)))

  val semicircle = halfEllipse(width, height)
  templates.add(NativeClosedTemplate("semicircle", semicircle))
  templates.add(NativeClosedTemplate("semicircle", semicircle.map { SmartPoint(it.x, height - it.y) }))
  val rotatedSemicircle = halfEllipse(height, width).map { SmartPoint(it.y, it.x) }
  templates.add(NativeClosedTemplate("semicircle", rotatedSemicircle))
  templates.add(
    NativeClosedTemplate(
      "semicircle",
      rotatedSemicircle.map { SmartPoint(width - it.x, it.y) },
    ),
  )

  val crescent = crescent(width, height)
  templates.add(NativeClosedTemplate("crescent", crescent))
  templates.add(NativeClosedTemplate("crescent", crescent.map { SmartPoint(width - it.x, it.y) }))
  val rotatedCrescent = crescent(height, width).map { SmartPoint(it.y, it.x) }
  templates.add(NativeClosedTemplate("crescent", rotatedCrescent))
  templates.add(
    NativeClosedTemplate(
      "crescent",
      rotatedCrescent.map { SmartPoint(it.x, height - it.y) },
    ),
  )

  templates.add(NativeClosedTemplate("bubble", bubble(width, height, mirror = false)))
  templates.add(NativeClosedTemplate("bubble", bubble(width, height, mirror = true)))

  val blockArrow = listOf(
    SmartPoint(0.5f, 0f), SmartPoint(1f, 0.45f), SmartPoint(0.7f, 0.45f),
    SmartPoint(0.7f, 1f), SmartPoint(0.3f, 1f), SmartPoint(0.3f, 0.45f),
    SmartPoint(0f, 0.45f),
  )
  val baseArrow = scale(blockArrow, width, height)
  templates.add(NativeClosedTemplate("blockarrow", baseArrow))
  templates.add(NativeClosedTemplate("blockarrow", baseArrow.map { SmartPoint(it.x, height - it.y) }))
  val rotatedArrow = scale(blockArrow, height, width).map { SmartPoint(it.y, it.x) }
  templates.add(NativeClosedTemplate("blockarrow", rotatedArrow))
  templates.add(NativeClosedTemplate("blockarrow", rotatedArrow.map { SmartPoint(width - it.x, it.y) }))

  templates.add(NativeClosedTemplate("infinity", lemniscate(width, height), wide = true))

  val bolt = listOf(
    SmartPoint(0.6f, 0f), SmartPoint(0.2f, 0.55f), SmartPoint(0.47f, 0.55f),
    SmartPoint(0.35f, 1f), SmartPoint(0.85f, 0.4f), SmartPoint(0.58f, 0.4f),
    SmartPoint(0.78f, 0f),
  )
  val baseBolt = scale(bolt, width, height)
  templates.add(NativeClosedTemplate("bolt", baseBolt))
  templates.add(NativeClosedTemplate("bolt", baseBolt.map { SmartPoint(width - it.x, it.y) }))
  return templates
}

private fun scale(points: List<SmartPoint>, width: Float, height: Float): List<SmartPoint> =
  points.map { SmartPoint(it.x * width, it.y * height) }

private fun arc(
  centerX: Float,
  centerY: Float,
  radiusX: Float,
  radiusY: Float,
  start: Double,
  end: Double,
  steps: Int,
): List<SmartPoint> = (0..steps).map { index ->
  val angle = start + (end - start) * index / steps
  SmartPoint(
    centerX + radiusX * cos(angle).toFloat(),
    centerY + radiusY * sin(angle).toFloat(),
  )
}

private fun roundRect(width: Float, height: Float, radius: Float): List<SmartPoint> {
  val r = min(radius, min(width / 2f, height / 2f))
  return buildList {
    addAll(arc(width - r, r, r, r, -Math.PI / 2.0, 0.0, 10))
    addAll(arc(width - r, height - r, r, r, 0.0, Math.PI / 2.0, 10))
    addAll(arc(r, height - r, r, r, Math.PI / 2.0, Math.PI, 10))
    addAll(arc(r, r, r, r, Math.PI, Math.PI * 1.5, 10))
  }
}

private fun halfEllipse(width: Float, height: Float): List<SmartPoint> =
  arc(width / 2f, height, width / 2f, height, Math.PI, Math.PI * 2.0, 40)

private fun crescent(width: Float, height: Float): List<SmartPoint> {
  val outerRadius = 1.0
  val innerRadius = 0.82
  val offset = 0.45
  val intersectionX =
    (outerRadius * outerRadius - innerRadius * innerRadius + offset * offset) / (2.0 * offset)
  val intersectionY = kotlin.math.sqrt(outerRadius * outerRadius - intersectionX * intersectionX)
  val outerStart = kotlin.math.atan2(intersectionY, intersectionX)
  val outer = arc(
    0f,
    0f,
    1f,
    1f,
    outerStart,
    Math.PI * 2.0 - outerStart,
    48,
  )
  val innerStart = kotlin.math.atan2(-intersectionY, intersectionX - offset)
  val inner = arc(
    offset.toFloat(),
    0f,
    innerRadius.toFloat(),
    innerRadius.toFloat(),
    innerStart,
    innerStart - (Math.PI * 2.0 - 2.0 * abs(innerStart)),
    40,
  )
  return (outer + inner).map { point ->
    SmartPoint(
      ((point.x + 1f) / (intersectionX + 1.0) * width).toFloat(),
      ((point.y + 1f) / 2.0 * height).toFloat(),
    )
  }
}

private fun bubble(width: Float, height: Float, mirror: Boolean): List<SmartPoint> {
  val bodyHeight = height * 0.78f
  val body = roundRect(width, bodyHeight, min(width, bodyHeight) * 0.2f)
  val tailLeft = if (mirror) width * 0.62f else width * 0.16f
  val tailRight = if (mirror) width * 0.84f else width * 0.38f
  val tip = if (mirror) SmartPoint(width * 0.9f, height) else SmartPoint(width * 0.08f, height)
  val result = mutableListOf<SmartPoint>()
  var inserted = false
  for (index in body.indices) {
    val current = body[index]
    val next = body[(index + 1) % body.size]
    result.add(current)
    if (!inserted && abs(current.y - bodyHeight) < 1e-5f &&
      abs(next.y - bodyHeight) < 1e-5f && current.x > next.x
    ) {
      result.add(SmartPoint(tailRight, bodyHeight))
      result.add(tip)
      result.add(SmartPoint(tailLeft, bodyHeight))
      inserted = true
    }
  }
  return result
}

private fun lemniscate(width: Float, height: Float): List<SmartPoint> =
  (0 until 72).map { index ->
    val angle = Math.PI * 2.0 * index / 72.0
    SmartPoint(
      width * (1f + kotlin.math.cos(angle).toFloat()) / 2f,
      height * (1f + kotlin.math.sin(2.0 * angle).toFloat()) / 2f,
    )
  }
