package com.abuelwafa.studio

import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

internal data class NativeEraserSample(val x: Float, val y: Float, val radius: Float)
internal data class NativeLineSegment(val x1: Double, val y1: Double, val x2: Double, val y2: Double)
internal data class NativeArrowSegment(
  val line: NativeLineSegment,
  val hasArrowHead: Boolean,
  val reversedForStartHead: Boolean,
)

internal object NativePdfEraser {
  private data class Point(val x: Double, val y: Double)
  private data class Cubic(val start: Point, val control1: Point, val control2: Point, val end: Point)

  fun sweep(previous: NativeEraserSample?, next: NativeEraserSample, sensitivity: Int = 100): List<NativeEraserSample> {
    if (previous == null) return listOf(next)
    val dx = next.x - previous.x
    val dy = next.y - previous.y
    val distance = sqrt(dx * dx + dy * dy)
    val radius = max(0.5f, min(previous.radius, next.radius))
    val normalizedSensitivity = sensitivity.coerceIn(50, 200)
    val spacing = max(0.5f, radius * (1.5f - normalizedSensitivity / 200f))
    val steps = max(1, min(4096, kotlin.math.ceil(distance / spacing).toInt()))
    return (0 until steps).map { index ->
      val ratio = (index + 1f) / steps
      NativeEraserSample(
        previous.x + dx * ratio,
        previous.y + dy * ratio,
        previous.radius + (next.radius - previous.radius) * ratio,
      )
    }
  }

  fun hitsStroke(stroke: JSONObject, samples: List<NativeEraserSample>): Boolean {
    if (samples.isEmpty()) return false
    val points = stroke.optJSONArray("points") ?: return false
    val count = points.length() / 2
    if (count == 0) return false
    val width = stroke.optDouble("width", 1.5).toFloat().coerceAtLeast(0.1f)
    val breaks = breakIndices(stroke.optJSONArray("breaks"), count)
    if (count == 1) {
      val x = points.optDouble(0, Double.NaN).toFloat()
      val y = points.optDouble(1, Double.NaN).toFloat()
      return samples.any { distanceSquared(x, y, it.x, it.y) <= square(it.radius + width / 2f) }
    }
    for (index in 1 until count) {
      if (index in breaks) continue
      val ax = points.optDouble((index - 1) * 2, Double.NaN).toFloat()
      val ay = points.optDouble((index - 1) * 2 + 1, Double.NaN).toFloat()
      val bx = points.optDouble(index * 2, Double.NaN).toFloat()
      val by = points.optDouble(index * 2 + 1, Double.NaN).toFloat()
      if (!ax.isFinite() || !ay.isFinite() || !bx.isFinite() || !by.isFinite()) continue
      val pressureWidths = stroke.optJSONArray("widths")
      val pressureA = pressureWidths?.optDouble(index - 1, 1.0)?.toFloat()?.takeIf(Float::isFinite) ?: 1f
      val pressureB = pressureWidths?.optDouble(index, pressureA.toDouble())?.toFloat()?.takeIf(Float::isFinite) ?: pressureA
      val strokeRadius = width * max(pressureA, pressureB) / 2f
      if (samples.any { sample ->
          distanceToSegmentSquared(sample.x, sample.y, ax, ay, bx, by) <= square(sample.radius + strokeRadius)
        }
      ) return true
    }
    return false
  }

