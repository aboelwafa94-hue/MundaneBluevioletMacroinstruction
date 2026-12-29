package com.abuelwafa.studio

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.DashPathEffect
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/** Read-only renderer for persisted annotation objects, preserving the canonical JSON objects. */
internal class NativePdfAnnotationRenderer(
  private val imageFor: (String) -> Bitmap?,
) {
  private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
  private val textPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Typeface.DEFAULT }

  fun draw(canvas: Canvas, objects: List<JSONObject>, highlightBehindInk: Boolean = false) {
    val visible = objects.filterNot { it.optBoolean("hidden", false) }
    val behindImages = visible.filter { it.optString("type") == "image" && it.optString("placement") == "behind" }
    val frontImages = visible.filter { it.optString("type") == "image" && it.optString("placement") == "front" }
    val regular = visible.filterNot {
      it.optString("type") == "image" && it.optString("placement") in setOf("behind", "front")
    }
    val orderedRegular = if (highlightBehindInk) {
      regular.filter { it.optString("type") == "highlight" || it.optBoolean("highlightInk", false) } +
        regular.filterNot { it.optString("type") == "highlight" || it.optBoolean("highlightInk", false) }
    } else regular
    (behindImages + orderedRegular + frontImages).forEach { annotation ->
      when (annotation.optString("type")) {
        "pen", "highlight" -> drawStroke(canvas, annotation)
        "line", "arrow", "rect", "ellipse" -> drawShape(canvas, annotation)
        "triangle", "polyline", "solution-cover" -> drawPolygon(canvas, annotation)
        "angle" -> drawAngle(canvas, annotation)
        "curve" -> drawCurve(canvas, annotation)
        "text" -> drawText(canvas, annotation)
        "image" -> drawImage(canvas, annotation)
        "exam-question" -> drawExamQuestion(canvas, annotation)
      }
    }
  }

  fun measureTextWidth(text: String, size: Float, bold: Boolean): Float {
    val measurePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      textSize = size.coerceAtLeast(1f)
      typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    }
    return max(size, text.lineSequence().maxOfOrNull(measurePaint::measureText) ?: 0f) + 2f
  }

  private fun drawStroke(canvas: Canvas, annotation: JSONObject) {
    val points = annotation.optJSONArray("points") ?: return
    if (points.length() < 2) return
    val color = colorOf(annotation.optString("color"), Color.rgb(23, 109, 112))
    val width = annotation.optDouble("width", 1.5).toFloat().coerceAtLeast(0.1f)
    val alpha = alphaOf(annotation.optDouble("opacity", 1.0).toFloat())
    val breaks = intSet(annotation.optJSONArray("breaks"))
    val widths = annotation.optJSONArray("widths")
    strokePaint.color = color
    strokePaint.alpha = alpha
    strokePaint.strokeWidth = width
    strokePaint.pathEffect = null
    val path = Path()
    var lastX = Float.NaN
    var lastY = Float.NaN
    for (index in 0 until points.length() / 2) {
      val x = points.optDouble(index * 2, Double.NaN).toFloat()
      val y = points.optDouble(index * 2 + 1, Double.NaN).toFloat()
      if (!x.isFinite() || !y.isFinite()) continue
      if (index == 0 || index in breaks) path.moveTo(x, y) else path.lineTo(x, y)
      lastX = x
      lastY = y
    }
    if (lastX.isNaN() || lastY.isNaN()) return
    if (points.length() == 2) {
      fillPaint.color = color
      fillPaint.alpha = alpha
      val factor = widths?.optDouble(0, 1.0)?.toFloat()?.coerceIn(0.1f, 4f) ?: 1f
      canvas.drawCircle(lastX, lastY, width * factor / 2f, fillPaint)
      return
    }
    if (widths == null) {
      canvas.drawPath(path, strokePaint)
      return
    }
    for (index in 0 until points.length() / 2 - 1) {
      if (index + 1 in breaks) continue
      val x1 = points.optDouble(index * 2, Double.NaN).toFloat()
      val y1 = points.optDouble(index * 2 + 1, Double.NaN).toFloat()
      val x2 = points.optDouble((index + 1) * 2, Double.NaN).toFloat()
      val y2 = points.optDouble((index + 1) * 2 + 1, Double.NaN).toFloat()
      if (!x1.isFinite() || !y1.isFinite() || !x2.isFinite() || !y2.isFinite()) continue
      strokePaint.strokeWidth = width * widths.optDouble(index, 1.0).toFloat().coerceIn(0.1f, 4f)
      canvas.drawLine(x1, y1, x2, y2, strokePaint)
    }
  }

  private fun drawShape(canvas: Canvas, annotation: JSONObject) {
    val type = annotation.optString("type")
    val x1 = annotation.optDouble("x1", Double.NaN).toFloat()
    val y1 = annotation.optDouble("y1", Double.NaN).toFloat()
    val x2 = annotation.optDouble("x2", Double.NaN).toFloat()
    val y2 = annotation.optDouble("y2", Double.NaN).toFloat()
    if (!x1.isFinite() || !y1.isFinite() || !x2.isFinite() || !y2.isFinite()) return
    val bounds = RectF(min(x1, x2), min(y1, y2), max(x1, x2), max(y1, y2))
    val color = colorOf(annotation.optString("color"), Color.BLACK)
    val opacity = annotation.optDouble("opacity", 1.0).toFloat()
    val alpha = combinedAlpha(opacity, annotation.optDouble("strokeOpacity", 1.0).toFloat())
    val width = annotation.optDouble("width", 1.5).toFloat().coerceAtLeast(0.1f)
    val rotation = annotation.optDouble("rotation", 0.0).toFloat()
    canvas.save()
    if (rotation != 0f) canvas.rotate(rotation, bounds.centerX(), bounds.centerY())
    configureStroke(color, alpha, width, annotation.optString("lineStyle", "solid"))
    val fillColor = annotation.optString("fillColor").takeIf { it.isNotBlank() && it != "null" }
    val fillOpacity = combinedAlpha(opacity, annotation.optDouble("fillOpacity", 1.0).toFloat())
    when (type) {
      "line" -> canvas.drawLine(x1, y1, x2, y2, strokePaint)
      "arrow" -> {
        canvas.drawLine(x1, y1, x2, y2, strokePaint)
        if (annotation.optBoolean("chevronHead", false)) {
          drawChevronHead(canvas, x1, y1, x2, y2, width, color, alpha)
          if (annotation.optBoolean("doubleHead", false)) drawChevronHead(canvas, x2, y2, x1, y1, width, color, alpha)
        } else {
          drawArrowHead(canvas, x1, y1, x2, y2, width, color, alpha)
        }
      }
      "rect" -> {
        if (fillColor != null) {
          fillPaint.color = colorOf(fillColor, color)
          fillPaint.alpha = fillOpacity
          canvas.drawRect(bounds, fillPaint)
        }
        canvas.drawRect(bounds, strokePaint)
      }
      "ellipse" -> {
        if (fillColor != null) {
          fillPaint.color = colorOf(fillColor, color)
          fillPaint.alpha = fillOpacity
          canvas.drawOval(bounds, fillPaint)
        }
        canvas.drawOval(bounds, strokePaint)
      }
    }
    canvas.restore()
  }

  private fun drawPolygon(canvas: Canvas, annotation: JSONObject) {
    val points = annotation.optJSONArray("points") ?: return
    if (points.length() < 4) return
    val type = annotation.optString("type")
    val closed = type != "polyline" || annotation.optBoolean("closed", false)
    val path = pointsPath(points, intSet(annotation.optJSONArray("breaks")), closed)
    val color = colorOf(annotation.optString("color"), Color.BLACK)
    val opacity = annotation.optDouble("opacity", 1.0).toFloat()
    val alpha = combinedAlpha(opacity, annotation.optDouble("strokeOpacity", 1.0).toFloat())
    val fillOpacity = combinedAlpha(opacity, annotation.optDouble("fillOpacity", 1.0).toFloat())
    val width = annotation.optDouble("width", 1.5).toFloat().coerceAtLeast(0.1f)
    val bounds = pathBounds(points)
    if (type == "solution-cover") {
      if (annotation.optBoolean("revealed", false)) return
      val progress = annotation.optDouble("revealProgress", 0.0).toFloat().coerceIn(0f, 1f)
      canvas.save()
      if (progress > 0f) {
        val clipRight = bounds.left + bounds.width() * (1f - progress)
        canvas.clipRect(bounds.left, bounds.top, clipRight, bounds.bottom)
      }
      fillPaint.color = color
      fillPaint.alpha = alphaOf(opacity)
      canvas.drawPath(path, fillPaint)
      canvas.restore()
      return
    }
    configureStroke(color, alpha, width, annotation.optString("lineStyle", "solid"))
    val fillColor = annotation.optString("fillColor").takeIf { it.isNotBlank() && it != "null" }
    if (closed && fillColor != null) {
      fillPaint.color = colorOf(fillColor, color)
      fillPaint.alpha = fillOpacity
      canvas.drawPath(path, fillPaint)
    }
    canvas.drawPath(path, strokePaint)
    if ((annotation.optBoolean("arrowHead", false) || annotation.optBoolean("chevronHead", false)) && points.length() >= 4) {
      val lastBreak = intSet(annotation.optJSONArray("breaks")).maxOrNull() ?: 0
      val lastIndex = points.length() / 2 - 1
      if (lastIndex > lastBreak) {
        val tailX = points.optDouble((lastIndex - 1) * 2).toFloat()
        val tailY = points.optDouble((lastIndex - 1) * 2 + 1).toFloat()
        val tipX = points.optDouble(lastIndex * 2).toFloat()
        val tipY = points.optDouble(lastIndex * 2 + 1).toFloat()
        if (annotation.optBoolean("chevronHead", false)) {
          drawChevronHead(canvas, tailX, tailY, tipX, tipY, width, color, alpha)
          if (annotation.optBoolean("doubleHead", false) && points.length() >= 4) {
            drawChevronHead(
              canvas,
              points.optDouble(2).toFloat(),
              points.optDouble(3).toFloat(),
              points.optDouble(0).toFloat(),
              points.optDouble(1).toFloat(),
              width,
              color,
              alpha,
            )
          }
        } else {
          drawArrowHead(canvas, tailX, tailY, tipX, tipY, width, color, alpha)
        }
      }
    }
  }

  private fun drawAngle(canvas: Canvas, annotation: JSONObject) {
    val vertex = annotation.optJSONObject("vertex") ?: return
    val first = annotation.optJSONObject("firstEnd") ?: return
    val second = annotation.optJSONObject("secondEnd") ?: return
    val vx = vertex.optDouble("x", Double.NaN).toFloat()
    val vy = vertex.optDouble("y", Double.NaN).toFloat()
    val x1 = first.optDouble("x", Double.NaN).toFloat()
    val y1 = first.optDouble("y", Double.NaN).toFloat()
    val x2 = second.optDouble("x", Double.NaN).toFloat()
    val y2 = second.optDouble("y", Double.NaN).toFloat()
    if (!vx.isFinite() || !vy.isFinite() || !x1.isFinite() || !y1.isFinite() || !x2.isFinite() || !y2.isFinite()) return
    val color = colorOf(annotation.optString("color"), Color.BLACK)
    val width = annotation.optDouble("width", 1.5).toFloat().coerceAtLeast(0.1f)
    val alpha = combinedAlpha(annotation.optDouble("opacity", 1.0).toFloat(), annotation.optDouble("strokeOpacity", 1.0).toFloat())
    configureStroke(color, alpha, width, annotation.optString("lineStyle", "solid"))
    canvas.drawLine(vx, vy, x1, y1, strokePaint)
    canvas.drawLine(vx, vy, x2, y2, strokePaint)
    val firstLength = hypot((x1 - vx).toDouble(), (y1 - vy).toDouble()).toFloat()
    val secondLength = hypot((x2 - vx).toDouble(), (y2 - vy).toDouble()).toFloat()
    if (firstLength < 0.001f || secondLength < 0.001f) return
    val firstAngle = atan2((y1 - vy).toDouble(), (x1 - vx).toDouble())
    val secondAngle = atan2((y2 - vy).toDouble(), (x2 - vx).toDouble())
    val sweep = atan2(sin(secondAngle - firstAngle), cos(secondAngle - firstAngle))
    val radius = max(4f, min(36f, min(firstLength, secondLength) * 0.25f))
    val savedEffect = strokePaint.pathEffect
    strokePaint.pathEffect = null
    if (annotation.optBoolean("showMeasurement", true)) {
      val isRightAngle = abs(kotlin.math.abs(sweep) - Math.PI / 2) <= Math.PI / 180 &&
        min(firstLength, secondLength) >= 1f
      if (isRightAngle) {
        val firstUx = (x1 - vx) / firstLength
        val firstUy = (y1 - vy) / firstLength
        val secondUx = (x2 - vx) / secondLength
        val secondUy = (y2 - vy) / secondLength
        val markerSize = min(12f, min(firstLength, secondLength) * 0.18f)
        val marker = Path().apply {
          moveTo(vx + firstUx * markerSize, vy + firstUy * markerSize)
          lineTo(vx + (firstUx + secondUx) * markerSize, vy + (firstUy + secondUy) * markerSize)
          lineTo(vx + secondUx * markerSize, vy + secondUy * markerSize)
        }
        strokePaint.strokeWidth = max(0.7f, width * 0.55f)
        canvas.drawPath(marker, strokePaint)
      } else {
        val segments = max(6, kotlin.math.ceil(kotlin.math.abs(sweep) * 10).toInt())
        val arc = Path()
        for (index in 0..segments) {
          val angle = firstAngle + sweep * index / segments
          val x = vx + cos(angle).toFloat() * radius
          val y = vy + sin(angle).toFloat() * radius
          if (index == 0) arc.moveTo(x, y) else arc.lineTo(x, y)
        }
        strokePaint.strokeWidth = max(0.7f, width * 0.55f)
        canvas.drawPath(arc, strokePaint)
      }
    }
    strokePaint.pathEffect = savedEffect
    strokePaint.strokeWidth = width

    val shortestRay = min(firstLength, secondLength)
    val degrees = kotlin.math.round(kotlin.math.abs(sweep) * 180 / Math.PI).toInt()
    val label = "$degrees°"
    val preferredWidth = max(29f, label.length * 7f + 8f)
    val tangent = max(0.04, kotlin.math.tan(min(Math.PI / 2 - 0.001, kotlin.math.abs(sweep) / 2)))
    val maxLabelRadius = max(8f, shortestRay * 0.82f)
    val labelRadius = min(maxLabelRadius, max(radius + 7f, ((preferredWidth / 2 + 3) / tangent).toFloat()))
    val labelWidth = max(20f, min(preferredWidth, (2 * labelRadius * tangent - 3).toFloat()))
    val fontSize = max(8f, min(12f, (labelWidth - 8f) / (label.length * 0.65f)))
    val labelAngle = firstAngle + sweep / 2
    val labelX = vx + cos(labelAngle).toFloat() * labelRadius
    val labelY = vy + sin(labelAngle).toFloat() * labelRadius
    textPaint.color = color
    textPaint.alpha = alpha
    textPaint.textSize = fontSize * 0.78f
    textPaint.typeface = Typeface.DEFAULT
    textPaint.textAlign = Paint.Align.CENTER
    val baseline = labelY - (textPaint.ascent() + textPaint.descent()) / 2f
    canvas.drawText(label, labelX, baseline, textPaint)
    textPaint.textAlign = Paint.Align.LEFT
  }

  private fun drawCurve(canvas: Canvas, annotation: JSONObject) {
    val anchors = annotation.optJSONArray("anchors") ?: return
    if (anchors.length() < 2) return
    val first = anchors.optJSONObject(0) ?: return
    val path = Path().apply { moveTo(first.optDouble("x").toFloat(), first.optDouble("y").toFloat()) }
    for (index in 1 until anchors.length()) {
      val previous = anchors.optJSONObject(index - 1) ?: continue
      val current = anchors.optJSONObject(index) ?: continue
      val out = previous.optJSONObject("handleOut")
      val incoming = current.optJSONObject("handleIn")
      val x1 = out?.optDouble("x", previous.optDouble("x"))?.toFloat() ?: previous.optDouble("x").toFloat()
      val y1 = out?.optDouble("y", previous.optDouble("y"))?.toFloat() ?: previous.optDouble("y").toFloat()
      val x2 = incoming?.optDouble("x", current.optDouble("x"))?.toFloat() ?: current.optDouble("x").toFloat()
      val y2 = incoming?.optDouble("y", current.optDouble("y"))?.toFloat() ?: current.optDouble("y").toFloat()
      path.cubicTo(x1, y1, x2, y2, current.optDouble("x").toFloat(), current.optDouble("y").toFloat())
    }
    configureStroke(
      colorOf(annotation.optString("color"), Color.BLACK),
      combinedAlpha(annotation.optDouble("opacity", 1.0).toFloat(), annotation.optDouble("strokeOpacity", 1.0).toFloat()),
      annotation.optDouble("width", 1.5).toFloat().coerceAtLeast(0.1f),
      annotation.optString("lineStyle", "solid"),
    )
    canvas.drawPath(path, strokePaint)
  }

  private fun drawText(canvas: Canvas, annotation: JSONObject) {
    val text = annotation.optString("text")
    if (text.isEmpty()) return
    textPaint.color = colorOf(annotation.optString("color"), Color.BLACK)
    textPaint.alpha = alphaOf(annotation.optDouble("opacity", 1.0).toFloat())
    textPaint.textSize = annotation.optDouble("size", 16.0).toFloat().coerceAtLeast(1f)
    textPaint.typeface = if (annotation.optString("fontWeight").contains("bold", true)) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    val x = annotation.optDouble("x", 0.0).toFloat()
    val y = annotation.optDouble("y", 0.0).toFloat()
    val width = annotation.optDouble("width", 480.0).toFloat().coerceAtLeast(textPaint.textSize)
    drawTextBlock(canvas, text, x, y, width)
  }

  private fun drawImage(canvas: Canvas, annotation: JSONObject) {
    val src = annotation.optString("src")
    val assetId = annotation.optString("assetId")
    val imageKey = if (src.startsWith("data:image/")) src else assetId.takeIf(String::isNotBlank)?.let { "asset:$it" } ?: return
    val bitmap = imageFor(imageKey) ?: return
    val x = annotation.optDouble("x", 0.0).toFloat()
    val y = annotation.optDouble("y", 0.0).toFloat()
    val width = annotation.optDouble("width", bitmap.width.toDouble()).toFloat()
    val height = annotation.optDouble("height", bitmap.height.toDouble()).toFloat()
    if (width <= 0f || height <= 0f) return
    val rotation = annotation.optDouble("rotation", 0.0).toFloat()
    val crop = annotation.optJSONObject("crop")
    val leftCrop = crop?.optDouble("left", 0.0)?.toFloat()?.coerceIn(0f, 0.45f) ?: 0f
    val topCrop = crop?.optDouble("top", 0.0)?.toFloat()?.coerceIn(0f, 0.45f) ?: 0f
    val rightCrop = crop?.optDouble("right", 0.0)?.toFloat()?.coerceIn(0f, 0.45f) ?: 0f
    val bottomCrop = crop?.optDouble("bottom", 0.0)?.toFloat()?.coerceIn(0f, 0.45f) ?: 0f
    val fullWidth = width / max(0.1f, 1f - leftCrop - rightCrop)
    val fullHeight = height / max(0.1f, 1f - topCrop - bottomCrop)
    val visible = RectF(x, y, x + width, y + height)
    val full = RectF(x - fullWidth * leftCrop, y - fullHeight * topCrop, x - fullWidth * leftCrop + fullWidth, y - fullHeight * topCrop + fullHeight)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
      alpha = alphaOf(annotation.optDouble("opacity", 1.0).toFloat())
    }
    canvas.save()
    if (rotation != 0f) canvas.rotate(rotation, visible.centerX(), visible.centerY())
    canvas.clipRect(visible)
    canvas.drawBitmap(bitmap, null, full, paint)
    canvas.restore()
  }

  private fun drawExamQuestion(canvas: Canvas, annotation: JSONObject) {
    val x = annotation.optDouble("x", 0.0).toFloat()
    val y = annotation.optDouble("y", 0.0).toFloat()
    val width = annotation.optDouble("width", 180.0).toFloat().coerceAtLeast(30f)
    val height = annotation.optDouble("height", 100.0).toFloat().coerceAtLeast(30f)
    val color = colorOf(annotation.optString("color"), Color.rgb(23, 109, 112))
    val bounds = RectF(x, y, x + width, y + height)
    fillPaint.color = Color.WHITE
    fillPaint.alpha = 244
    canvas.drawRoundRect(bounds, 4f, 4f, fillPaint)
    configureStroke(color, 255, 1.5f, "solid")
    canvas.drawRoundRect(bounds, 4f, 4f, strokePaint)
    textPaint.color = Color.BLACK
    textPaint.textSize = 12f
    textPaint.typeface = Typeface.DEFAULT
    drawTextBlock(canvas, annotation.optString("question"), x + 6f, y + 4f, width - 12f)
    val options = annotation.optJSONArray("options") ?: JSONArray()
    val selected = annotation.optInt("selectedIndex", -1)
    for (index in 0 until min(options.length(), 6)) {
      val optionY = y + 36f + index * 18f
      val prefix = if (annotation.optBoolean("revealed", false) && index == annotation.optInt("correctIndex", -2)) "✓ " else "${'A' + index}. "
      textPaint.color = if (index == selected) color else Color.DKGRAY
      drawTextBlock(canvas, prefix + options.optString(index), x + 6f, optionY - 12f, width - 12f)
    }
  }

  private fun drawTextBlock(canvas: Canvas, text: String, x: Float, y: Float, width: Float) {
    if (text.isEmpty()) return
    val layout = StaticLayout.Builder.obtain(text, 0, text.length, textPaint, max(1, width.roundToInt()))
      .setAlignment(Layout.Alignment.ALIGN_NORMAL)
      .setTextDirection(TextDirectionHeuristics.FIRSTSTRONG_RTL)
      .setIncludePad(false)
      .build()
    canvas.save()
    canvas.translate(x, y)
    layout.draw(canvas)
    canvas.restore()
  }

  private fun drawArrowHead(canvas: Canvas, x1: Float, y1: Float, x2: Float, y2: Float, width: Float, color: Int, alpha: Int) {
    val angle = atan2((y2 - y1).toDouble(), (x2 - x1).toDouble())
    val length = max(width * 2.8f, 6f)
    val spread = 0.34
    val path = Path().apply {
      moveTo(x2, y2)
      lineTo((x2 - length * cos(angle - spread)).toFloat(), (y2 - length * sin(angle - spread)).toFloat())
      lineTo((x2 - length * cos(angle + spread)).toFloat(), (y2 - length * sin(angle + spread)).toFloat())
      close()
    }
    fillPaint.color = color
    fillPaint.alpha = alpha
    canvas.drawPath(path, fillPaint)
  }

  private fun drawChevronHead(canvas: Canvas, x1: Float, y1: Float, x2: Float, y2: Float, width: Float, color: Int, alpha: Int) {
    val angle = atan2((y2 - y1).toDouble(), (x2 - x1).toDouble())
    val length = max(12f, width * 4.6f)
    val spread = 0.52
    val path = Path().apply {
      moveTo((x2 + length * cos(angle + Math.PI - spread)).toFloat(), (y2 + length * sin(angle + Math.PI - spread)).toFloat())
      lineTo(x2, y2)
      lineTo((x2 + length * cos(angle + Math.PI + spread)).toFloat(), (y2 + length * sin(angle + Math.PI + spread)).toFloat())
    }
    val savedEffect = strokePaint.pathEffect
    val savedStyle = strokePaint.style
    strokePaint.pathEffect = null
    strokePaint.style = Paint.Style.STROKE
    strokePaint.strokeCap = Paint.Cap.ROUND
    strokePaint.strokeJoin = Paint.Join.ROUND
    strokePaint.strokeWidth = width
    strokePaint.color = color
    strokePaint.alpha = alpha
    canvas.drawPath(path, strokePaint)
    strokePaint.pathEffect = savedEffect
    strokePaint.style = savedStyle
  }

  private fun pointsPath(points: JSONArray, breaks: Set<Int>, closed: Boolean): Path {
    val path = Path()
    for (index in 0 until points.length() / 2) {
      val x = points.optDouble(index * 2, Double.NaN).toFloat()
      val y = points.optDouble(index * 2 + 1, Double.NaN).toFloat()
      if (!x.isFinite() || !y.isFinite()) continue
      if (index == 0 || index in breaks) path.moveTo(x, y) else path.lineTo(x, y)
    }
    if (closed) path.close()
    return path
  }

  private fun pathBounds(points: JSONArray): RectF {
    var left = Float.POSITIVE_INFINITY
    var top = Float.POSITIVE_INFINITY
    var right = Float.NEGATIVE_INFINITY
    var bottom = Float.NEGATIVE_INFINITY
    for (index in 0 until points.length() / 2) {
      val x = points.optDouble(index * 2, Double.NaN).toFloat()
      val y = points.optDouble(index * 2 + 1, Double.NaN).toFloat()
      if (!x.isFinite() || !y.isFinite()) continue
      left = min(left, x)
      top = min(top, y)
      right = max(right, x)
      bottom = max(bottom, y)
    }
    return if (left.isFinite()) RectF(left, top, right, bottom) else RectF()
  }

  private fun configureStroke(color: Int, alpha: Int, width: Float, lineStyle: String) {
    strokePaint.color = color
    strokePaint.alpha = alpha
    strokePaint.strokeWidth = width
    strokePaint.pathEffect = when (lineStyle) {
      "dashed" -> DashPathEffect(floatArrayOf(width * 5f, width * 3f), 0f)
      "dotted" -> DashPathEffect(floatArrayOf(width, width * 2f), 0f)
      else -> null
    }
  }

  private fun colorOf(value: String, fallback: Int): Int =
    runCatching { Color.parseColor(value) }.getOrDefault(fallback)

  private fun alphaOf(value: Float): Int = (value.coerceIn(0f, 1f) * 255f).toInt()
  private fun combinedAlpha(overall: Float, component: Float): Int =
    alphaOf(overall.coerceIn(0f, 1f) * component.coerceIn(0f, 1f))

  private fun intSet(array: JSONArray?): Set<Int> = buildSet {
    if (array == null) return@buildSet
    for (index in 0 until array.length()) add(array.optInt(index, -1))
  }
}

