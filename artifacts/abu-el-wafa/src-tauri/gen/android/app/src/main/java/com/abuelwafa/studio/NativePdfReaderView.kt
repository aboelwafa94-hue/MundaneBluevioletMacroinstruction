package com.abuelwafa.studio

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.pdf.PdfRenderer
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.util.Log
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.widget.OverScroller
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.LinkedHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.UUID
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Stage-one PDF view. Gestures and drawing from ready bitmaps stay on the UI thread;
 * PdfRenderer is owned by one background worker and never runs from onDraw or touch handlers.
 */
internal class NativePdfReaderView(
  context: Context,
  private val file: File,
  initialPage: Int,
  initialAnnotations: Map<Int, List<JSONObject>>,
  penStyleJson: String,
  private val onPenStrokeCommitted: (pageNumber: Int, stroke: JSONObject) -> Unit,
  private val onPageChanged: (page: Int, count: Int) -> Unit,
) : View(context) {
  private data class PageSize(val width: Int, val height: Int)
  private data class CachedPage(val bitmap: Bitmap, val scale: Float)
  private data class RenderRequest(
    val pageIndex: Int,
    val scale: Float,
    val priority: Int,
    val distance: Int,
  )

  private val mainHandler = Handler(Looper.getMainLooper())
  private val renderWorker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfRaster").apply { isDaemon = true }
  }
  private val renderLock = Any()
  private val pendingRequests = mutableMapOf<Int, RenderRequest>()
  private val desiredScales = mutableMapOf<Int, Float>()
  private val inFlightScales = mutableMapOf<Int, Float>()
  private var renderDrainQueued = false

  // These collections are UI-thread owned. The worker only hands immutable completed bitmaps
  // back through mainHandler; it never draws, replaces, or recycles a cached bitmap.
  private val pageSizes = mutableListOf<PageSize>()
  private val prefixPageHeights = mutableListOf<Float>()
  private val annotationsByPage = initialAnnotations.mapValues { it.value.toMutableList() }.toMutableMap()
  private val penStyle = runCatching { JSONObject(penStyleJson) }.getOrDefault(JSONObject())
  private var activeStroke: JSONObject? = null
  private var activeStrokePoints: JSONArray? = null
  private var activeStrokePageIndex = -1
  private var activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
  private val cache = LinkedHashMap<Int, CachedPage>(6, 0.75f, true)
  private val visiblePages = mutableSetOf<Int>()
  private val failedRenderScales = mutableMapOf<Int, Float>()
  private var bitmapBytes = 0L
  private var documentReady = false
  private var initialPositionApplied = false
  private var widestPageWidth = 1f
  private var errorListener: ((String) -> Unit)? = null

  // PdfRenderer, its descriptor, and workerPageSizes are only accessed by renderWorker.
  private var workerRenderer: PdfRenderer? = null
  private var workerDescriptor: ParcelFileDescriptor? = null
  private var workerPageSizes: List<PageSize> = emptyList()

  @Volatile private var released = false
  private val initialPageRequested = initialPage.coerceAtLeast(1)
  private var activePage = initialPageRequested
  private var scrollXpx = 0f
  private var scrollYpx = 0f
  private var zoom = 1f
  private var frameWidth = 0
  private var frameHeight = 0
  private var lastTouchX = 0f
  private var lastTouchY = 0f
  private var scrollDirection = 0
  private var scaling = false
  private var velocityTracker: VelocityTracker? = null

  private val fling = OverScroller(context)
  private val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val pagePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
  private val annotationPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val annotationFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
  private val placeholderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(100, 112, 130)
    textAlign = Paint.Align.CENTER
    textSize = 14f * resources.displayMetrics.scaledDensity
  }
  private val scaleDetector = android.view.ScaleGestureDetector(
    context,
    object : android.view.ScaleGestureDetector.SimpleOnScaleGestureListener() {
      override fun onScaleBegin(detector: android.view.ScaleGestureDetector): Boolean {
        scaling = true
        fling.forceFinished(true)
        return true
      }

      override fun onScale(detector: android.view.ScaleGestureDetector): Boolean {
        val previous = zoom
        val next = (previous * detector.scaleFactor).coerceIn(MIN_ZOOM, MAX_ZOOM)
        if (next == previous) return true

        val factor = next / previous
        scrollYpx = ((scrollYpx + detector.focusY) * factor - detector.focusY).coerceAtLeast(0f)
        scrollXpx = ((scrollXpx + detector.focusX - frameWidth / 2f) * factor
          - (detector.focusX - frameWidth / 2f))
        zoom = next
        clampScroll()
        refreshVisiblePages()
        return true
      }

      override fun onScaleEnd(detector: android.view.ScaleGestureDetector) {
        postDelayed({
          scaling = false
          refreshVisiblePages()
        }, SCALE_END_SETTLE_MS)
      }
    },
  )

  init {
    isFocusable = true
    isFocusableInTouchMode = true
    setBackgroundColor(Color.rgb(11, 18, 31))
    renderWorker.execute { openDocument(initialPageRequested) }
  }

  fun setErrorListener(listener: (String) -> Unit) {
    errorListener = listener
  }

  override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
    super.onSizeChanged(width, height, oldWidth, oldHeight)
    frameWidth = width
    frameHeight = height
    applyInitialPagePosition()
    refreshVisiblePages()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    canvas.drawColor(Color.rgb(11, 18, 31))
    if (!documentReady || pageSizes.isEmpty() || frameWidth <= 0 || frameHeight <= 0) {
      canvas.drawText("جارٍ فتح الملف", frameWidth / 2f, frameHeight / 2f, placeholderPaint)
      return
    }

    val scale = baseScale() * zoom
    val visibleTop = scrollYpx
    val visibleBottom = visibleTop + frameHeight
    val firstVisible = pageAt(visibleTop).coerceAtLeast(0)
    var pageIndex = firstVisible
    while (pageIndex < pageSizes.size && pageTop(pageIndex) < visibleBottom) {
      drawPage(canvas, pageIndex, scale, visibleTop, visibleBottom)
      pageIndex++
    }
  }

  fun zoomBy(factor: Float) {
    val next = (zoom * factor).coerceIn(MIN_ZOOM, MAX_ZOOM)
    if (next == zoom || frameWidth <= 0 || frameHeight <= 0) return
    val centerY = frameHeight / 2f
    val centerX = frameWidth / 2f
    val ratio = next / zoom
    scrollYpx = ((scrollYpx + centerY) * ratio - centerY).coerceAtLeast(0f)
    scrollXpx = ((scrollXpx + centerX) * ratio - centerX)
    zoom = next
    clampScroll()
    refreshVisiblePages()
  }

  private fun drawPage(canvas: Canvas, index: Int, scale: Float, visibleTop: Float, visibleBottom: Float) {
    val size = pageSizes[index]
    val left = (frameWidth - size.width * scale) / 2f - scrollXpx
    val top = pageTop(index)
    val bottom = top + size.height * scale
    if (bottom < visibleTop || top > visibleBottom) return

    val destination = RectF(left, top - scrollYpx, left + size.width * scale, bottom - scrollYpx)
    canvas.drawRect(destination, pagePaint)
    val page = cache[index]
    if (page != null) {
      // onDraw and cache replacement both run on the UI thread, so a bitmap cannot be recycled
      // while Canvas is using it.
      canvas.drawBitmap(page.bitmap, null, destination, bitmapPaint)
    } else {
      val message = if (failedRenderScales.containsKey(index)) "تعذر رسم الصفحة" else "جارٍ تجهيز الصفحة"
      canvas.drawText(message, destination.centerX(), destination.centerY(), placeholderPaint)
    }
    drawPageAnnotations(canvas, index, destination, scale)
  }

  private fun drawPageAnnotations(canvas: Canvas, pageIndex: Int, destination: RectF, scale: Float) {
    val objects = annotationsByPage[pageIndex].orEmpty()
    if (objects.isEmpty() && activeStrokePageIndex != pageIndex) return
    canvas.save()
    canvas.translate(destination.left, destination.top)
    canvas.scale(scale, scale)
    for (annotation in objects) drawStoredAnnotation(canvas, annotation)
    if (activeStrokePageIndex == pageIndex) activeStroke?.let { drawStoredAnnotation(canvas, it) }
    canvas.restore()
  }

  private fun drawStoredAnnotation(canvas: Canvas, annotation: JSONObject) {
    if (annotation.optBoolean("hidden", false)) return
    val type = annotation.optString("type")
    if (type != "pen" && type != "highlight") return
    val points = annotation.optJSONArray("points") ?: return
    if (points.length() < 2) return
    val baseWidth = annotation.optDouble("width", 1.5).toFloat().coerceAtLeast(0.1f)
    val opacity = annotation.optDouble("opacity", 1.0).toFloat().coerceIn(0f, 1f)
    val color = runCatching { Color.parseColor(annotation.optString("color", "#176d70")) }
      .getOrDefault(Color.rgb(23, 109, 112))
    val breaksArray = annotation.optJSONArray("breaks")
    val breaks = buildSet {
      if (breaksArray != null) {
        for (index in 0 until breaksArray.length()) add(breaksArray.optInt(index, -1))
      }
    }
    val widths = annotation.optJSONArray("widths")
    val path = Path()
    var previousX = Float.NaN
    var previousY = Float.NaN
    var pointIndex = 0
    while (pointIndex * 2 + 1 < points.length()) {
      val x = points.optDouble(pointIndex * 2, Double.NaN).toFloat()
      val y = points.optDouble(pointIndex * 2 + 1, Double.NaN).toFloat()
      if (!x.isFinite() || !y.isFinite()) {
        pointIndex++
        continue
      }
      if (pointIndex == 0 || pointIndex in breaks) path.moveTo(x, y) else path.lineTo(x, y)
      previousX = x
      previousY = y
      pointIndex++
    }
    if (previousX.isNaN() || previousY.isNaN()) return
    annotationPaint.color = color
    annotationPaint.alpha = (opacity * 255f).roundToInt().coerceIn(0, 255)
    annotationPaint.strokeWidth = baseWidth
    if (widths == null) {
      if (points.length() == 2) {
        annotationFillPaint.color = color
        annotationFillPaint.alpha = annotationPaint.alpha
        canvas.drawCircle(previousX, previousY, baseWidth / 2f, annotationFillPaint)
      } else {
        canvas.drawPath(path, annotationPaint)
      }
      return
    }
    for (index in 0 until points.length() / 2 - 1) {
      if (index + 1 in breaks) continue
      val x1 = points.optDouble(index * 2, Double.NaN).toFloat()
      val y1 = points.optDouble(index * 2 + 1, Double.NaN).toFloat()
      val x2 = points.optDouble((index + 1) * 2, Double.NaN).toFloat()
      val y2 = points.optDouble((index + 1) * 2 + 1, Double.NaN).toFloat()
      if (!x1.isFinite() || !y1.isFinite() || !x2.isFinite() || !y2.isFinite()) continue
      val factor = widths.optDouble(index, 1.0).toFloat().coerceIn(0.1f, 4f)
      annotationPaint.strokeWidth = baseWidth * factor
      canvas.drawLine(x1, y1, x2, y2, annotationPaint)
    }
  }

  override fun onTouchEvent(event: MotionEvent): Boolean {
    val stylusEvent = containsStylusPointer(event)
    if (!stylusEvent && activeStroke == null) scaleDetector.onTouchEvent(event)
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        fling.forceFinished(true)
        velocityTracker?.recycle()
        velocityTracker = VelocityTracker.obtain().also { it.addMovement(event) }
        lastTouchX = event.x
        lastTouchY = event.y
        scaling = false
        if (stylusEvent && !scaleDetector.isInProgress) beginStroke(event, event.actionIndex)
        return true
      }
      MotionEvent.ACTION_POINTER_DOWN -> {
        velocityTracker?.addMovement(event)
        if (activeStroke == null && isStylusPointer(event, event.actionIndex)) {
          beginStroke(event, event.actionIndex)
        }
        return true
      }
      MotionEvent.ACTION_MOVE -> {
        velocityTracker?.addMovement(event)
        if (activeStroke != null) {
          val pointerIndex = event.findPointerIndex(activeStrokePointerId)
          if (pointerIndex >= 0) {
            for (historyIndex in 0 until event.historySize) {
              appendStrokePoint(
                event.getHistoricalX(pointerIndex, historyIndex),
                event.getHistoricalY(pointerIndex, historyIndex),
              )
            }
            appendStrokePoint(event.getX(pointerIndex), event.getY(pointerIndex))
            invalidate()
          }
        } else if (!stylusEvent && event.pointerCount == 1 && !scaleDetector.isInProgress && !scaling) {
          val oldScrollY = scrollYpx
          scrollXpx += lastTouchX - event.x
          scrollYpx += lastTouchY - event.y
          clampScroll()
          updateScrollDirection(oldScrollY)
          refreshVisiblePages()
        }
        lastTouchX = event.x
        lastTouchY = event.y
        return true
      }
      MotionEvent.ACTION_POINTER_UP -> {
        velocityTracker?.addMovement(event)
        if (activeStroke != null && event.getPointerId(event.actionIndex) == activeStrokePointerId) {
          appendStrokePoint(event.getX(event.actionIndex), event.getY(event.actionIndex))
          commitStroke()
          return true
        }
        val remaining = if (event.actionIndex == 0) 1 else 0
        if (remaining < event.pointerCount) {
          lastTouchX = event.getX(remaining)
          lastTouchY = event.getY(remaining)
        }
        return true
      }
      MotionEvent.ACTION_UP -> {
        velocityTracker?.addMovement(event)
        if (activeStroke != null) {
          val pointerIndex = event.findPointerIndex(activeStrokePointerId).takeIf { it >= 0 } ?: event.actionIndex
          appendStrokePoint(event.getX(pointerIndex), event.getY(pointerIndex))
          commitStroke()
        } else if (!stylusEvent && !scaleDetector.isInProgress && !scaling) {
          velocityTracker?.computeCurrentVelocity(1000, MAX_FLING_VELOCITY)
          val velocityY = -(velocityTracker?.yVelocity ?: 0f).roundToInt()
          if (abs(velocityY) > MIN_FLING_VELOCITY) {
            fling.fling(
              0,
              scrollYpx.roundToInt(),
              0,
              velocityY,
              0,
              0,
              0,
              maxScrollY().roundToInt(),
            )
            postOnAnimation(flingFrame)
          }
        }
        velocityTracker?.recycle()
        velocityTracker = null
        refreshVisiblePages()
        return true
      }
      MotionEvent.ACTION_CANCEL -> {
        cancelStroke()
        velocityTracker?.recycle()
        velocityTracker = null
        refreshVisiblePages()
        return true
      }
    }
    return true
  }

  private fun containsStylusPointer(event: MotionEvent): Boolean =
    (0 until event.pointerCount).any { isStylusPointer(event, it) }

  private fun isStylusPointer(event: MotionEvent, pointerIndex: Int): Boolean {
    if (pointerIndex !in 0 until event.pointerCount) return false
    return event.getToolType(pointerIndex) == MotionEvent.TOOL_TYPE_STYLUS ||
      event.getToolType(pointerIndex) == MotionEvent.TOOL_TYPE_ERASER
  }

  private fun beginStroke(event: MotionEvent, pointerIndex: Int) {
    if (!documentReady || pointerIndex !in 0 until event.pointerCount || pageSizes.isEmpty()) return
    val pageIndex = pageAt(scrollYpx + event.getY(pointerIndex)).coerceIn(0, pageSizes.lastIndex)
    val points = JSONArray()
    val color = penStyle.optString("color", "#176d70")
    val width = penStyle.optDouble("width", 2.0).toFloat().coerceIn(0.1f, 64f)
    val opacity = penStyle.optDouble("opacity", 1.0).toFloat().coerceIn(0f, 1f)
    val brush = penStyle.optString("brush", "pen").takeIf { it in setOf("pen", "pencil", "highlight") } ?: "pen"
    val stroke = JSONObject()
      .put("id", UUID.randomUUID().toString())
      .put("type", if (brush == "highlight") "highlight" else "pen")
      .put("color", color)
      .put("width", width)
      .put("opacity", opacity)
      .put("brush", brush)
    penStyle.optString("brushPresetId").takeIf { it.isNotBlank() }?.let { stroke.put("brushPresetId", it) }
    stroke.put("points", points)
    activeStroke = stroke
    activeStrokePoints = points
    activeStrokePageIndex = pageIndex
    activeStrokePointerId = event.getPointerId(pointerIndex)
    appendStrokePoint(event.getX(pointerIndex), event.getY(pointerIndex))
    invalidate()
  }

  private fun appendStrokePoint(viewX: Float, viewY: Float) {
    val points = activeStrokePoints ?: return
    val pageIndex = activeStrokePageIndex
    if (pageIndex !in pageSizes.indices) return
    val size = pageSizes[pageIndex]
    val scale = baseScale() * zoom
    if (scale <= 0f) return
    val pageLeft = (frameWidth - size.width * scale) / 2f - scrollXpx
    val pageTop = pageTop(pageIndex) - scrollYpx
    val pdfX = ((viewX - pageLeft) / scale).coerceIn(0f, size.width.toFloat())
    val pdfY = ((viewY - pageTop) / scale).coerceIn(0f, size.height.toFloat())
    if (points.length() >= 2) {
      val lastX = points.optDouble(points.length() - 2, 0.0).toFloat()
      val lastY = points.optDouble(points.length() - 1, 0.0).toFloat()
      if (abs(pdfX - lastX) + abs(pdfY - lastY) < MIN_STROKE_POINT_DISTANCE) return
    }
    points.put(pdfX.toDouble()).put(pdfY.toDouble())
  }

  private fun commitStroke() {
    val stroke = activeStroke
    val points = activeStrokePoints
    val pageIndex = activeStrokePageIndex
    if (stroke != null && points != null && points.length() >= 2 && pageIndex in pageSizes.indices) {
      annotationsByPage.getOrPut(pageIndex) { mutableListOf() }.add(stroke)
      onPenStrokeCommitted(pageIndex + 1, stroke)
    }
    activeStroke = null
    activeStrokePoints = null
    activeStrokePageIndex = -1
    activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
    invalidate()
  }

  private fun cancelStroke() {
    activeStroke = null
    activeStrokePoints = null
    activeStrokePageIndex = -1
    activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
    invalidate()
  }

  private val flingFrame = object : Runnable {
    override fun run() {
      if (!fling.computeScrollOffset()) return
      val oldScrollY = scrollYpx
      scrollYpx = fling.currY.toFloat()
      clampScroll()
      updateScrollDirection(oldScrollY)
      refreshVisiblePages()
      postOnAnimation(this)
    }
  }

  /**
   * Recompute only lightweight geometry on the UI thread. The PDF renderer is never touched here.
   * Visible requests outrank neighboring prefetch requests; stale queued pages are removed.
   */
  private fun refreshVisiblePages() {
    invalidate()
    if (!documentReady || released || pageSizes.isEmpty() || frameWidth <= 0 || frameHeight <= 0) return

    val plan = buildRenderPlan()
    visiblePages.clear()
    visiblePages.addAll(plan.filter { it.priority == PRIORITY_VISIBLE }.map { it.pageIndex })
    trimCache()
    updatePageLabel()

    val desired = plan.associate { it.pageIndex to it.scale }
    synchronized(renderLock) {
      desiredScales.clear()
      desiredScales.putAll(desired)
      pendingRequests.keys.removeAll { it !in desired }

      for (request in plan) {
        val cachedScale = cache[request.pageIndex]?.scale
        if (cachedScale != null && cachedScale >= request.scale * CACHE_QUALITY_RATIO) {
          pendingRequests.remove(request.pageIndex)
          continue
        }
        val failedScale = failedRenderScales[request.pageIndex]
        if (failedScale != null && failedScale >= request.scale * CACHE_QUALITY_RATIO) {
          pendingRequests.remove(request.pageIndex)
          continue
        }
        val renderingScale = inFlightScales[request.pageIndex]
        if (renderingScale != null && renderingScale >= request.scale * CACHE_QUALITY_RATIO) {
          pendingRequests.remove(request.pageIndex)
          continue
        }
        val queued = pendingRequests[request.pageIndex]
        if (queued == null || queued.scale < request.scale * CACHE_QUALITY_RATIO ||
          queued.priority > request.priority
        ) {
          pendingRequests[request.pageIndex] = request
        } else if (queued.priority != request.priority || queued.distance != request.distance) {
          pendingRequests[request.pageIndex] = request
        }
      }

      if (pendingRequests.isNotEmpty() && !renderDrainQueued) {
        renderDrainQueued = true
        try {
          renderWorker.execute { drainRenderRequests() }
        } catch (_: Exception) {
          renderDrainQueued = false
        }
      }
    }
  }

  private fun buildRenderPlan(): List<RenderRequest> {
    val visible = mutableListOf<Int>()
    val visibleTop = scrollYpx
    val visibleBottom = visibleTop + frameHeight
    var index = pageAt(visibleTop).coerceAtLeast(0)
    while (index < pageSizes.size && pageTop(index) < visibleBottom) {
      visible.add(index)
      index++
    }
    if (visible.isEmpty()) visible.add(pageAt(visibleTop).coerceIn(0, pageSizes.lastIndex))

    val priorities = linkedMapOf<Int, Pair<Int, Int>>()
    val centerPage = visible[visible.size / 2]
    visible.forEach { pageIndex ->
      priorities[pageIndex] = PRIORITY_VISIBLE to abs(pageIndex - centerPage)
    }

    val previous = (visible.first() - 1).takeIf { it >= 0 }
    val next = index.takeIf { it < pageSizes.size }
    val neighborOrder = when {
      scrollDirection > 0 -> listOf(next, previous)
      scrollDirection < 0 -> listOf(previous, next)
      else -> listOf(next, previous)
    }
    neighborOrder.filterNotNull().forEachIndexed { distance, pageIndex ->
      if (pageIndex !in priorities) {
        priorities[pageIndex] = PRIORITY_NEIGHBOR to distance
      }
    }

    return priorities.map { (pageIndex, order) ->
      val desiredScale = effectiveBitmapScale(pageSizes[pageIndex], baseScale() * zoom)
      RenderRequest(pageIndex, desiredScale, order.first, order.second)
    }.sortedWith(
      compareBy<RenderRequest> { it.priority }
        .thenBy { it.distance }
        .thenBy { it.pageIndex },
    )
  }

  private fun drainRenderRequests() {
    while (!released) {
      val request = synchronized(renderLock) {
        val next = pendingRequests.values.minWithOrNull(
          compareBy<RenderRequest> { it.priority }
            .thenBy { it.distance }
            .thenBy { it.pageIndex },
        )
        if (next == null) {
          renderDrainQueued = false
          return
        }
        pendingRequests.remove(next.pageIndex)
        inFlightScales[next.pageIndex] = next.scale
        next
      }

      val bitmap = renderPage(request)
      if (bitmap != null) {
        val stillDesired = synchronized(renderLock) {
          desiredScales.containsKey(request.pageIndex)
        }
        if (stillDesired && !released) {
          mainHandler.post {
            clearInFlight(request)
            acceptRenderedPage(request, bitmap)
          }
        } else {
          clearInFlight(request)
          bitmap.recycle()
        }
      } else {
        clearInFlight(request)
      }
    }

    synchronized(renderLock) {
      renderDrainQueued = false
    }
  }

  private fun clearInFlight(request: RenderRequest) {
    synchronized(renderLock) {
      if (inFlightScales[request.pageIndex] == request.scale) {
        inFlightScales.remove(request.pageIndex)
      }
    }
  }

  private fun renderPage(request: RenderRequest): Bitmap? {
    if (released || !isPageDesired(request.pageIndex)) return null
    val pdf = workerRenderer ?: return null
    val size = workerPageSizes.getOrNull(request.pageIndex) ?: return null
    val scale = effectiveBitmapScale(size, request.scale)
    val width = max(1, (size.width * scale).roundToInt())
    val height = max(1, (size.height * scale).roundToInt())
    var bitmap: Bitmap? = null
    try {
      val renderedBitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      bitmap = renderedBitmap
      renderedBitmap.eraseColor(Color.WHITE)
      val page = pdf.openPage(request.pageIndex)
      try {
        page.render(renderedBitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      } finally {
        page.close()
      }
      if (released || !isPageDesired(request.pageIndex)) {
        renderedBitmap.recycle()
        return null
      }
      return renderedBitmap
    } catch (error: Exception) {
      bitmap?.recycle()
      postRenderError(request, error)
      return null
    } catch (error: OutOfMemoryError) {
      bitmap?.recycle()
      postRenderError(request, error)
      return null
    }
  }

  private fun acceptRenderedPage(request: RenderRequest, bitmap: Bitmap) {
    if (released || !isPageDesired(request.pageIndex)) {
      bitmap.recycle()
      return
    }
    val size = pageSizes.getOrNull(request.pageIndex)
    if (size == null) {
      bitmap.recycle()
      return
    }
    val resultScale = bitmap.width.toFloat() / size.width.toFloat()
    val current = cache[request.pageIndex]
    if (current != null && current.scale >= resultScale * CACHE_QUALITY_RATIO) {
      bitmap.recycle()
      refreshVisiblePages()
      return
    }

    cache[request.pageIndex] = CachedPage(bitmap, resultScale)
    bitmapBytes += bitmap.allocationByteCount
    if (current != null) {
      bitmapBytes -= current.bitmap.allocationByteCount
      // The hardware renderer may still hold the previous frame's bitmap after onDraw returns.
      // Drop our reference and let GC reclaim it after that display-list reference is released.
    }
    failedRenderScales.remove(request.pageIndex)
    trimCache()
    invalidate()
    refreshVisiblePages()
  }

  private fun postRenderError(request: RenderRequest, error: Throwable) {
    Log.e(TAG, "Failed to render PDF page ${request.pageIndex + 1}", error)
    val failedAtScale = request.scale
    mainHandler.post {
      if (released || !isPageDesired(request.pageIndex)) return@post
      val previous = failedRenderScales[request.pageIndex]
      if (previous == null || failedAtScale > previous) {
        failedRenderScales[request.pageIndex] = failedAtScale
        if (request.pageIndex in visiblePages) {
          errorListener?.invoke("تعذر رسم الصفحة ${request.pageIndex + 1} في العارض الأصلي.")
        }
      }
      invalidate()
    }
  }

  private fun isPageDesired(pageIndex: Int): Boolean = synchronized(renderLock) {
    desiredScales.containsKey(pageIndex)
  }

  private fun trimCache() {
    while (cache.size > MAX_CACHED_PAGES || bitmapBytes > MAX_BITMAP_CACHE_BYTES) {
      // Never evict a page the current render plan still wants: it would be requested again at once,
      // and large landscape pages would then re-render forever.
      val candidate = cache.entries.firstOrNull {
        it.key !in visiblePages && !isPageDesired(it.key)
      } ?: return
      cache.remove(candidate.key)
      bitmapBytes -= candidate.value.bitmap.allocationByteCount
      // Do not recycle cached bitmaps here: a submitted hardware frame may still reference them.
    }
  }

  private fun openDocument(requestedPage: Int) {
    try {
      val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
      val pdf = try {
        PdfRenderer(descriptor)
      } catch (error: Exception) {
        descriptor.close()
        throw error
      }
      val sizes = ArrayList<PageSize>(pdf.pageCount)
      val prefixHeights = ArrayList<Float>(pdf.pageCount)
      var accumulatedHeight = 0f
      try {
        for (index in 0 until pdf.pageCount) {
          if (released) break
          val page = pdf.openPage(index)
          val size = try {
            PageSize(page.width, page.height)
          } finally {
            page.close()
          }
          sizes.add(size)
          accumulatedHeight += size.height
          prefixHeights.add(accumulatedHeight)
        }
      } catch (error: Exception) {
        pdf.close()
        descriptor.close()
        throw error
      }

      if (released || sizes.isEmpty()) {
        pdf.close()
        descriptor.close()
        return
      }
      workerDescriptor = descriptor
      workerRenderer = pdf
      workerPageSizes = sizes
      mainHandler.post {
        if (released) return@post
        pageSizes.clear()
        pageSizes.addAll(sizes)
        widestPageWidth = pageSizes.maxOfOrNull { it.width }?.toFloat() ?: 1f
        prefixPageHeights.clear()
        prefixPageHeights.addAll(prefixHeights)
        documentReady = true
        activePage = requestedPage.coerceIn(1, pageSizes.size)
        applyInitialPagePosition()
        onPageChanged(activePage, pageSizes.size)
        refreshVisiblePages()
      }
    } catch (_: Exception) {
      mainHandler.post {
        if (!released) errorListener?.invoke("تعذر قراءة PDF في العارض الأصلي. قد يكون محميًا أو غير مدعوم.")
      }
    }
  }

  private fun applyInitialPagePosition() {
    if (initialPositionApplied || !documentReady || frameWidth <= 0 || frameHeight <= 0) return
    scrollYpx = pageTop(initialPageRequested.coerceIn(1, pageSizes.size) - 1).coerceAtLeast(0f)
    initialPositionApplied = true
    clampScroll()
  }

  private fun updateScrollDirection(oldScrollY: Float) {
    val delta = scrollYpx - oldScrollY
    if (abs(delta) > 0.5f) scrollDirection = if (delta > 0f) 1 else -1
  }

  private fun updatePageLabel() {
    if (pageSizes.isEmpty()) return
    val current = pageAt(scrollYpx + frameHeight / 2f).coerceIn(0, pageSizes.lastIndex) + 1
    if (current != activePage) {
      activePage = current
      onPageChanged(current, pageSizes.size)
    }
  }

  private fun baseScale(): Float {
    return ((frameWidth - dp(PAGE_HORIZONTAL_INSET_DP)).coerceAtLeast(1) / widestPageWidth)
      .coerceAtLeast(0.01f)
  }

  private fun pageTop(index: Int): Float {
    if (index <= 0) return 0f
    return (prefixPageHeights.getOrNull(index - 1) ?: 0f) * baseScale() * zoom +
      dp(PAGE_GAP_DP) * index
  }

  private fun pageAt(contentY: Float): Int {
    var low = 0
    var high = pageSizes.lastIndex.coerceAtLeast(0)
    while (low < high) {
      val middle = (low + high + 1) / 2
      if (pageTop(middle) <= contentY) low = middle else high = middle - 1
    }
    return low
  }

  private fun totalHeight(): Float {
    val points = prefixPageHeights.lastOrNull() ?: 0f
    val gaps = (pageSizes.size - 1).coerceAtLeast(0)
    return points * baseScale() * zoom + dp(PAGE_GAP_DP) * gaps
  }

  private fun maxScrollY(): Float = (totalHeight() - frameHeight).coerceAtLeast(0f)

  private fun maxHorizontalOffset(): Float {
    val totalWidth = widestPageWidth * baseScale() * zoom
    return ((totalWidth - frameWidth).coerceAtLeast(0f) / 2f)
  }

  private fun clampScroll() {
    scrollYpx = scrollYpx.coerceIn(0f, maxScrollY())
    val horizontalLimit = maxHorizontalOffset()
    scrollXpx = scrollXpx.coerceIn(-horizontalLimit, horizontalLimit)
  }

  private fun effectiveBitmapScale(size: PageSize, requestedScale: Float): Float {
    val maxSideScale = MAX_BITMAP_SIDE / max(size.width, size.height).toFloat()
    val maxAreaScale = kotlin.math.sqrt(
      MAX_BITMAP_PIXELS / (size.width.toDouble() * size.height),
    ).toFloat()
    return min(requestedScale, min(maxSideScale, maxAreaScale)).coerceAtLeast(MIN_BITMAP_SCALE)
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

  fun release() {
    if (released) return
    released = true
    cancelStroke()
    fling.forceFinished(true)
    removeCallbacks(flingFrame)
    velocityTracker?.recycle()
    velocityTracker = null
    synchronized(renderLock) {
      pendingRequests.clear()
      desiredScales.clear()
    }
    // Leave cached bitmaps to GC; Android's render thread may still reference the last submitted frame.
    cache.clear()
    failedRenderScales.clear()
    visiblePages.clear()
    bitmapBytes = 0L
    renderWorker.execute { closeWorkerDocument() }
    renderWorker.shutdown()
  }

  private fun closeWorkerDocument() {
    runCatching { workerRenderer?.close() }
    workerRenderer = null
    runCatching { workerDescriptor?.close() }
    workerDescriptor = null
    workerPageSizes = emptyList()
  }

  companion object {
    private const val TAG = "NativePdfReader"
    private const val MIN_ZOOM = 0.6f
    private const val MAX_ZOOM = 5f
    private const val MIN_BITMAP_SCALE = 0.05f
    private const val PAGE_GAP_DP = 10
    private const val PAGE_HORIZONTAL_INSET_DP = 24
    private const val MAX_CACHED_PAGES = 6
    private const val MAX_BITMAP_CACHE_BYTES = 96L * 1024L * 1024L
    private const val MAX_BITMAP_PIXELS = 12_000_000
    private const val MAX_BITMAP_SIDE = 8192
    private const val CACHE_QUALITY_RATIO = 0.88f
    private const val PRIORITY_VISIBLE = 0
    private const val PRIORITY_NEIGHBOR = 1
    private const val MIN_FLING_VELOCITY = 90
    private const val MAX_FLING_VELOCITY = 16_000f
    private const val SCALE_END_SETTLE_MS = 80L
    private const val MIN_STROKE_POINT_DISTANCE = 0.15f
  }
}