  fun eraseStrokePartially(
    stroke: JSONObject,
    samples: List<NativeEraserSample>,
    createId: () -> String = { UUID.randomUUID().toString() },
  ): List<JSONObject> {
    val sourcePoints = stroke.optJSONArray("points") ?: return listOf(stroke)
    val count = sourcePoints.length() / 2
    if (samples.isEmpty() || count == 0) return listOf(stroke)
    val sourceWidths = stroke.optJSONArray("widths")
    val sourceRotations = stroke.optJSONArray("nibRotations")
    val sourceTilts = stroke.optJSONArray("tilts")
    val strokeWidth = stroke.optDouble("width", 1.5).toFloat().coerceAtLeast(0.1f)
    if (count == 1) {
      val x = sourcePoints.optDouble(0, Double.NaN).toFloat()
      val y = sourcePoints.optDouble(1, Double.NaN).toFloat()
      return if (samples.any { distanceSquared(x, y, it.x, it.y) <= square(it.radius + strokeWidth / 2f) }) {
        emptyList()
      } else listOf(stroke)
    }

    val breaks = breakIndices(stroke.optJSONArray("breaks"), count)
    val output = mutableListOf<JSONObject>()
    var points = mutableListOf<Double>()
    var widths = if (sourceWidths != null) mutableListOf<Double>() else null
    var rotations = if (sourceRotations != null) mutableListOf<Double>() else null
    var tilts = if (sourceTilts != null) mutableListOf<Double>() else null
    var changed = false
    var nextRunId = stroke.optString("id")

    fun flush() {
      if (points.size >= 4) {
        val run = JSONObject(stroke.toString())
          .put("id", nextRunId)
          .put("points", jsonArray(points))
        widths?.let { run.put("widths", jsonArray(it)) }
        rotations?.let { run.put("nibRotations", jsonArray(it)) }
        tilts?.let { run.put("tilts", jsonArray(it)) }
        run.remove("breaks")
        output.add(run)
        nextRunId = createId()
      }
      points = mutableListOf()
      widths = if (sourceWidths != null) mutableListOf() else null
      rotations = if (sourceRotations != null) mutableListOf() else null
      tilts = if (sourceTilts != null) mutableListOf() else null
    }

    fun append(point: Point, width: Double?, rotation: Double?, tilt: Double?) {
      val last = points.size / 2 - 1
      if (last < 0 || distanceSquared(points[last * 2].toFloat(), points[last * 2 + 1].toFloat(), point.x.toFloat(), point.y.toFloat()) > 1e-16) {
        points.add(point.x)
        points.add(point.y)
        widths?.add(width ?: 1.0)
        rotations?.add(rotation ?: 0.0)
        tilts?.add(tilt ?: 0.0)
      }
    }

    for (index in 1 until count) {
      if (index in breaks) {
        flush()
        continue
      }
      val a = Point(
        sourcePoints.optDouble((index - 1) * 2, Double.NaN),
        sourcePoints.optDouble((index - 1) * 2 + 1, Double.NaN),
      )
      val b = Point(
        sourcePoints.optDouble(index * 2, Double.NaN),
        sourcePoints.optDouble(index * 2 + 1, Double.NaN),
      )
      if (!a.x.isFinite() || !a.y.isFinite() || !b.x.isFinite() || !b.y.isFinite()) {
        flush()
        changed = true
        continue
      }
      val pressureA = sourceWidths?.optDouble(index - 1, 1.0)?.takeIf(Double::isFinite) ?: 1.0
      val pressureB = sourceWidths?.optDouble(index, pressureA)?.takeIf(Double::isFinite) ?: pressureA
      val strokeRadius = max(0.25, strokeWidth * (pressureA + pressureB) / 4.0)
      val visible = visibleIntervals(a, b, samples, strokeRadius)
      if (visible.size != 1 || visible[0].first > EPSILON || visible[0].second < 1.0 - EPSILON) changed = true
      if (visible.isEmpty()) {
        flush()
        changed = true
        continue
      }
      visible.forEach { (start, end) ->
        val from = interpolate(a, b, start)
        val to = interpolate(a, b, end)
        if (start > EPSILON && points.isNotEmpty()) flush()
        append(
          from,
          interpolateValue(sourceWidths, index - 1, index, start),
          interpolateRotation(sourceRotations, index - 1, index, start),
          interpolateValue(sourceTilts, index - 1, index, start),
        )
        append(
          to,
          interpolateValue(sourceWidths, index - 1, index, end),
          interpolateRotation(sourceRotations, index - 1, index, end),
          interpolateValue(sourceTilts, index - 1, index, end),
        )
        if (end < 1.0 - EPSILON) flush()
      }
    }
    flush()
    return if (changed) output else listOf(stroke)
  }