internal fun decodeNativePdfAnnotationImage(src: String): Bitmap? = runCatching {
  val separator = src.indexOf(',')
  require(separator >= 0) { "Invalid data URL" }
  val bytes = android.util.Base64.decode(src.substring(separator + 1), android.util.Base64.DEFAULT)
  val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
  require(bounds.outWidth > 0 && bounds.outHeight > 0) { "Invalid image dimensions" }
  var sampleSize = 1
  while (bounds.outWidth / sampleSize > MAX_IMAGE_SIDE || bounds.outHeight / sampleSize > MAX_IMAGE_SIDE ||
    (bounds.outWidth / sampleSize).toLong() * (bounds.outHeight / sampleSize) > MAX_IMAGE_PIXELS
  ) sampleSize *= 2
  val options = BitmapFactory.Options().apply { inSampleSize = sampleSize }
  BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
}.getOrNull()

internal fun decodeNativePdfAnnotationImage(file: java.io.File): Bitmap? = runCatching {
  val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeFile(file.absolutePath, bounds)
  require(bounds.outWidth > 0 && bounds.outHeight > 0) { "Invalid image dimensions" }
  var sampleSize = 1
  while (bounds.outWidth / sampleSize > MAX_IMAGE_SIDE || bounds.outHeight / sampleSize > MAX_IMAGE_SIDE ||
    (bounds.outWidth / sampleSize).toLong() * (bounds.outHeight / sampleSize) > MAX_IMAGE_PIXELS
  ) sampleSize *= 2
  val options = BitmapFactory.Options().apply { inSampleSize = sampleSize }
  BitmapFactory.decodeFile(file.absolutePath, options)
}.getOrNull()

private const val MAX_IMAGE_SIDE = 4096
private const val MAX_IMAGE_PIXELS = 6_000_000L
