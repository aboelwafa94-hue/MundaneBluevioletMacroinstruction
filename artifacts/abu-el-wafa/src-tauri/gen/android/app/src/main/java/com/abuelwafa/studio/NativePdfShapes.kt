package com.abuelwafa.studio

import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/** Creates annotation records using the same page-point JSON fields as the Web/Windows reader. */
internal object NativePdfShapes {
  private data class Point(val x: Float, val y: Float)
  private data class Geometry(val points: List<Point>, val closed: Boolean, val breaks: List<Int> = emptyList())

  fun create(tool: String, x1: Float, y1: Float, x2: Float, y2: Float, color: String, width: Float): JSONObject {
    val left = min(x1, x2)
    val right = max(x1, x2)
    val top = min(y1, y2)
    val bottom = max(y1, y2)
    val w = max(right - left, 2f)
    val h = max(bottom - top, 2f)
    val center = Point((left + right) / 2f, (top + bottom) / 2f)
    val id = UUID.randomUUID().toString()
    val style = JSONObject().put("id", id).put("color", color).put("width", width.coerceIn(0.2f, 48f)).put("opacity", 1.0)

    return when (tool) {
      "line" -> style.put("type", "line").put("x1", x1).put("y1", y1).put("x2", x2).put("y2", y2)
      "arrow" -> style.put("type", "arrow").put("x1", x1).put("y1", y1).put("x2", x2).put("y2", y2)
      "rect", "square" -> style.put("type", "rect").put("x1", left).put("y1", top).put("x2", right).put("y2", bottom)
      "ellipse", "circle" -> style.put("type", "ellipse").put("x1", left).put("y1", top).put("x2", right).put("y2", bottom)
      "angle" -> style.put("type", "angle")
        .put("vertex", JSONObject().put("x", left).put("y", bottom))
        .put("firstEnd", JSONObject().put("x", right).put("y", bottom))
        .put("secondEnd", JSONObject().put("x", left).put("y", top))
        .put("showMeasurement", true)
      "curve" -> createCurve(style, x1, y1, x2, y2)
      "curved-arrow" -> {
        val geometry = curvedArrowPoints(x1, y1, x2, y2)
        style.put("type", "polyline").put("points", pointsArray(geometry.points)).put("closed", false)
          .put("smooth", true).put("arrowHead", true).put("shapeKind", "curved-arrow")
        if (geometry.breaks.isNotEmpty()) style.put("breaks", JSONArray(geometry.breaks))
        style
      }
      "triangle" -> putGeometry(style.put("type", "triangle"), Geometry(
        listOf(Point(center.x, top), Point(right, bottom), Point(left, bottom)), true,
      ))
      "solution-cover" -> putGeometry(style.put("type", "solution-cover").put("color", "#ffffff").put("revealed", false), Geometry(
        listOf(Point(left, top), Point(right, top), Point(right, bottom), Point(left, bottom)), true,
      ))
      "polygon" -> putGeometry(style.put("type", "polyline").put("shapeKind", "polygon"), regular(center, w / 2, h / 2, 6))
      "pentagon" -> putGeometry(style.put("type", "polyline").put("shapeKind", tool), regular(center, w / 2, h / 2, 5))
      "hexagon" -> putGeometry(style.put("type", "polyline").put("shapeKind", tool), regular(center, w / 2, h / 2, 6))
      "octagon" -> putGeometry(style.put("type", "polyline").put("shapeKind", tool), regular(center, w / 2, h / 2, 8))
      "diamond" -> putGeometry(style.put("type", "polyline").put("shapeKind", tool), Geometry(
        listOf(Point(center.x, top), Point(right, center.y), Point(center.x, bottom), Point(left, center.y)), true,
      ))
      "star" -> putGeometry(style.put("type", "polyline").put("shapeKind", tool), Geometry(
        (0 until 10).map { index ->
          val angle = -Math.PI / 2 + index * Math.PI / 5
          val radius = if (index % 2 == 0) 1f else 0.43f
          Point(center.x + cos(angle).toFloat() * w / 2 * radius, center.y + sin(angle).toFloat() * h / 2 * radius)
        }, true,
      ))
      "trapezoid" -> putGeometry(style.put("type", "polyline").put("shapeKind", tool), Geometry(
        listOf(Point(left + w * 0.24f, top), Point(right - w * 0.24f, top), Point(right, bottom), Point(left, bottom)), true,
      ))
      "parallelogram" -> putGeometry(style.put("type", "polyline").put("shapeKind", tool), Geometry(
        listOf(Point(left + w * 0.24f, top), Point(right, top), Point(right - w * 0.24f, bottom), Point(left, bottom)), true,
      ))
      "cube", "cuboid", "triangular-prism", "pyramid", "tetrahedron", "sphere", "cylinder", "cone" ->
        putGeometry(style.put("type", "polyline").put("shapeKind", tool), solid(tool, left, top, right, bottom))
      "cubic-cell", "tetragonal-cell", "orthorhombic-cell", "monoclinic-cell", "triclinic-cell", "hexagonal-cell", "trigonal-cell" ->
        putCrystal(style.put("type", "polyline").put("shapeKind", tool), tool, left, top, right, bottom)
      else -> throw IllegalArgumentException("الشكل غير مدعوم في العارض الأصلي: $tool")
    }
  }