  fun eraseLinePartially(
    line: JSONObject,
    samples: List<NativeEraserSample>,
    createId: () -> String = { UUID.randomUUID().toString() },
  ): List<JSONObject> {
    if (line.optString("type") != "line" || samples.isEmpty()) return listOf(line)
    val original = NativeLineSegment(
      line.optDouble("x1"), line.optDouble("y1"), line.optDouble("x2"), line.optDouble("y2"),
    )
    val visibleRuns = eraseLineSegments(original, line.optDouble("width", 1.5), samples)
    if (visibleRuns.size == 1 && visibleRuns.first() == original) return listOf(line)
    return visibleRuns.mapIndexed { index, run ->
      val segment = JSONObject(line.toString())
        .put("id", if (index == 0) line.optString("id") else createId())
        .put("x1", run.x1)
        .put("y1", run.y1)
        .put("x2", run.x2)
        .put("y2", run.y2)
      segment.remove("points")
      segment.remove("breaks")
      segment
    }
  }

  fun eraseArrowPartially(
    arrow: JSONObject,
    samples: List<NativeEraserSample>,
    createId: () -> String = { UUID.randomUUID().toString() },
  ): List<JSONObject> {
    if (arrow.optString("type") != "arrow" || samples.isEmpty()) return listOf(arrow)
    val original = NativeLineSegment(
      arrow.optDouble("x1"), arrow.optDouble("y1"), arrow.optDouble("x2"), arrow.optDouble("y2"),
    )
    val visibleRuns = eraseLineSegments(original, arrow.optDouble("width", 1.5), samples)
    if (visibleRuns.size == 1 && visibleRuns.first() == original) return listOf(arrow)
    val doubleHead = arrow.optBoolean("doubleHead", false) && arrow.optBoolean("chevronHead", false)
    val arrowRuns = eraseArrowSegments(original, arrow.optDouble("width", 1.5), samples, doubleHead)
    val endHeadRun = arrowRuns.indexOfLast { it.hasArrowHead && !it.reversedForStartHead }
    val startHeadRun = arrowRuns.indexOfFirst { it.reversedForStartHead }
    val stableIdRun = endHeadRun.takeIf { it >= 0 } ?: 0
    return arrowRuns.mapIndexed { index, arrowRun ->
      val run = arrowRun.line
      val hasEndHead = index == endHeadRun
      val hasStartHead = index == startHeadRun
      val keepsArrow = arrowRun.hasArrowHead
      val reversedStartHead = arrowRun.reversedForStartHead
      val segment = JSONObject(arrow.toString())
        .put("id", if (index == stableIdRun) arrow.optString("id") else createId())
        .put("type", if (keepsArrow) "arrow" else "line")
      if (reversedStartHead) {
        segment.put("x1", run.x2).put("y1", run.y2).put("x2", run.x1).put("y2", run.y1)
          .put("doubleHead", false)
      } else {
        segment.put("x1", run.x1).put("y1", run.y1).put("x2", run.x2).put("y2", run.y2)
      }
      if (!keepsArrow) {
        segment.remove("chevronHead")
        segment.remove("doubleHead")
      }
      segment.remove("arrowHead")
      segment
    }
  }

  fun erasePolylinePartially(
    polyline: JSONObject,
    samples: List<NativeEraserSample>,
    createId: () -> String = { UUID.randomUUID().toString() },
  ): List<JSONObject> {
    if (polyline.optString("type") != "polyline" ||
      polyline.optBoolean("closed", false) ||
      polyline.optBoolean("arrowHead", false) ||
      polyline.optBoolean("chevronHead", false) ||
      polyline.optString("fillColor").isNotBlank() && polyline.optString("fillColor") != "null" ||
      samples.isEmpty()
    ) return listOf(polyline)
    val source = polyline.optJSONArray("points") ?: return listOf(polyline)
    val count = source.length() / 2
    if (count < 2) return listOf(polyline)
    val sourcePoints = (0 until source.length()).map { source.optDouble(it, Double.NaN) }
    val visibleRuns = erasePolylinePoints(
      sourcePoints,
      polyline.optDouble("width", 1.5),
      samples,
      breakIndices(polyline.optJSONArray("breaks"), count),
    ) ?: return listOf(polyline)
    val originalId = polyline.optString("id")
    return visibleRuns.mapIndexed { index, run ->
      JSONObject(polyline.toString())
        .put("id", if (index == 0) originalId else createId())
        .put("points", jsonArray(run))
        .put("closed", false)
        .also { it.remove("breaks") }
    }
  }

  /**
   * Removes only the portions of a Bezier curve touched by an area-eraser sweep.
   *
   * Surviving fragments remain ordinary canonical `curve` annotations, so the
   * existing Android, Web, and Windows readers can render and edit them without
   * a native-only mask or screen-coordinate data.
   */
  fun eraseCurvePartially(
    curve: JSONObject,
    samples: List<NativeEraserSample>,
    createId: () -> String = { UUID.randomUUID().toString() },
  ): List<JSONObject>? {
    if (curve.optString("type") != "curve" || samples.isEmpty()) return null
    val anchors = curve.optJSONArray("anchors") ?: return null
    if (anchors.length() < 2) return null
    val strokeRadius = max(0.25, curve.optDouble("width", 1.5).coerceAtLeast(0.1) / 2.0)
    val fragments = mutableListOf<Cubic>()
    var changed = false

    for (index in 1 until anchors.length()) {
      val first = anchors.optJSONObject(index - 1) ?: return null
      val second = anchors.optJSONObject(index) ?: return null
      fun point(value: JSONObject?): Point? {
        value ?: return null
        val x = value.optDouble("x", Double.NaN)
        val y = value.optDouble("y", Double.NaN)
        return if (x.isFinite() && y.isFinite()) Point(x, y) else null
      }
      val start = point(first) ?: return null
      val end = point(second) ?: return null
      val original = Cubic(
        start = start,
        control1 = point(first.optJSONObject("handleOut")) ?: start,
        control2 = point(second.optJSONObject("handleIn")) ?: end,
        end = end,
      )
      val controlLength = distance(original.start, original.control1) +
        distance(original.control1, original.control2) +
        distance(original.control2, original.end)
      val steps = kotlin.math.ceil(controlLength / 3.0).toInt().coerceIn(32, 512)
      val visible = mutableListOf<Pair<Double, Double>>()
      for (step in 0 until steps) {
        val t0 = step.toDouble() / steps
        val t1 = (step + 1.0) / steps
        val a = cubicPoint(original, t0)
        val b = cubicPoint(original, t1)
        visibleIntervals(a, b, samples, strokeRadius).forEach { (from, to) ->
          val interval = (t0 + (t1 - t0) * from) to (t0 + (t1 - t0) * to)
          val previous = visible.lastOrNull()
          if (previous != null && interval.first <= previous.second + EPSILON) {
            visible[visible.lastIndex] = previous.first to max(previous.second, interval.second)
          } else {
            visible.add(interval)
          }
        }
      }
      val segmentChanged = visible.size != 1 ||
        visible.firstOrNull()?.let { it.first > EPSILON || it.second < 1.0 - EPSILON } != false
      changed = changed || segmentChanged
      visible.forEach { (from, to) ->
        if (to - from > EPSILON) fragments.add(cubicSubcurve(original, from, to))
      }
    }

    if (!changed) return null
    return fragments.mapIndexed { index, fragment ->
      fun jsonPoint(point: Point) = JSONObject().put("x", point.x).put("y", point.y)
      val firstAnchor = JSONObject()
        .put("x", fragment.start.x)
        .put("y", fragment.start.y)
        .put("handleIn", jsonPoint(fragment.start))
        .put("handleOut", jsonPoint(fragment.control1))
      val secondAnchor = JSONObject()
        .put("x", fragment.end.x)
        .put("y", fragment.end.y)
        .put("handleIn", jsonPoint(fragment.control2))
        .put("handleOut", jsonPoint(fragment.end))
      JSONObject(curve.toString())
        .put("id", if (index == 0) curve.optString("id") else createId())
        .put("anchors", JSONArray().put(firstAnchor).put(secondAnchor))
    }
  }