  fun createText(x: Float, y: Float, value: String, color: String, size: Float): JSONObject {
    val text = value.trim()
    require(text.isNotEmpty()) { "النص فارغ." }
    return JSONObject().put("id", UUID.randomUUID().toString()).put("type", "text")
      .put("color", color).put("size", size.coerceIn(8f, 96f)).put("x", x).put("y", y)
      .put("text", text).put("width", max(1f, text.length * size * 0.55f)).put("opacity", 1.0)
  }

  fun createExamQuestion(
    x: Float,
    y: Float,
    question: String,
    options: List<String>,
    color: String,
    correctIndex: Int = -1,
  ): JSONObject {
    val cleanOptions = options.map { it.trim() }.filter { it.isNotEmpty() }.take(6)
    require(question.trim().isNotEmpty()) { "اكتب السؤال أولًا." }
    require(cleanOptions.size >= 2) { "أضف اختيارين على الأقل." }
    return JSONObject().put("id", UUID.randomUUID().toString()).put("type", "exam-question")
      .put("color", color).put("x", x).put("y", y).put("width", 220).put("height", 48 + cleanOptions.size * 18)
      .put("question", question.trim()).put("options", JSONArray(cleanOptions))
      .put("correctIndex", correctIndex.takeIf { it in cleanOptions.indices } ?: -1)
      .put("revealed", false).put("selectedIndex", JSONObject.NULL)
  }

  fun createImage(x: Float, y: Float, dataUrl: String): JSONObject {
    require(dataUrl.startsWith("data:image/")) { "ملف الصورة غير صالح." }
    return JSONObject().put("id", UUID.randomUUID().toString()).put("type", "image")
      .put("color", "#000000").put("x", x).put("y", y).put("width", 220).put("height", 160)
      .put("src", dataUrl).put("placement", "front").put("opacity", 1.0).put("lockAspectRatio", true)
  }

  private fun createCurve(style: JSONObject, x1: Float, y1: Float, x2: Float, y2: Float): JSONObject {
    val dx = x2 - x1
    val dy = y2 - y1
    val anchors = JSONArray()
      .put(anchor(x1, y1, x1, y1, x1 + dx * 0.28f, y1 + dy * 0.05f))
      .put(anchor((x1 + x2) / 2, (y1 + y2) / 2 - max(12f, kotlin.math.abs(dx) * 0.18f),
        x1 + dx * 0.36f, y1 - max(12f, kotlin.math.abs(dx) * 0.18f), x1 + dx * 0.64f, y1 + dy - max(12f, kotlin.math.abs(dx) * 0.18f)))
      .put(anchor(x2, y2, x2 - dx * 0.28f, y2 + dy * 0.05f, x2, y2))
    return style.put("type", "curve").put("anchors", anchors).put("mode", "bezier")
  }

  private fun anchor(x: Float, y: Float, inX: Float, inY: Float, outX: Float, outY: Float) =
    JSONObject().put("x", x).put("y", y)
      .put("handleIn", JSONObject().put("x", inX).put("y", inY))
      .put("handleOut", JSONObject().put("x", outX).put("y", outY))