  fun canPartiallyEraseClosedOutline(annotation: JSONObject): Boolean {
    if (annotation.optString("type") !in setOf("rect", "ellipse", "triangle", "polyline")) return false
    val fillColor = annotation.optString("fillColor")
    val hasVisibleFill = !fillColor.isBlank() && fillColor != "null" &&
      annotation.optDouble("fillOpacity", 1.0) > 0.0
    if (hasVisibleFill || annotation.optBoolean("solutionCover", false) ||
      annotation.optString("diagramLayer") == "locked"
    ) return false
    return when (annotation.optString("type")) {
      "rect", "ellipse", "triangle" -> true
      "polyline" -> annotation.optBoolean("closed", false) &&
        !annotation.optBoolean("arrowHead", false) &&
        !annotation.optBoolean("chevronHead", false) &&
        !annotation.optBoolean("cloud", false) &&
        !annotation.optBoolean("heart", false) &&
        annotation.optJSONObject("crystal") == null &&
        (annotation.optJSONArray("breaks")?.length() ?: 0) == 0
      else -> false
    }
  }

  /**
   * Turns an outline-only closed shape into its surviving canonical open-path
   * fragments after area erasure. Filled shapes are intentionally excluded:
   * the shared annotation schema has no cross-reader vector-mask format.
   */
  fun eraseClosedOutlinePartially(
    annotation: JSONObject,
    samples: List<NativeEraserSample>,
    createId: () -> String = { UUID.randomUUID().toString() },
  ): List<JSONObject>? {
    if (!canPartiallyEraseClosedOutline(annotation) || samples.isEmpty()) return null
    val points = closedOutlinePoints(annotation) ?: return null
    val erased = erasePolylinePoints(
      points,
      annotation.optDouble("width", 1.5),
      samples,
    ) ?: return null
    return erased.mapIndexed { index, run ->
      val result = JSONObject(annotation.toString())
        .put("id", if (index == 0) annotation.optString("id") else createId())
        .put("type", "polyline")
        .put("points", JSONArray().apply { run.forEach(::put) })
        .put("closed", false)
      listOf("fillColor", "rotation", "shapeKind", "crystal", "breaks").forEach(result::remove)
      result
    }
  }

  private fun closedOutlinePoints(annotation: JSONObject): List<Double>? {
    val type = annotation.optString("type")
    val points = when (type) {
      "rect" -> {
        val x1 = annotation.optDouble("x1", Double.NaN)
        val y1 = annotation.optDouble("y1", Double.NaN)
        val x2 = annotation.optDouble("x2", Double.NaN)
        val y2 = annotation.optDouble("y2", Double.NaN)
        if (!x1.isFinite() || !y1.isFinite() || !x2.isFinite() || !y2.isFinite()) return null
        listOf(
          min(x1, x2) to min(y1, y2),
          max(x1, x2) to min(y1, y2),
          max(x1, x2) to max(y1, y2),
          min(x1, x2) to max(y1, y2),
        ).map { it.first to it.second }
      }
      "ellipse" -> {
        val x1 = annotation.optDouble("x1", Double.NaN)
        val y1 = annotation.optDouble("y1", Double.NaN)
        val x2 = annotation.optDouble("x2", Double.NaN)
        val y2 = annotation.optDouble("y2", Double.NaN)
        if (!x1.isFinite() || !y1.isFinite() || !x2.isFinite() || !y2.isFinite()) return null
        val centerX = (x1 + x2) / 2.0
        val centerY = (y1 + y2) / 2.0
        val radiusX = kotlin.math.abs(x2 - x1) / 2.0
        val radiusY = kotlin.math.abs(y2 - y1) / 2.0
        val rotation = Math.toRadians(annotation.optDouble("rotation", 0.0))
        val cosine = kotlin.math.cos(rotation)
        val sine = kotlin.math.sin(rotation)
        (0..128).map { step ->
          val angle = 2.0 * Math.PI * step / 128.0
          val localX = radiusX * kotlin.math.cos(angle)
          val localY = radiusY * kotlin.math.sin(angle)
          (centerX + localX * cosine - localY * sine) to
            (centerY + localX * sine + localY * cosine)
        }
      }
      "triangle", "polyline" -> {
        val source = annotation.optJSONArray("points") ?: return null
        if (source.length() < 6 || source.length() % 2 != 0) return null
        (0 until source.length() / 2).map { index ->
          val x = source.optDouble(index * 2, Double.NaN)
          val y = source.optDouble(index * 2 + 1, Double.NaN)
          if (!x.isFinite() || !y.isFinite()) return null
          x to y
        }
      }
      else -> return null
    }
    val flattened = points.flatMap { listOf(it.first, it.second) }.toMutableList()
    if (points.firstOrNull() != points.lastOrNull()) {
      flattened.add(points.first().first)
      flattened.add(points.first().second)
    }
    return flattened
  }

  internal fun erasePolylinePoints(
    sourcePoints: List<Double>,
    width: Double,
    samples: List<NativeEraserSample>,
    breaks: Set<Int> = emptySet(),
  ): List<List<Double>>? {
    val count = sourcePoints.size / 2
    if (count < 2 || samples.isEmpty()) return null
    val strokeRadius = max(0.25, width.coerceAtLeast(0.1) / 2.0)
    val output = mutableListOf<List<Double>>()
    var points = mutableListOf<Double>()
    var changed = false

    fun append(point: Point) {
      val last = points.size / 2 - 1
      if (last < 0 || sqrt(
          (points[last * 2] - point.x) * (points[last * 2] - point.x) +
            (points[last * 2 + 1] - point.y) * (points[last * 2 + 1] - point.y),
        ) > 1e-8
      ) {
        points.add(point.x)
        points.add(point.y)
      }
    }

    fun flush() {
      if (points.size >= 4) output.add(points.toList())
      points = mutableListOf()
    }

    for (index in 1 until count) {
      if (index in breaks) flush()
      val start = Point(sourcePoints[(index - 1) * 2], sourcePoints[(index - 1) * 2 + 1])
      val end = Point(sourcePoints[index * 2], sourcePoints[index * 2 + 1])
      if (!start.x.isFinite() || !start.y.isFinite() || !end.x.isFinite() || !end.y.isFinite()) {
        flush()
        changed = true
        continue
      }
      val visible = visibleIntervals(start, end, samples, strokeRadius)
      if (visible.size != 1 || visible.firstOrNull()?.let {
          it.first > EPSILON || it.second < 1.0 - EPSILON
        } != false
      ) changed = true
      if (visible.isEmpty()) {
        flush()
        continue
      }
      visible.forEach { (from, to) ->
        if (from > EPSILON) flush()
        append(interpolate(start, end, from))
        append(interpolate(start, end, to))
        if (to < 1.0 - EPSILON) flush()
      }
    }
    flush()
    return if (changed) output else null
  }