  private fun curvedArrowPoints(x1: Float, y1: Float, x2: Float, y2: Float): Geometry {
    val dx = x2 - x1
    val dy = y2 - y1
    val controlX = (x1 + x2) / 2
    val controlY = (y1 + y2) / 2 - max(16f, kotlin.math.abs(dx) * 0.22f)
    return Geometry((0..24).map { index ->
      val t = index / 24f
      val inverse = 1 - t
      Point(inverse * inverse * x1 + 2 * inverse * t * controlX + t * t * x2,
        inverse * inverse * y1 + 2 * inverse * t * controlY + t * t * y2)
    }, false)
  }

  private fun regular(center: Point, rx: Float, ry: Float, sides: Int) = Geometry(
    (0 until sides).map { index ->
      val angle = -Math.PI / 2 + index * Math.PI * 2 / sides
      Point(center.x + cos(angle).toFloat() * rx, center.y + sin(angle).toFloat() * ry)
    }, true,
  )

  private fun solid(tool: String, left: Float, top: Float, right: Float, bottom: Float): Geometry {
    val w = max(right - left, 2f)
    val h = max(bottom - top, 2f)
    val front = listOf(Point(left, top + h * 0.24f), Point(right - w * 0.24f, top + h * 0.24f),
      Point(right - w * 0.24f, bottom), Point(left, bottom))
    val back = front.map { Point(it.x + w * 0.24f, it.y - h * 0.24f) }
    val center = Point((left + right) / 2, (top + bottom) / 2)
    val paths = when (tool) {
      "cube", "cuboid" -> edges(front) + edges(back) + front.indices.map { listOf(front[it], back[it]) }
      "triangular-prism" -> {
        val triangle = listOf(Point(left, bottom), Point(left + w * 0.42f, top), Point(left + w * 0.42f, bottom))
        val other = triangle.map { Point(it.x + w * 0.34f, it.y + h * 0.12f) }
        edges(triangle) + edges(other) + triangle.indices.map { listOf(triangle[it], other[it]) }
      }
      "pyramid" -> {
        val base = listOf(Point(left + w * .12f, top + h * .38f), Point(right - w * .12f, top + h * .38f),
          Point(right - w * .12f, bottom), Point(left + w * .12f, bottom))
        val apex = Point(center.x, top)
        edges(base) + base.map { listOf(it, apex) }
      }
      "tetrahedron" -> {
        val base = listOf(Point(left, bottom), Point(right, bottom), Point(center.x, top + h * .3f))
        val apex = Point(center.x, top)
        edges(base) + base.map { listOf(it, apex) }
      }
      "sphere" -> listOf(ellipse(center, w / 2, h / 2), ellipse(center, w * .23f, h / 2), ellipse(center, w / 2, h * .23f))
      "cylinder" -> {
        val ry = h * .17f
        val upper = Point(center.x, top + ry)
        val lower = Point(center.x, bottom - ry)
        listOf(ellipse(upper, w / 2, ry), ellipse(lower, w / 2, ry), listOf(Point(left, upper.y), Point(left, lower.y)), listOf(Point(right, upper.y), Point(right, lower.y)))
      }
      else -> {
        val apex = Point(center.x, top)
        listOf(listOf(apex, Point(left, bottom)), listOf(apex, Point(right, bottom)), ellipse(Point(center.x, bottom - h * .12f), w / 2, h * .12f))
      }
    }
    return fromPaths(paths)
  }