  fun eraseLineSegments(
    line: NativeLineSegment,
    width: Double,
    samples: List<NativeEraserSample>,
  ): List<NativeLineSegment> {
    if (samples.isEmpty()) return listOf(line)
    val a = Point(line.x1, line.y1)
    val b = Point(line.x2, line.y2)
    val radius = max(0.25, width.coerceAtLeast(0.1) / 2.0)
    return visibleIntervals(a, b, samples, radius).map { (start, end) ->
      val from = interpolate(a, b, start)
      val to = interpolate(a, b, end)
      NativeLineSegment(from.x, from.y, to.x, to.y)
    }
  }

  fun eraseArrowSegments(
    arrow: NativeLineSegment,
    width: Double,
    samples: List<NativeEraserSample>,
    doubleHead: Boolean,
  ): List<NativeArrowSegment> {
    val visibleRuns = eraseLineSegments(arrow, width, samples)
    val endHeadRun = visibleRuns.indexOfLast { nearPoint(it.x2, it.y2, arrow.x2, arrow.y2) }
    val startHeadRun = if (doubleHead) {
      visibleRuns.indexOfFirst { nearPoint(it.x1, it.y1, arrow.x1, arrow.y1) }
    } else -1
    return visibleRuns.mapIndexed { index, run ->
      val endHead = index == endHeadRun
      val startHead = index == startHeadRun
      NativeArrowSegment(run, endHead || startHead, startHead && !endHead)
    }
  }

  private fun nearPoint(x1: Double, y1: Double, x2: Double, y2: Double): Boolean =
    sqrt((x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2)) <= 0.01

  private fun visibleIntervals(
    a: Point,
    b: Point,
    samples: List<NativeEraserSample>,
    strokeRadius: Double,
  ): List<Pair<Double, Double>> {
    val erased = samples.mapNotNull { sample ->
      erasedInterval(a, b, Point(sample.x.toDouble(), sample.y.toDouble()), max(0.0, sample.radius.toDouble()) + strokeRadius)
    }.sortedBy { it.first }
    if (erased.isEmpty()) return listOf(0.0 to 1.0)
    val merged = mutableListOf<Pair<Double, Double>>()
    erased.forEach { interval ->
      val last = merged.lastOrNull()
      if (last != null && interval.first <= last.second + EPSILON) {
        merged[merged.lastIndex] = last.first to max(last.second, interval.second)
      } else merged.add(interval)
    }
    val visible = mutableListOf<Pair<Double, Double>>()
    var cursor = 0.0
    merged.forEach { (start, end) ->
      if (start > cursor + EPSILON) visible.add(cursor to start)
      cursor = max(cursor, end)
    }
    if (cursor < 1.0 - EPSILON) visible.add(cursor to 1.0)
    return visible
  }

  private fun erasedInterval(a: Point, b: Point, center: Point, radius: Double): Pair<Double, Double>? {
    val dx = b.x - a.x
    val dy = b.y - a.y
    val fx = a.x - center.x
    val fy = a.y - center.y
    val aa = dx * dx + dy * dy
    val cc = fx * fx + fy * fy - radius * radius
    if (aa < 1e-12) return if (cc <= 0.0) 0.0 to 1.0 else null
    val bb = 2.0 * (fx * dx + fy * dy)
    val discriminant = bb * bb - 4.0 * aa * cc
    if (discriminant < 0.0) return if (cc <= 0.0) 0.0 to 1.0 else null
    val root = sqrt(max(0.0, discriminant))
    val start = max(0.0, (-bb - root) / (2.0 * aa))
    val end = min(1.0, (-bb + root) / (2.0 * aa))
    return if (end > start) start to end else null
  }

  private fun interpolate(a: Point, b: Point, t: Double) = Point(
    a.x + (b.x - a.x) * t,
    a.y + (b.y - a.y) * t,
  )