  private fun putCrystal(style: JSONObject, model: String, left: Float, top: Float, right: Float, bottom: Float): JSONObject {
    val w = max(right - left, 2f)
    val h = max(bottom - top, 2f)
    val alpha = when (model) {
      "monoclinic-cell" -> 108.0
      "triclinic-cell" -> 78.0
      "hexagonal-cell" -> 120.0
      "trigonal-cell" -> 75.0
      else -> 90.0
    }
    val beta = if (model == "monoclinic-cell" || model == "triclinic-cell") 108.0 else alpha
    val gamma = if (model == "hexagonal-cell") 120.0 else if (model == "triclinic-cell") 96.0 else alpha
    val a = 1.0
    val b = if (model == "orthorhombic-cell") .8 else .94
    val c = when (model) {
      "tetragonal-cell" -> 1.28
      "orthorhombic-cell" -> 1.18
      "monoclinic-cell" -> 1.14
      "triclinic-cell" -> 1.16
      "hexagonal-cell" -> 1.24
      else -> 1.0
    }
    val ar = Math.toRadians(alpha)
    val br = Math.toRadians(beta)
    val gr = Math.toRadians(gamma)
    val cX = c * cos(br)
    val cY = c * (cos(ar) - cos(br) * cos(gr)) / sin(gr)
    val cZ = sqrt(max(0.0, c * c - cX * cX - cY * cY))
    val vectors = listOf(doubleArrayOf(a, 0.0, 0.0), doubleArrayOf(b * cos(gr), b * sin(gr), 0.0), doubleArrayOf(cX, cY, cZ))
    fun add(vararg indices: Int): DoubleArray = DoubleArray(3) { axis -> indices.sumOf { vectors[it][axis] } }
    val vertices = listOf(add(), add(0), add(0, 1), add(1), add(2), add(0, 2), add(0, 1, 2), add(1, 2))
    val yaw = Math.toRadians(30.0)
    val pitch = Math.toRadians(22.0)
    val projected = vertices.map { point ->
      val x = point[0] * cos(yaw) - point[1] * sin(yaw)
      val depth = point[0] * sin(yaw) + point[1] * cos(yaw)
      Point(x.toFloat(), (depth * sin(pitch) - point[2] * cos(pitch)).toFloat())
    }
    val minX = projected.minOf { it.x }; val maxX = projected.maxOf { it.x }
    val minY = projected.minOf { it.y }; val maxY = projected.maxOf { it.y }
    val scale = min(w / max(maxX - minX, .01f), h / max(maxY - minY, .01f)) * .86f
    val centerX = (left + right) / 2; val centerY = (top + bottom) / 2
    val screen = projected.map { Point(centerX + (it.x - (minX + maxX) / 2) * scale, centerY + (it.y - (minY + maxY) / 2) * scale) }
    val edges = listOf(
      intArrayOf(0,1), intArrayOf(1,2), intArrayOf(2,3), intArrayOf(3,0),
      intArrayOf(4,5), intArrayOf(5,6), intArrayOf(6,7), intArrayOf(7,4),
      intArrayOf(0,4), intArrayOf(1,5), intArrayOf(2,6), intArrayOf(3,7),
    )
    val paths = edges.map { listOf(screen[it[0]], screen[it[1]]) }
    val geometry = fromPaths(paths)
    style.put("shapeKind", model)
      .put("crystal", JSONObject()
        .put("model", model)
        .put("vertices", JSONArray(vertices.map { JSONArray(it.toList()) }))
        .put("edges", JSONArray(edges.map { JSONArray(it.toList()) }))
        .put("frame", JSONObject().put("x", left).put("y", top).put("width", w).put("height", h))
        .put("rotationX", 0).put("rotationY", 0)
        .put("parameters", JSONObject().put("a", a).put("b", b).put("c", c).put("alpha", alpha).put("beta", beta).put("gamma", gamma))
        .put("projectionScale", scale).put("showLatticeLabels", false))
    return putGeometry(style, geometry)
  }

  private fun edges(points: List<Point>): List<List<Point>> = points.indices.map { listOf(points[it], points[(it + 1) % points.size]) }

  private fun ellipse(center: Point, rx: Float, ry: Float): List<Point> =
    (0..24).map { index ->
      val angle = index * Math.PI * 2 / 24
      Point(center.x + cos(angle).toFloat() * rx, center.y + sin(angle).toFloat() * ry)
    }

  private fun fromPaths(paths: List<List<Point>>): Geometry {
    val all = mutableListOf<Point>()
    val breaks = mutableListOf<Int>()
    for (path in paths) {
      if (path.isEmpty()) continue
      if (all.isNotEmpty()) breaks.add(all.size)
      all.addAll(path)
    }
    return Geometry(all, false, breaks)
  }

  private fun putGeometry(style: JSONObject, geometry: Geometry): JSONObject {
    style.put("points", pointsArray(geometry.points))
      .put("closed", geometry.closed)
    if (geometry.breaks.isNotEmpty()) style.put("breaks", JSONArray(geometry.breaks))
    return style
  }

  private fun pointsArray(points: List<Point>) = JSONArray().also { array ->
    points.forEach { array.put(it.x.toDouble()).put(it.y.toDouble()) }
  }
}