  private fun cubicPoint(curve: Cubic, t: Double): Point {
    val inverse = 1.0 - t
    val a = inverse * inverse * inverse
    val b = 3.0 * inverse * inverse * t
    val c = 3.0 * inverse * t * t
    val d = t * t * t
    return Point(
      a * curve.start.x + b * curve.control1.x + c * curve.control2.x + d * curve.end.x,
      a * curve.start.y + b * curve.control1.y + c * curve.control2.y + d * curve.end.y,
    )
  }

  private fun cubicSubcurve(curve: Cubic, from: Double, to: Double): Cubic {
    val normalizedFrom = from.coerceIn(0.0, 1.0)
    val normalizedTo = to.coerceIn(normalizedFrom, 1.0)
    val right = if (normalizedFrom <= EPSILON) curve else splitCubic(curve, normalizedFrom).second
    val localEnd = if (normalizedFrom >= 1.0 - EPSILON) 1.0 else
      ((normalizedTo - normalizedFrom) / (1.0 - normalizedFrom)).coerceIn(0.0, 1.0)
    return if (localEnd >= 1.0 - EPSILON) right else splitCubic(right, localEnd).first
  }

  private fun splitCubic(curve: Cubic, t: Double): Pair<Cubic, Cubic> {
    val first = interpolate(curve.start, curve.control1, t)
    val second = interpolate(curve.control1, curve.control2, t)
    val third = interpolate(curve.control2, curve.end, t)
    val fourth = interpolate(first, second, t)
    val fifth = interpolate(second, third, t)
    val middle = interpolate(fourth, fifth, t)
    return Cubic(curve.start, first, fourth, middle) to Cubic(middle, fifth, third, curve.end)
  }

  private fun distance(a: Point, b: Point): Double = sqrt(
    (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y),
  )

  private fun interpolateValue(values: JSONArray?, start: Int, end: Int, t: Double): Double? {
    if (values == null) return null
    val a = values.optDouble(start, 0.0).takeIf(Double::isFinite) ?: 0.0
    val b = values.optDouble(end, a).takeIf(Double::isFinite) ?: a
    return a + (b - a) * t
  }

  private fun interpolateRotation(values: JSONArray?, start: Int, end: Int, t: Double): Double? {
    if (values == null) return null
    val a = values.optDouble(start, 0.0).takeIf(Double::isFinite) ?: 0.0
    val b = values.optDouble(end, a).takeIf(Double::isFinite) ?: a
    val delta = ((b - a + 540.0) % 360.0) - 180.0
    return a + delta * t
  }

  private fun breakIndices(values: JSONArray?, count: Int): Set<Int> =
    if (values == null) emptySet() else (0 until values.length()).mapNotNull { index ->
      values.optInt(index, -1).takeIf { it > 0 && it < count }
    }.toSet()

  private fun jsonArray(values: List<Double>): JSONArray = JSONArray().apply { values.forEach(::put) }
  private fun square(value: Float): Double = value.toDouble() * value
  private fun distanceSquared(ax: Float, ay: Float, bx: Float, by: Float): Double {
    val dx = (ax - bx).toDouble()
    val dy = (ay - by).toDouble()
    return dx * dx + dy * dy
  }

  private fun distanceToSegmentSquared(px: Float, py: Float, ax: Float, ay: Float, bx: Float, by: Float): Double {
    val dx = (bx - ax).toDouble()
    val dy = (by - ay).toDouble()
    val lengthSquared = dx * dx + dy * dy
    val t = if (lengthSquared <= 1e-12) 0.0 else (
      ((px - ax) * dx + (py - ay) * dy) / lengthSquared
    ).coerceIn(0.0, 1.0)
    val nearestX = ax + dx * t
    val nearestY = ay + dy * t
    return distanceSquared(px, py, nearestX.toFloat(), nearestY.toFloat())
  }

  private const val EPSILON = 1e-8
}
