package com.abuelwafa.studio

import android.app.AlertDialog
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.pdf.PdfRenderer
import android.util.Base64
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.ParcelFileDescriptor
import android.util.Log
import android.text.InputType
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.WindowManager
import android.widget.EditText
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.OverScroller
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.ByteArrayOutputStream
import java.util.ArrayDeque
import java.util.LinkedHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.UUID
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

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
  private val onAnnotationOperationCommitted: (pageNumber: Int, kind: String, objectId: String, annotation: JSONObject?) -> Unit,
  private val onTextRequested: (pageNumber: Int, x: Float, y: Float) -> Unit,
  private val onQuestionRequested: (pageNumber: Int, x: Float, y: Float) -> Unit,
  private val onSelectionChanged: (pageNumber: Int, objectId: String?) -> Unit = { _, _ -> },
  private val onSelectionIdsChanged: (pageNumber: Int, objectIds: List<String>) -> Unit = { _, _ -> },
  private val sourceReferencePdfFile: File? = null,
  private val onPageChanged: (page: Int, count: Int) -> Unit,
) : View(context) {
  private data class PagePoint(val x: Float, val y: Float)
  private data class AnnotationEdit(
    val pageIndex: Int,
    val objectId: String,
    val before: JSONObject?,
    val after: JSONObject?,
    val batchChanges: List<NativeAnnotationValueChange>? = null,
    val beforeOrder: List<String>? = null,
    val afterOrder: List<String>? = null,
  )
  private data class EraserPageSnapshot(
    val originalOrder: List<String>,
    val changed: MutableMap<String, JSONObject> = mutableMapOf(),
  )
  private data class PageSize(val width: Int, val height: Int)
  private data class ViewportPageAnchor(
    val pageIndex: Int,
    val point: PagePoint,
    val viewportX: Float,
    val viewportY: Float,
  )
  private data class MiniWhiteboardPlacementGesture(
    val pageIndex: Int,
    val pointerId: Int,
    val startX: Float,
    val startY: Float,
  )
  private data class MiniWhiteboardPlacementPreview(
    val start: PagePoint,
    val end: PagePoint,
  )
  private data class BookPageTurnGesture(
    val pointerId: Int,
    val startX: Float,
    val startY: Float,
    val startedAt: Long,
  )
  private data class BookPageTurnAnimation(
    val fromPageIndex: Int,
    val toPageIndex: Int,
    val pageDelta: Int,
    val startedAt: Long,
  )
  private data class CachedPage(val bitmap: Bitmap, val scale: Float)
  private data class MiniMapLayout(
    val pageIndex: Int,
    val panelRect: RectF,
    val toggleRect: RectF,
    val mapRect: RectF,
    val transform: NativePdfPageTransform,
    val frameWidth: Int,
    val frameHeight: Int,
    val pageWidth: Int,
    val pageHeight: Int,
    val rotation: Float,
  )
  private data class CoverRevealDrag(
    val pageIndex: Int,
    val objectId: String,
    val pointerId: Int,
    val startY: Float,
    val startViewX: Float,
    val startViewY: Float,
    val startProgress: Float,
    val coverHeight: Float,
    val toggleEyeOnTap: Boolean,
    val original: JSONObject,
  )
  private data class RenderRequest(
    val pageIndex: Int,
    val scale: Float,
    val priority: Int,
    val distance: Int,
  )
  private data class SourceReferenceRequest(
    val boardPageIndex: Int,
    val sourcePageIndex: Int,
    val scale: Float,
    val distance: Int,
  )
  private data class GeometryGuideGesture(
    val kind: String,
    val tool: String,
    val pointerId: Int,
    val pageIndex: Int,
    val start: PagePoint,
    val startX: Float,
    val startY: Float,
    val startAngle: Float,
    val startLength: Float,
    val originalGuideJson: String,
    var current: PagePoint,
    var lastAngle: Double = 0.0,
    var sweep: Double = 0.0,
    var points: List<Float> = emptyList(),
    var compassStartAngle: Double = 0.0,
  )
  private data class PageSelectionGesture(
    val mode: String,
    val shape: String,
    val pointerId: Int,
    val pageIndex: Int,
    val pageWidth: Int,
    val pageHeight: Int,
    val start: PagePoint,
    val startViewX: Float,
    val startViewY: Float,
    var currentViewX: Float,
    var currentViewY: Float,
    val points: MutableList<Float>,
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
  private var miniWhiteboardSpecs = parseMiniWhiteboardSpecs(penStyle.optJSONArray("miniWhiteboards"))
  private var miniWhiteboardLayoutListener: ((List<NativeMiniWhiteboardScreenBounds>) -> Unit)? = null
  private val persistedAnnotations = mutableMapOf<String, JSONObject>()
  private val undoHistory = ArrayDeque<AnnotationEdit>()
  private val redoHistory = ArrayDeque<AnnotationEdit>()
  private val eraserOriginalsByPage = mutableMapOf<Int, EraserPageSnapshot>()
  private var historyBytes = 0L
  private var defaultPageRotation = normalizeNativePdfRotation(penStyle.optDouble("pageRotation", 0.0).toFloat())
  private var pageRotationOverrides = penStyle.optJSONObject("rotationByPage")
    ?.let { JSONObject(it.toString()) } ?: JSONObject()
  private var activeShapeStyle = penStyle.optJSONObject("shapeStyle")?.let { JSONObject(it.toString()) } ?: JSONObject()
  private var highlightBehindInk = penStyle.optBoolean("highlightBehindInk", false)
  private val annotationBitmapCache = LinkedHashMap<String, Bitmap>(4, 0.75f, true)
  private val annotationBitmapRequests = mutableSetOf<String>()
  private val annotationAssetFiles = mutableMapOf<String, File>()
  private var annotationBitmapBytes = 0L
  private var pageBitmapCacheBudgetBytes = DEFAULT_PAGE_BITMAP_CACHE_BYTES
  private var annotationBitmapCacheBudgetBytes = DEFAULT_ANNOTATION_BITMAP_CACHE_BYTES
  private val annotationRenderer = NativePdfAnnotationRenderer(::annotationBitmapFor)
  private var activeStroke: JSONObject? = null
  private var activeStrokePoints: JSONArray? = null
  private var activeStrokePageIndex = -1
  private var activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
  private var activeTool = runCatching { JSONObject(penStyleJson).optString("tool", "pen") }.getOrDefault("pen")
  private var activeGestureTool = activeTool
  private var activeBrush = runCatching { JSONObject(penStyleJson).optString("brush", "pen") }.getOrDefault("pen")
  private var eraserMode = penStyle.optString("eraserMode", "stroke")
    .takeIf { it in setOf("stroke", "area", "object") } ?: "stroke"
  private var eraserSensitivity = penStyle.optInt("eraserSensitivity", 100).coerceIn(0, 200)
  private var eraserOnlyHighlighter = penStyle.optBoolean("eraserOnlyHighlighter", false)
  private var eraserPressureEnabled = penStyle.optBoolean("eraserPressureEnabled", false)
  private var eraserLastRadius = 0f
  private var activeColor = runCatching { JSONObject(penStyleJson).optString("color", "#176d70") }.getOrDefault("#176d70")
  private var activeWidth = runCatching { JSONObject(penStyleJson).optDouble("width", 2.0).toFloat() }.getOrDefault(2f)
  private var activeOpacity = penStyle.optDouble("opacity", 1.0).toFloat().coerceIn(0f, 1f)
  private var pressureModeEnabled = penStyle.optBoolean("pressureModeEnabled", false)
  private var pressureSensitivity = penStyle.optInt("pressureSensitivity", 100).coerceIn(0, 200)
  private var activeBrushPresetId = penStyle.optString("brushPresetId").take(100)
  private var activeSmoothing = penStyle.optInt("smoothing", 0).coerceIn(0, 100)
  private var activeStabilizer = penStyle.optString("stabilizer", "low")
    .takeIf { it in setOf("low", "medium", "high") } ?: "low"
  private var activeSpeedPreset = penStyle.optString("speedPreset", "fast")
    .takeIf { it in setOf("fast", "balanced", "precise") } ?: "fast"
  private var activeLowLatency = penStyle.optBoolean("lowLatency", true)
  private var activeHandwritingEnhancement = penStyle.optBoolean("handwritingEnhancement", false)
  private var smartShapesEnabled = penStyle.optBoolean("smartShapesEnabled", true)
  private var smartShapeHoldDelayMs = penStyle.optInt("smartShapeHoldDelayMs", 500).coerceIn(0, 2000)
  private var smartShapeSensitivity = penStyle.optString("smartShapeSensitivity", "balanced")
    .takeIf { it in setOf("conservative", "balanced", "sensitive") } ?: "balanced"
  private var activeStrokeLastMovementUptime = 0L
  private var activeSmartShapeHoldAnchor: PagePoint? = null
  private var activeSmartShapeLastRawPoint: PagePoint? = null
  private var activeSmartShapePreview: JSONObject? = null
  private var lastSmartShapeRestore: NativePdfSmartShapeRestore? = null
  private var smartShapeRestoreExpiryTask: Runnable? = null
  private var smartShapeSelectionReturnStyle: NativePdfSmartShapeInkStyle? = null
  var onSmartShapeRestoreAvailabilityChanged: ((Boolean) -> Unit)? = null
  var onActiveToolChanged: ((String, NativePdfSmartShapeInkStyle?) -> Unit)? = null
  private var smartShapeRecognitionTask: Runnable? = null
  private var activeStrokePressureEnabled = false
  private var activeStrokePressureSensitivity = 100
  private var activeStrokeSmoothing = 0
  private var activeStrokeStabilizer = "low"
  private var activeStrokeSpeedPreset = "fast"
  private var activeStrokeLowLatency = true
  private var activeStrokeHandwritingEnhancement = false
  private var activeStrokeWidths: JSONArray? = null
  private var activeStrokeNibRotations: JSONArray? = null
  private var activeStrokeTilts: JSONArray? = null
  private var activeStrokePressureMin = Float.POSITIVE_INFINITY
  private var activeStrokePressureMax = Float.NEGATIVE_INFINITY
  private var activeShapeStart: PagePoint? = null
  private var activeShapeCurrent: PagePoint? = null
  private var activeShapePageIndex = -1
  private var activeShapeDraft: JSONObject? = null
  private var selectedAnnotationId: String? = null
  private var selectedAnnotationPage = -1
  private val selectedAnnotationIds = linkedSetOf<String>()
  private var lastTextTapId: String? = null
  private var lastTextTapTime = 0L
  private var activeSelectionLassoPage = -1
  private val activeSelectionLasso = mutableListOf<PagePoint>()
  private var coverRevealDrag: CoverRevealDrag? = null
  private var geometryGuide: JSONObject? = null
  private var geometryInputMode = "scroll"
  private var geometryAllowTouch = false
  private var geometryGuideGesture: GeometryGuideGesture? = null
  private var geometryGuideListener: ((String) -> Unit)? = null
  private var geometryGuideGestureConsumed = false
  private var pageSelectionMode = "none"
  private var pageSelectionShape = "rectangle"
  private var pageSelectionAllowTouch = false
  private var pageSelectionGesture: PageSelectionGesture? = null
  private var pageSelectionGestureConsumed = false
  private var pageSelectionListener: ((Int, String, List<Float>, Int, Int) -> Unit)? = null
  private var movingAnnotationId: String? = null
  private var movingAnnotationStart: PagePoint? = null
  private var movingAnnotationLast: PagePoint? = null
  private var movingAnnotationOriginal: JSONObject? = null
  private var movingAnnotationIds = emptySet<String>()
  private var movingAnnotationOriginals = emptyMap<String, JSONObject>()
  private var movingAnnotationStartBounds: RectF? = null
  private var resizingAnnotationHandle: String? = null
  private var eraserLastPoint: PagePoint? = null
  private var eraserLastPageIndex = -1
  private val cache = LinkedHashMap<Int, CachedPage>(6, 0.75f, true)
  private val sourceReferenceCache = LinkedHashMap<Int, CachedPage>(8, 0.75f, true)
  private val sourceReferencePageSizes = mutableMapOf<Int, PageSize>()
  private val sourcePageByBoardPage = mutableMapOf<Int, Int>()
  private val sourceReferenceLock = Any()
  private val desiredSourceReferenceRequests = mutableMapOf<Int, SourceReferenceRequest>()
  private val pendingSourceReferenceRequests = mutableMapOf<Int, SourceReferenceRequest>()
  private val inFlightSourceReferenceRequests = mutableMapOf<Int, SourceReferenceRequest>()
  private var sourceReferenceDrainQueued = false
  private var sourceReferenceBitmapBytes = 0L
  private var sourceReferenceOverlayEnabled = penStyle.optBoolean("sourcePageOverlay", false)
  private val visiblePages = mutableSetOf<Int>()
  private val failedRenderScales = mutableMapOf<Int, Float>()
  private val renderRetryAttempts = mutableMapOf<Int, Int>()
  private var bitmapBytes = 0L
  private var documentReady = false
  private var initialPositionApplied = false
  private var zoomEnabled = true
  private var zoomSettledListener: ((Float) -> Unit)? = null
  private var viewportStateListener: ((Int, Int, Int, Float, Float) -> Unit)? = null
  private var pageGeometryListener: ((List<Pair<Int, Int>>) -> Unit)? = null
  private var widestPageWidth = 1f
  private var errorListener: ((String) -> Unit)? = null

  // PdfRenderer, its descriptors, and worker page sizes are only accessed by renderWorker.
  private var workerRenderer: PdfRenderer? = null
  private var workerDescriptor: ParcelFileDescriptor? = null
  private var workerPageSizes: List<PageSize> = emptyList()
  private var workerSourceReferenceRenderer: PdfRenderer? = null
  private var workerSourceReferenceDescriptor: ParcelFileDescriptor? = null
  private var workerSourceReferencePageSizes: Map<Int, PageSize> = emptyMap()
  @Volatile private var sourceReferenceDocumentLoadAttempted = false

  @Volatile private var released = false
  private val initialPageRequested = initialPage.coerceAtLeast(1)
  private val initialAnchorPageRequested = penStyle.optInt("anchorPage", initialPageRequested).coerceAtLeast(1)
  private val initialAnchorOffset = penStyle.optDouble("anchorOffset", 0.0).toFloat().coerceIn(0f, 1f)
  private var activePage = initialPageRequested
  private var scrollXpx = 0f
  private var scrollYpx = 0f
  private var zoom = penStyle.optDouble("zoom", 1.0).toFloat().coerceIn(MIN_ZOOM, MAX_ZOOM)
  private var fitMode = penStyle.optString("fitMode", "width")
    .takeIf { it in setOf("width", "page", "fill", "stretch", "custom") } ?: "width"
  private var fitReferencePage = penStyle.optInt("fitPageNumber", initialPageRequested).coerceAtLeast(1)
  private var bookMode = penStyle.optBoolean("bookMode", false)
  private var bookPageTurnGesture: BookPageTurnGesture? = null
  private var bookPageTurnAnimation: BookPageTurnAnimation? = null
  private var bookModeRestoreAnchor: Pair<Int, Float>? = null
  private var frameWidth = 0
  private var frameHeight = 0
  private var miniMapExpanded = false
  private var miniMapPointerId = MotionEvent.INVALID_POINTER_ID
  private var miniMapPageIndex = -1
  private var miniMapGestureConsumed = false
  private var miniMapGestureLayout: MiniMapLayout? = null
  private var cachedMiniMapLayout: MiniMapLayout? = null
  private var miniWhiteboardFingerPassthrough = false
  private var miniWhiteboardResizeHandleHeightPx = 0
  private var miniWhiteboardPlacementActive = false
  private var miniWhiteboardPlacementGesture: MiniWhiteboardPlacementGesture? = null
  private var miniWhiteboardPlacementPreview: MiniWhiteboardPlacementPreview? = null
  private var lastMiniWhiteboardBounds: List<NativeMiniWhiteboardScreenBounds> = emptyList()
  var onMiniWhiteboardPlacement: ((Int, Float, Float, Float) -> Unit)? = null
  private var lastTouchX = 0f
  private var lastTouchY = 0f
  private var scrollDirection = 0
  private var scaling = false
  private var velocityTracker: VelocityTracker? = null
  private val viewportStateSettler = Runnable {
    if (!released && documentReady && pageSizes.isNotEmpty()) {
      currentViewportAnchor()?.let { (anchorPage, anchorOffset) ->
        viewportStateListener?.invoke(activePage, pageSizes.size, anchorPage, anchorOffset, zoom)
      }
    }
  }

  private val fling = OverScroller(context)
  private val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val sourceReferencePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
    alpha = SOURCE_REFERENCE_ALPHA
  }
  private val pagePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
  private val miniMapPanelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.argb(244, 11, 18, 31)
  }
  private val miniMapPanelBorderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(40, 190, 178)
    style = Paint.Style.STROKE
    strokeWidth = 1.4f
  }
  private val miniMapTogglePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.argb(248, 17, 28, 43)
  }
  private val miniMapToggleBorderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(232, 195, 91)
    style = Paint.Style.STROKE
    strokeWidth = 1.6f
  }
  private val miniMapTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(232, 238, 246)
    textAlign = Paint.Align.CENTER
    typeface = android.graphics.Typeface.DEFAULT_BOLD
  }
  private val miniMapViewportFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.argb(76, 40, 190, 178)
    style = Paint.Style.FILL
  }
  private val miniMapViewportStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(232, 195, 91)
    style = Paint.Style.STROKE
    strokeWidth = 1.8f
  }
  private val miniWhiteboardPlacementFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.argb(44, 28, 145, 140)
    style = Paint.Style.FILL
  }
  private val miniWhiteboardPlacementStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(28, 145, 140)
    style = Paint.Style.STROKE
    strokeWidth = dp(2).toFloat()
    pathEffect = android.graphics.DashPathEffect(floatArrayOf(dp(7).toFloat(), dp(5).toFloat()), 0f)
  }
  private val miniWhiteboardPlacementAnchorPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(230, 190, 90)
    strokeWidth = dp(2).toFloat()
  }
  private val selectionPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(232, 195, 91)
    style = Paint.Style.STROKE
    strokeWidth = 1.5f
    pathEffect = android.graphics.DashPathEffect(floatArrayOf(6f, 4f), 0f)
  }
  private val selectionLassoPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(40, 190, 178)
    style = Paint.Style.STROKE
    strokeWidth = 2f
    pathEffect = android.graphics.DashPathEffect(floatArrayOf(7f, 4f), 0f)
  }
  private val geometryRotationLabelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(15, 110, 115)
    textAlign = Paint.Align.CENTER
    typeface = android.graphics.Typeface.DEFAULT_BOLD
  }
  private val coverHandleFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(244, 15, 24, 38) }
  private val coverHandleBorderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(232, 195, 91)
    style = Paint.Style.STROKE
    strokeWidth = 1.8f
  }
  private val coverHandleGripPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(215, 221, 232)
    strokeWidth = 1.6f
    strokeCap = Paint.Cap.ROUND
  }
  private val geometryFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
  private val geometryStrokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val geometryTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    textAlign = Paint.Align.CENTER
    typeface = android.graphics.Typeface.DEFAULT
  }
  private val pageSelectionFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
  private val pageSelectionBorderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val selectionHandleFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(11, 18, 31)
    style = Paint.Style.FILL
  }
  private val placeholderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(100, 112, 130)
    textAlign = Paint.Align.CENTER
    textSize = 14f * resources.displayMetrics.scaledDensity
  }
  private val scaleDetector = android.view.ScaleGestureDetector(
    context,
    object : android.view.ScaleGestureDetector.SimpleOnScaleGestureListener() {
      override fun onScaleBegin(detector: android.view.ScaleGestureDetector): Boolean {
        if (!zoomEnabled) return false
        scaling = true
        fling.forceFinished(true)
        return true
      }

      override fun onScale(detector: android.view.ScaleGestureDetector): Boolean {
        if (!zoomEnabled) return true
        val previous = zoom
        val next = (previous * detector.scaleFactor).coerceIn(MIN_ZOOM, MAX_ZOOM)
        if (next == previous) return true

        val anchor = captureViewportPageAnchor(detector.focusX, detector.focusY)
        zoom = next
        restoreViewportPageAnchor(anchor)
        refreshVisiblePages()
        return true
      }

      override fun onScaleEnd(detector: android.view.ScaleGestureDetector) {
        postDelayed({
          if (released) return@postDelayed
          scaling = false
          refreshVisiblePages()
          zoomSettledListener?.invoke(zoom)
        }, SCALE_END_SETTLE_MS)
      }
    },
  )

  init {
    isFocusable = true
    isFocusableInTouchMode = true
    setBackgroundColor(Color.rgb(11, 18, 31))
    initialAnnotations.forEach { (pageIndex, objects) ->
      objects.forEach { annotation ->
        persistedAnnotations[annotationKey(pageIndex, annotation.optString("id"))] = JSONObject(annotation.toString())
      }
    }
    renderWorker.execute { openDocument(initialPageRequested) }
  }

  fun setErrorListener(listener: (String) -> Unit) {
    errorListener = listener
  }

  fun setZoomEnabled(enabled: Boolean) {
    zoomEnabled = enabled
    if (!enabled && scaling) {
      scaling = false
      refreshVisiblePages()
    }
  }

  fun setZoomSettledListener(listener: (Float) -> Unit) {
    zoomSettledListener = listener
  }

  fun setViewportStateListener(listener: (Int, Int, Int, Float, Float) -> Unit) {
    viewportStateListener = listener
  }

  fun setPageGeometryListener(listener: ((List<Pair<Int, Int>>) -> Unit)?) {
    pageGeometryListener = listener
    if (documentReady) pageGeometryListener?.invoke(pageSizes.map { it.width to it.height })
  }

  fun setMiniWhiteboardLayoutListener(listener: ((List<NativeMiniWhiteboardScreenBounds>) -> Unit)?) {
    miniWhiteboardLayoutListener = listener
    lastMiniWhiteboardBounds = emptyList()
    dispatchMiniWhiteboardLayout()
  }

  fun setMiniWhiteboardTouchMode(fingerPassthrough: Boolean, resizeHandleHeightPx: Int) {
    miniWhiteboardFingerPassthrough = fingerPassthrough
    miniWhiteboardResizeHandleHeightPx = resizeHandleHeightPx.coerceAtLeast(0)
  }

  fun setMiniWhiteboardPlacementMode(active: Boolean) {
    miniWhiteboardPlacementActive = active
    miniWhiteboardPlacementGesture = null
    miniWhiteboardPlacementPreview = null
    invalidate()
  }

  fun setMiniWhiteboardHeight(extensionId: String, height: Float): Boolean {
    if (!height.isFinite() || extensionId.isBlank()) return false
    val index = miniWhiteboardSpecs.indexOfFirst { it.id == extensionId }
    if (index < 0) return false
    val anchor = if (documentReady && pageSizes.isNotEmpty() && frameWidth > 0 && frameHeight > 0) {
      captureViewportPageAnchor(frameWidth / 2f, frameHeight / 2f)
    } else null
    val current = miniWhiteboardSpecs[index]
    miniWhiteboardSpecs = miniWhiteboardSpecs.toMutableList().apply {
      this[index] = current.copy(height = height.coerceIn(24f, 4096f), collapsed = false)
    }
    rebuildDisplayPageGeometry()
    restoreViewportPageAnchor(anchor)
    clampScroll()
    dispatchMiniWhiteboardLayout()
    invalidate()
    return true
  }

  fun setMiniWhiteboardCollapsed(extensionId: String, collapsed: Boolean): Boolean {
    val index = miniWhiteboardSpecs.indexOfFirst { it.id == extensionId }
    if (index < 0) return false
    val current = miniWhiteboardSpecs[index]
    if (current.collapsed == collapsed) return true
    val anchor = if (documentReady && pageSizes.isNotEmpty() && frameWidth > 0 && frameHeight > 0) {
      captureViewportPageAnchor(frameWidth / 2f, frameHeight / 2f)
    } else null
    miniWhiteboardSpecs = miniWhiteboardSpecs.toMutableList().apply {
      this[index] = current.copy(collapsed = collapsed)
    }
    rebuildDisplayPageGeometry()
    restoreViewportPageAnchor(anchor)
    clampScroll()
    refreshVisiblePages()
    dispatchMiniWhiteboardLayout()
    invalidate()
    return true
  }

  fun pageSize(pageNumber: Int): Pair<Int, Int>? {
    val size = pageSizes.getOrNull(pageNumber - 1) ?: return null
    return size.width to size.height
  }

  fun pageAnnotations(pageNumber: Int): List<JSONObject> =
    annotationsByPage[pageNumber - 1].orEmpty().map { JSONObject(it.toString()) }

  fun pageRotationForExport(pageNumber: Int): Float {
    require(pageNumber in 1..pageSizes.size) { "Page number is outside the PDF." }
    return pageRotation(pageNumber - 1)
  }

  fun annotationAssetFilesForExport(): Map<String, File> = annotationAssetFiles.toMap()

  fun setMiniWhiteboards(serialized: String): Boolean {
    if (serialized.length > MAX_MINI_WHITEBOARD_JSON_CHARS) return false
    val parsed = runCatching { JSONArray(serialized) }.getOrNull() ?: return false
    if (parsed.length() > MAX_MINI_WHITEBOARDS) return false
    val next = parseMiniWhiteboardSpecs(parsed)
    if (next.size != parsed.length()) return false
    val anchor = if (documentReady && pageSizes.isNotEmpty() && frameWidth > 0 && frameHeight > 0) {
      captureViewportPageAnchor(frameWidth / 2f, frameHeight / 2f)
    } else null
    miniWhiteboardSpecs = next
    rebuildDisplayPageGeometry()
    restoreViewportPageAnchor(anchor)
    clampScroll()
    refreshVisiblePages()
    lastMiniWhiteboardBounds = emptyList()
    dispatchMiniWhiteboardLayout()
    invalidate()
    return true
  }

  fun setGeometryGuideListener(listener: (String) -> Unit) {
    geometryGuideListener = listener
  }

  fun setPageSelectionListener(listener: (Int, String, List<Float>, Int, Int) -> Unit) {
    pageSelectionListener = listener
  }

  fun flushViewportState() {
    removeCallbacks(viewportStateSettler)
    viewportStateSettler.run()
  }

  fun currentViewportAnchor(): Pair<Int, Float>? {
    if (!documentReady || pageSizes.isEmpty()) return null
    if (bookMode) return activePage.coerceIn(1, pageSizes.size) to 0f
    val pageIndex = pageAt(scrollYpx).coerceIn(0, pageSizes.lastIndex)
    val pageHeight = displayPageBounds(pageIndex).height * baseScaleY() * zoom
    val offset = if (pageHeight <= 0f) 0f else ((scrollYpx - pageTop(pageIndex)) / pageHeight).coerceIn(0f, 1f)
    return (pageIndex + 1) to offset
  }

  override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
    super.onSizeChanged(width, height, oldWidth, oldHeight)
    val anchor = if (documentReady && oldWidth > 0 && oldHeight > 0) {
      captureViewportPageAnchor(oldWidth / 2f, oldHeight / 2f)
    } else {
      null
    }
    frameWidth = width
    frameHeight = height
    if (anchor != null) restoreViewportPageAnchor(anchor) else applyInitialPagePosition()
    refreshVisiblePages()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    canvas.drawColor(Color.rgb(11, 18, 31))
    if (!documentReady || pageSizes.isEmpty() || frameWidth <= 0 || frameHeight <= 0) {
      canvas.drawText("جارٍ فتح الملف", frameWidth / 2f, frameHeight / 2f, placeholderPaint)
      return
    }

    val scaleX = baseScaleX() * zoom
    val scaleY = baseScaleY() * zoom
    val visibleTop = scrollYpx
    val visibleBottom = visibleTop + frameHeight
    if (bookMode) {
      val turn = bookPageTurnAnimation
      if (turn == null) {
        drawPage(canvas, activePage - 1, scaleX, scaleY, Float.NEGATIVE_INFINITY, Float.POSITIVE_INFINITY)
      } else {
        val progress = ((SystemClock.uptimeMillis() - turn.startedAt).toFloat()
          / BOOK_PAGE_TURN_DURATION_MS.toFloat()).coerceIn(0f, 1f)
        val offsets = nativePdfBookTurnOffsets(progress, frameWidth.toFloat(), turn.pageDelta)
        if (offsets != null) {
          drawPage(
            canvas,
            turn.toPageIndex,
            scaleX,
            scaleY,
            Float.NEGATIVE_INFINITY,
            Float.POSITIVE_INFINITY,
            offsets.incomingX,
          )
          drawPage(
            canvas,
            turn.fromPageIndex,
            scaleX,
            scaleY,
            Float.NEGATIVE_INFINITY,
            Float.POSITIVE_INFINITY,
            offsets.outgoingX,
          )
        } else {
          drawPage(canvas, activePage - 1, scaleX, scaleY, Float.NEGATIVE_INFINITY, Float.POSITIVE_INFINITY)
        }
      }
      drawMiniMap(canvas)
      drawMiniWhiteboardPlacementPreview(canvas)
      dispatchMiniWhiteboardLayout()
      return
    }
    val firstVisible = pageAt(visibleTop).coerceAtLeast(0)
    var pageIndex = firstVisible
    while (pageIndex < pageSizes.size && pageTop(pageIndex) < visibleBottom) {
      drawPage(canvas, pageIndex, scaleX, scaleY, visibleTop, visibleBottom)
      pageIndex++
    }
    drawMiniMap(canvas)
    drawMiniWhiteboardPlacementPreview(canvas)
    dispatchMiniWhiteboardLayout()
  }

  private fun drawMiniWhiteboardPlacementPreview(canvas: Canvas) {
    val gesture = miniWhiteboardPlacementGesture ?: return
    val preview = miniWhiteboardPlacementPreview ?: return
    if (gesture.pageIndex !in pageSizes.indices) return
    val index = gesture.pageIndex
    val transform = pageTransform(index, baseScaleX() * zoom, baseScaleY() * zoom)
    val pageLeft = (frameWidth - transform.displayBounds.width * transform.scaleX) / 2f
    val size = pageSizes[index]
    val top = minOf(preview.start.y, preview.end.y)
    val bottom = maxOf(preview.start.y, preview.end.y)
    val corners = listOf(
      transform.pdfToViewport(0f, top, pageLeft, pageTop(index), scrollXpx, scrollYpx),
      transform.pdfToViewport(size.width.toFloat(), top, pageLeft, pageTop(index), scrollXpx, scrollYpx),
      transform.pdfToViewport(size.width.toFloat(), bottom, pageLeft, pageTop(index), scrollXpx, scrollYpx),
      transform.pdfToViewport(0f, bottom, pageLeft, pageTop(index), scrollXpx, scrollYpx),
    )
    val path = Path().apply {
      moveTo(corners[0].x, corners[0].y)
      for (corner in corners.drop(1)) lineTo(corner.x, corner.y)
      close()
    }
    canvas.drawPath(path, miniWhiteboardPlacementFillPaint)
    canvas.drawPath(path, miniWhiteboardPlacementStrokePaint)
    canvas.drawLine(
      corners[0].x,
      corners[0].y,
      corners[1].x,
      corners[1].y,
      miniWhiteboardPlacementAnchorPaint,
    )
  }

  private fun miniMapLayout(): MiniMapLayout? {
    if (!documentReady || pageSizes.isEmpty() || frameWidth <= 0 || frameHeight <= 0) return null
    val pageIndex = miniMapPageIndex.takeIf {
      miniMapPointerId != MotionEvent.INVALID_POINTER_ID && it in pageSizes.indices
    } ?: pageAt(scrollYpx + frameHeight / 2f).coerceIn(0, pageSizes.lastIndex)
    val size = pageSizes[pageIndex]
    val rotation = pageRotation(pageIndex)
    cachedMiniMapLayout?.let { cached ->
      if (cached.pageIndex == pageIndex && cached.frameWidth == frameWidth &&
        cached.frameHeight == frameHeight && cached.pageWidth == size.width &&
        cached.pageHeight == size.height && cached.rotation == rotation
      ) return cached
    }
    val margin = dp(12).toFloat()
    val toggleRect = miniMapToggleRect()
    val panelRight = (frameWidth - margin).coerceAtLeast(0f)
    val panelWidth = min(dp(156).toFloat(), (panelRight - margin).coerceAtLeast(0f))
    val panelBottom = (toggleRect.top - dp(8)).coerceAtLeast(0f)
    val panelHeight = min(dp(214).toFloat(), (panelBottom - margin).coerceAtLeast(0f))
    if (panelWidth < dp(80) || panelHeight < dp(80)) return null
    val panelRect = RectF(
      panelRight - panelWidth,
      panelBottom - panelHeight,
      panelRight,
      panelBottom,
    )
    val availableWidth = (panelRect.width() - dp(20)).coerceAtLeast(1f)
    val availableHeight = (panelRect.height() - dp(44)).coerceAtLeast(1f)
    val transform = nativePdfMiniMapTransform(
      size.width.toFloat(),
      size.height.toFloat(),
      rotation,
      availableWidth,
      availableHeight,
    ) ?: return null
    val mapWidth = transform.displayBounds.width * transform.scaleX
    val mapHeight = transform.displayBounds.height * transform.scaleY
    val mapCenterX = panelRect.centerX()
    val mapCenterY = panelRect.top + dp(34) + availableHeight / 2f
    val mapRect = RectF(
      mapCenterX - mapWidth / 2f,
      mapCenterY - mapHeight / 2f,
      mapCenterX + mapWidth / 2f,
      mapCenterY + mapHeight / 2f,
    )
    return MiniMapLayout(
      pageIndex,
      panelRect,
      toggleRect,
      mapRect,
      transform,
      frameWidth,
      frameHeight,
      size.width,
      size.height,
      rotation,
    ).also { cachedMiniMapLayout = it }
  }

  private fun miniMapToggleRect(): RectF {
    val margin = dp(12).toFloat()
    val maxToggleSize = min(frameWidth.toFloat(), frameHeight.toFloat()).coerceAtLeast(1f)
    val minToggleSize = min(dp(36).toFloat(), maxToggleSize)
    val toggleSize = min(
      dp(48).toFloat(),
      min(frameWidth - margin * 2f, frameHeight - margin * 2f),
    ).coerceIn(minToggleSize, maxToggleSize)
    val toggleLeft = (frameWidth - margin - toggleSize).coerceAtLeast(0f)
    val toggleTop = (frameHeight - margin - toggleSize).coerceAtLeast(0f)
    val toggleRect = RectF(
      toggleLeft,
      toggleTop,
      (toggleLeft + toggleSize).coerceAtMost(frameWidth.toFloat()),
      (toggleTop + toggleSize).coerceAtMost(frameHeight.toFloat()),
    )
    return toggleRect
  }

  private fun drawMiniMap(canvas: Canvas) {
    val layout = if (miniMapExpanded) miniMapLayout() else null
    if (layout != null) {
      canvas.drawRoundRect(layout.panelRect, dp(12).toFloat(), dp(12).toFloat(), miniMapPanelPaint)
      canvas.drawRoundRect(layout.panelRect, dp(12).toFloat(), dp(12).toFloat(), miniMapPanelBorderPaint)
      miniMapTextPaint.textSize = dp(11).toFloat()
      canvas.drawText(
        "خريطة الصفحة",
        layout.panelRect.centerX(),
        layout.panelRect.top + dp(23),
        miniMapTextPaint,
      )
      canvas.drawRect(layout.mapRect, pagePaint)
      val page = cache[layout.pageIndex]
      val size = pageSizes[layout.pageIndex]
      if (page != null) {
        canvas.save()
        canvas.translate(layout.mapRect.left, layout.mapRect.top)
        canvas.concat(Matrix().apply { setValues(layout.transform.canvasMatrixValues()) })
        canvas.drawBitmap(
          page.bitmap,
          null,
          RectF(0f, 0f, size.width.toFloat(), size.height.toFloat()),
          bitmapPaint,
        )
        canvas.restore()
      } else {
        miniMapTextPaint.textSize = dp(9).toFloat()
        canvas.drawText("…", layout.mapRect.centerX(), layout.mapRect.centerY(), miniMapTextPaint)
      }
      drawMiniMapViewport(canvas, layout)
      canvas.drawRect(layout.mapRect, miniMapPanelBorderPaint)
    }

    val toggleRect = miniMapToggleRect()
    canvas.drawRoundRect(toggleRect, dp(10).toFloat(), dp(10).toFloat(), miniMapTogglePaint)
    canvas.drawRoundRect(toggleRect, dp(10).toFloat(), dp(10).toFloat(), miniMapToggleBorderPaint)
    miniMapTextPaint.textSize = dp(10).toFloat()
    canvas.drawText("خريطة", toggleRect.centerX(), toggleRect.centerY() + dp(3), miniMapTextPaint)
  }

  private fun drawMiniMapViewport(canvas: Canvas, layout: MiniMapLayout) {
    if (layout.mapRect.width() <= 0f || layout.mapRect.height() <= 0f) return
    val pageTransform = pageTransform(
      layout.pageIndex,
      baseScaleX() * zoom,
      baseScaleY() * zoom,
    )
    val pageLeft = (frameWidth - pageTransform.displayBounds.width * pageTransform.scaleX) / 2f
    val points = pageTransform.viewportRectangleToPdf(
      0f,
      0f,
      frameWidth.toFloat(),
      frameHeight.toFloat(),
      pageLeft,
      pageTop(layout.pageIndex),
      scrollXpx,
      scrollYpx,
    )
    if (points.size != 4) return
    val path = Path()
    points.forEachIndexed { index, point ->
      val mapped = layout.transform.pdfToViewport(
        point.x,
        point.y,
        layout.mapRect.left,
        layout.mapRect.top,
        0f,
        0f,
      )
      if (index == 0) path.moveTo(mapped.x, mapped.y) else path.lineTo(mapped.x, mapped.y)
    }
    path.close()
    canvas.save()
    canvas.clipRect(layout.mapRect)
    canvas.drawPath(path, miniMapViewportFillPaint)
    canvas.drawPath(path, miniMapViewportStrokePaint)
    canvas.restore()
  }

  private fun handleMiniMapTouch(event: MotionEvent): Boolean {
    if (miniMapPointerId != MotionEvent.INVALID_POINTER_ID) {
      when (event.actionMasked) {
        MotionEvent.ACTION_MOVE -> {
          val pointerIndex = event.findPointerIndex(miniMapPointerId)
          if (pointerIndex >= 0) navigateFromMiniMap(event.getX(pointerIndex), event.getY(pointerIndex))
          return true
        }
        MotionEvent.ACTION_POINTER_DOWN -> return true
        MotionEvent.ACTION_POINTER_UP -> {
          if (event.getPointerId(event.actionIndex) == miniMapPointerId) {
            miniMapPointerId = MotionEvent.INVALID_POINTER_ID
            miniMapPageIndex = -1
            miniMapGestureLayout = null
          }
          return true
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
          if (event.actionMasked == MotionEvent.ACTION_UP) {
            val pointerIndex = event.findPointerIndex(miniMapPointerId)
            if (pointerIndex >= 0) navigateFromMiniMap(event.getX(pointerIndex), event.getY(pointerIndex))
          }
          miniMapPointerId = MotionEvent.INVALID_POINTER_ID
          miniMapPageIndex = -1
          miniMapGestureLayout = null
          miniMapGestureConsumed = false
          return true
        }
      }
    }
    if (miniMapGestureConsumed) {
      if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) {
        miniMapGestureConsumed = false
      }
      return true
    }
    if (event.actionMasked != MotionEvent.ACTION_DOWN) return false
    if (miniMapToggleRect().contains(event.x, event.y)) {
      miniMapExpanded = !miniMapExpanded
      miniMapGestureConsumed = true
      invalidate()
      return true
    }
    if (miniMapExpanded) {
      val layout = miniMapLayout() ?: return false
      if (layout.panelRect.contains(event.x, event.y)) {
        miniMapGestureConsumed = true
        if (layout.mapRect.contains(event.x, event.y)) {
          miniMapPointerId = event.getPointerId(event.actionIndex)
          miniMapPageIndex = layout.pageIndex
          miniMapGestureLayout = layout
          navigateFromMiniMap(event.x, event.y)
        }
        return true
      }
    }
    return false
  }

  private fun navigateFromMiniMap(viewX: Float, viewY: Float) {
    val layout = miniMapGestureLayout ?: miniMapLayout() ?: return
    val target = layout.transform.viewportToPdf(
      viewX,
      viewY,
      layout.mapRect.left,
      layout.mapRect.top,
      0f,
      0f,
    )
    val oldScrollY = scrollYpx
    restoreViewportPageAnchor(
      ViewportPageAnchor(
        layout.pageIndex,
        PagePoint(target.x, target.y),
        frameWidth / 2f,
        frameHeight / 2f,
      ),
    )
    updateScrollDirection(oldScrollY)
    refreshVisiblePages()
    invalidate()
  }

  fun zoomBy(factor: Float) {
    if (!zoomEnabled) return
    val next = (zoom * factor).coerceIn(MIN_ZOOM, MAX_ZOOM)
    if (next == zoom || frameWidth <= 0 || frameHeight <= 0) return
    val anchor = captureViewportPageAnchor(frameWidth / 2f, frameHeight / 2f)
    zoom = next
    restoreViewportPageAnchor(anchor)
    refreshVisiblePages()
    zoomSettledListener?.invoke(zoom)
  }

  fun setFitMode(mode: String, referencePage: Int): Boolean {
    if (mode !in setOf("width", "page", "fill", "stretch", "custom") || referencePage < 1) return false
    if (pageSizes.isEmpty() || frameWidth <= 0 || frameHeight <= 0) {
      fitMode = mode
      fitReferencePage = referencePage
      if (mode != "custom") zoom = 1f
      return true
    }

    val anchor = captureViewportPageAnchor(frameWidth / 2f, frameHeight / 2f)
    val previousScale = baseScale() * zoom
    fitMode = mode
    fitReferencePage = referencePage.coerceIn(1, pageSizes.size)
    zoom = if (mode == "custom") (previousScale / baseScale()).coerceIn(MIN_ZOOM, MAX_ZOOM) else 1f
    restoreViewportPageAnchor(anchor)
    refreshVisiblePages()
    return true
  }

  fun setBookMode(enabled: Boolean): Boolean {
    if (bookMode == enabled) return true
    if (pageSizes.isEmpty()) {
      bookMode = enabled
      return true
    }
    removeCallbacks(bookPageTurnFrame)
    if (enabled) {
      bookModeRestoreAnchor = currentViewportAnchor()
      bookMode = true
      bookPageTurnGesture = null
      bookPageTurnAnimation = null
      scrollXpx = 0f
      scrollYpx = 0f
    } else {
      bookPageTurnGesture = null
      bookPageTurnAnimation = null
      bookMode = false
      val saved = bookModeRestoreAnchor
      bookModeRestoreAnchor = null
      if (saved != null) {
        activePage = saved.first.coerceIn(1, pageSizes.size)
        scrollYpx = pageTop(activePage - 1) +
          saved.second * displayPageBounds(activePage - 1).height * baseScaleY() * zoom
      } else {
        scrollYpx = pageTop((activePage - 1).coerceIn(0, pageSizes.lastIndex))
      }
    }
    clampScroll()
    refreshVisiblePages()
    return true
  }

  fun setPageRotations(rotationJson: String): Boolean {
    if (rotationJson.length > 32_768 || pageSizes.isEmpty()) return false
    val state = runCatching { JSONObject(rotationJson) }.getOrNull() ?: return false
    val nextDefault = normalizeNativePdfRotation(state.optDouble("default", 0.0).toFloat())
    val nextOverrides = state.optJSONObject("byPage")?.let { JSONObject(it.toString()) } ?: JSONObject()
    if (nextOverrides.length() > 20_000) return false
    if (nextDefault == defaultPageRotation && nextOverrides.toString() == pageRotationOverrides.toString()) return true
    val anchor = if (documentReady && frameWidth > 0 && frameHeight > 0) {
      captureViewportPageAnchor(frameWidth / 2f, frameHeight / 2f)
    } else {
      null
    }
    val previousScale = baseScale() * zoom
    defaultPageRotation = nextDefault
    pageRotationOverrides = nextOverrides
    rebuildDisplayPageGeometry()
    zoom = if (fitMode == "custom") {
      (previousScale / baseScale()).coerceIn(MIN_ZOOM, MAX_ZOOM)
    } else {
      1f
    }
    if (anchor != null) restoreViewportPageAnchor(anchor) else clampScroll()
    refreshVisiblePages()
    return true
  }

  fun currentZoom(): Float = zoom

  fun setActiveTool(tool: String, temporarySelection: Boolean = false) {
    cancelEraserGesture()
    if (tool != "select" || !temporarySelection) smartShapeSelectionReturnStyle = null
    activeTool = tool
    activeGestureTool = tool
    cancelStroke()
    activeShapeDraft = null
    activeShapeStart = null
    activeShapeCurrent = null
    movingAnnotationId = null
    eraserLastPoint = null
    invalidate()
  }

  fun setGeometryGuide(guideJson: String, inputMode: String, allowTouch: Boolean): Boolean {
    if (guideJson.length > 8_192 || inputMode !in setOf("write", "scroll")) return false
    val next = runCatching {
      val parsed = JSONObject(guideJson)
      val tool = parsed.optString("tool")
      if (tool !in setOf("ruler", "protractor", "compass")) null
      else {
        val instrument = parsed.optJSONObject(tool) ?: return false
        val x = instrument.optDouble("x", Double.NaN)
        val y = instrument.optDouble("y", Double.NaN)
        val opacity = parsed.optInt("opacity", 68)
        if (!x.isFinite() || !y.isFinite() || opacity !in 0..100
          || parsed.optString("mode") !in setOf("adjust", "draw")
        ) return false
        when (tool) {
          "ruler" -> {
            val length = instrument.optDouble("length", Double.NaN)
            val angle = instrument.optDouble("angle", Double.NaN)
            if (!length.isFinite() || length !in 20.0..100_000.0 || !angle.isFinite()) return false
          }
          "protractor" -> if (!instrument.optDouble("angle", Double.NaN).isFinite()) return false
          "compass" -> {
            val radius = instrument.optDouble("radius", Double.NaN)
            if (!radius.isFinite() || radius <= 0.0 || instrument.optString("drawType") !in setOf("circle", "arc")) return false
          }
        }
        parsed
      }
    }.getOrNull()
    if (next == null && guideJson != "null") {
      val hasNonRulerGuide = runCatching { JSONObject(guideJson).optString("tool") != "ruler" }.getOrDefault(false)
      if (!hasNonRulerGuide) return false
    }
    geometryGuide = next
    geometryInputMode = inputMode
    geometryAllowTouch = allowTouch
    if (geometryGuideGesture != null && next?.optString("tool") != geometryGuideGesture?.tool) {
      geometryGuideGesture = null
      geometryGuideGestureConsumed = false
    }
    invalidate()
    return true
  }

  fun setPageSelectionMode(mode: String, shape: String, allowTouch: Boolean): Boolean {
    if (mode !in setOf("none", "teacher-crop", "teacher-cover", "translator-text", "translator-ocr")
      || shape !in setOf("rectangle", "freehand")
    ) return false
    pageSelectionMode = mode
    pageSelectionShape = shape
    pageSelectionAllowTouch = allowTouch
    if (mode == "none") {
      pageSelectionGesture = null
    }
    invalidate()
    return true
  }

  fun renderTextRegionAsOcrImage(
    pageNumber: Int,
    region: NativePdfTextRegion,
    onComplete: (imageBase64: String?, error: String?) -> Unit,
  ): Boolean {
    if (released || pageNumber < 1) return false
    return runCatching {
      renderWorker.execute {
        val result = runCatching {
          renderOcrRegion(pageNumber - 1, region)
        }
        mainHandler.post {
          onComplete(
            result.getOrNull(),
            result.exceptionOrNull()?.let { "تعذر تجهيز صورة المنطقة لمسحها محليًا." },
          )
        }
      }
      true
    }.getOrDefault(false)
  }

  fun renderTeacherCrop(
    pageNumber: Int,
    points: List<Float>,
    pageWidth: Int,
    pageHeight: Int,
    onComplete: (imageBase64: String?, error: String?) -> Unit,
  ): Boolean {
    if (released || pageNumber < 1) return false
    val region = NativePdfTextExtractor.normalizeRegion(points, pageWidth, pageHeight) ?: return false
    return runCatching {
      renderWorker.execute {
        val result = runCatching {
          renderTeacherCropRegion(pageNumber - 1, points, pageWidth, pageHeight, region)
        }
        mainHandler.post {
          onComplete(
            result.getOrNull(),
            result.exceptionOrNull()?.let { "تعذر تجهيز قصاصة السؤال من ملف PDF." },
          )
        }
      }
      true
    }.getOrDefault(false)
  }

  fun setViewportCacheBudget(pageBytes: Long, annotationBytes: Long) {
    pageBitmapCacheBudgetBytes = pageBytes.coerceAtLeast(1L)
    annotationBitmapCacheBudgetBytes = annotationBytes.coerceAtLeast(1L)
    trimCache()
    trimAnnotationBitmapCache()
    invalidate()
  }

  fun setAnnotationStyle(color: String = activeColor, width: Float = activeWidth, opacity: Float = activeOpacity) {
    val colorChanged = color != activeColor
    val widthChanged = width != activeWidth
    val opacityChanged = abs(opacity - activeOpacity) > 0.001f
    activeColor = color
    activeWidth = width.coerceIn(0.5f, 48f)
    activeOpacity = opacity.coerceIn(0f, 1f)
    if (!colorChanged && !widthChanged && !opacityChanged) return
    val id = selectedAnnotationId ?: return
    val pageIndex = selectedAnnotationPage
    val objects = annotationsByPage[pageIndex] ?: return
    val index = objects.indexOfFirst { it.optString("id") == id }
    if (index < 0) return
    val updated = JSONObject(objects[index].toString())
    if (colorChanged && updated.has("color") && updated.optString("type") != "image") updated.put("color", color)
    if (widthChanged) when (updated.optString("type")) {
      "pen", "highlight", "line", "arrow", "rect", "ellipse", "triangle", "polyline", "angle", "curve" ->
        updated.put("width", width.coerceIn(0.5f, 48f))
      "text" -> updated.put("size", width.coerceIn(8f, 96f))
      else -> return
    }
    if (opacityChanged && updated.has("opacity")) updated.put("opacity", activeOpacity)
    objects[index] = updated
    emitUpsert(pageIndex, updated)
    invalidate()
  }

  fun setActiveBrush(brush: String) {
    val selectedBrush = brush.takeIf { it in setOf("pen", "pencil", "pencil-2b", "marker", "fountain", "felt-tip", "brush") } ?: "pen"
    if (selectedBrush == activeBrush) return
    activeBrush = selectedBrush
    val id = selectedAnnotationId ?: return
    val pageIndex = selectedAnnotationPage
    val objects = annotationsByPage[pageIndex] ?: return
    val index = objects.indexOfFirst { it.optString("id") == id }
    if (index < 0 || objects[index].optString("type") !in setOf("pen", "highlight")) return
    val updated = JSONObject(objects[index].toString()).put("brush", selectedBrush)
    objects[index] = updated
    emitUpsert(pageIndex, updated)
    invalidate()
  }

  fun setEraserMode(mode: String) {
    eraserMode = mode.takeIf { it in setOf("stroke", "area", "object") } ?: "stroke"
  }

  fun setEraserStyle(sensitivity: Int, onlyHighlighter: Boolean, pressureEnabled: Boolean) {
    if (sensitivity !in 0..200) return
    eraserSensitivity = sensitivity
    eraserOnlyHighlighter = onlyHighlighter
    eraserPressureEnabled = pressureEnabled
  }

  fun setPressureStyle(enabled: Boolean, sensitivity: Int) {
    if (sensitivity !in 0..200) return
    pressureModeEnabled = enabled
    pressureSensitivity = sensitivity
  }

  fun setBrushStudioProfile(
    presetId: String,
    smoothing: Int,
    stabilizer: String,
    speedPreset: String,
    lowLatency: Boolean,
    handwritingEnhancement: Boolean,
  ) {
    if (presetId.length > 100 || smoothing !in 0..100
      || stabilizer !in setOf("low", "medium", "high")
      || speedPreset !in setOf("fast", "balanced", "precise")
    ) return
    activeBrushPresetId = presetId
    activeSmoothing = smoothing
    activeStabilizer = stabilizer
    activeSpeedPreset = speedPreset
    activeLowLatency = lowLatency
    activeHandwritingEnhancement = handwritingEnhancement
  }

  fun setSmartShapeRecognitionSettings(enabled: Boolean, holdDelayMs: Int, sensitivity: String): Boolean {
    if (holdDelayMs !in 0..2000 || sensitivity !in setOf("conservative", "balanced", "sensitive")) return false
    smartShapesEnabled = enabled
    smartShapeHoldDelayMs = holdDelayMs
    smartShapeSensitivity = sensitivity
    if (!enabled) {
      cancelSmartShapeRecognition(clearPreview = true)
    } else if (activeStroke != null) {
      cancelSmartShapeRecognition(clearPreview = true)
      scheduleSmartShapeRecognition()
    }
    invalidate()
    return true
  }

  fun setActiveShapeStyle(styleJson: String) {
    if (styleJson.length > 4_096) return
    val style = runCatching { JSONObject(styleJson) }.getOrNull() ?: return
    val opacity = style.optDouble("opacity", 1.0).toFloat()
    val strokeOpacity = style.optDouble("strokeOpacity", 1.0).toFloat()
    val fillOpacity = style.optDouble("fillOpacity", 1.0).toFloat()
    val lineStyle = style.optString("lineStyle", "solid")
    val color = style.optString("color", activeColor).take(32)
    val width = style.optDouble("width", activeWidth.toDouble()).toFloat()
    if (!opacity.isFinite() || opacity !in 0f..1f
      || !strokeOpacity.isFinite() || strokeOpacity !in 0f..1f
      || !fillOpacity.isFinite() || fillOpacity !in 0f..1f
      || lineStyle !in setOf("solid", "dashed", "dotted")
      || !width.isFinite() || width !in 0.5f..48f
      || runCatching { Color.parseColor(color) }.isFailure
    ) return
    activeShapeStyle = JSONObject(style.toString())
    activeColor = color
    activeWidth = width
    invalidate()
  }

  fun setHighlightBehindInk(enabled: Boolean) {
    if (highlightBehindInk == enabled) return
    highlightBehindInk = enabled
    invalidate()
  }

  private fun applyActiveShapeStyle(annotation: JSONObject): JSONObject {
    annotation.put("opacity", activeShapeStyle.optDouble("opacity", 1.0))
      .put("strokeOpacity", activeShapeStyle.optDouble("strokeOpacity", 1.0))
      .put("lineStyle", activeShapeStyle.optString("lineStyle", "solid"))
      .put("fillOpacity", activeShapeStyle.optDouble("fillOpacity", 1.0))
    if (activeShapeStyle.optBoolean("filled", false)) {
      annotation.put("fillColor", activeShapeStyle.optString("fillColor", "#ffffff"))
    } else {
      annotation.put("fillColor", JSONObject.NULL)
    }
    return annotation
  }

  fun goToPage(pageNumber: Int) {
    if (!documentReady || pageSizes.isEmpty()) return
    val pageIndex = (pageNumber - 1).coerceIn(0, pageSizes.lastIndex)
    if (bookMode) {
      activePage = pageIndex + 1
      bookPageTurnAnimation = null
      bookPageTurnGesture = null
      scrollXpx = 0f
      scrollYpx = 0f
      refreshVisiblePages()
      flushViewportState()
      return
    }
    scrollYpx = pageTop(pageIndex)
    clampScroll()
    refreshVisiblePages()
  }

  fun scrollToAnchor(pageNumber: Int, offset: Float): Boolean {
    if (!offset.isFinite() || offset !in 0f..1f || !documentReady || pageSizes.isEmpty()) return false
    val pageIndex = (pageNumber - 1).coerceIn(0, pageSizes.lastIndex)
    if (bookMode) {
      val previousPage = activePage
      activePage = pageIndex + 1
      scrollXpx = 0f
      scrollYpx = 0f
      bookPageTurnAnimation = null
      if (previousPage != activePage) onPageChanged(activePage, pageSizes.size)
      refreshVisiblePages()
      return true
    }
    fling.forceFinished(true)
    val oldScrollY = scrollYpx
    scrollYpx = pageTop(pageIndex) + offset * displayPageBounds(pageIndex).height * baseScaleY() * zoom
    clampScroll()
    updateScrollDirection(oldScrollY)
    refreshVisiblePages()
    return true
  }

  fun addTextAnnotation(pageNumber: Int, x: Float, y: Float, text: String) {
    val objectIndex = pageNumber - 1
    if (objectIndex !in pageSizes.indices) return
    val annotation = NativePdfShapes.createText(x, y, text, activeColor, activeWidth.coerceIn(8f, 96f))
    annotationsByPage.getOrPut(objectIndex) { mutableListOf() }.add(annotation)
    selectedAnnotationId = annotation.optString("id")
    selectedAnnotationIds.clear()
    selectedAnnotationIds.add(selectedAnnotationId!!)
    selectedAnnotationPage = objectIndex
    emitUpsert(objectIndex, annotation)
    notifySelectionChanged(objectIndex)
    invalidate()
  }

  fun addQuestionAnnotation(pageNumber: Int, x: Float, y: Float, question: String, options: List<String>, correctIndex: Int = -1) {
    val objectIndex = pageNumber - 1
    if (objectIndex !in pageSizes.indices) return
    val annotation = NativePdfShapes.createExamQuestion(x, y, question, options, activeColor, correctIndex)
    annotationsByPage.getOrPut(objectIndex) { mutableListOf() }.add(annotation)
    selectedAnnotationId = annotation.optString("id")
    selectedAnnotationIds.clear()
    selectedAnnotationIds.add(selectedAnnotationId!!)
    selectedAnnotationPage = objectIndex
    emitUpsert(objectIndex, annotation)
    notifySelectionChanged(objectIndex)
    invalidate()
  }

  fun replacePageAnnotationsFromWorkspace(pageNumber: Int, annotations: List<JSONObject>): Boolean {
    if (pageNumber !in 1..MAX_DOCUMENT_PAGES) return false
    if (annotations.any { it.optString("id").isBlank() || it.optString("type") !in ALLOWED_ANNOTATION_TYPES }) return false
    val pageIndex = pageNumber - 1
    val current = annotationsByPage[pageIndex].orEmpty()
    val currentById = current.associateBy { it.optString("id") }
    val next = annotations.map { JSONObject(it.toString()) }
    val nextById = next.associateBy { it.optString("id") }
    if (nextById.size != next.size) return false

    currentById.keys.filter { it !in nextById }.forEach { emitDelete(pageIndex, it, false) }
    next.forEach { annotation ->
      val id = annotation.optString("id")
      val previous = currentById[id]
      if (previous == null || previous.toString() != annotation.toString()) {
        emitUpsert(pageIndex, annotation, false)
      }
    }
    annotationsByPage[pageIndex] = next.toMutableList()
    pruneUnusedAnnotationAssets()
    if (selectedAnnotationPage == pageIndex) {
      val priorSelectionSize = selectedAnnotationIds.size
      selectedAnnotationIds.retainAll(nextById.keys)
      if (selectedAnnotationId !in nextById) selectedAnnotationId = selectedAnnotationIds.firstOrNull()
      if (selectedAnnotationIds.size != priorSelectionSize) {
        if (selectedAnnotationIds.isEmpty()) selectedAnnotationPage = -1
        notifySelectionChanged(pageIndex)
      }
    }
    if (movingAnnotationId !in nextById) {
      movingAnnotationId = null
      movingAnnotationStart = null
      movingAnnotationLast = null
      movingAnnotationOriginal = null
    }
    invalidate()
    return true
  }

  fun addImageAnnotation(dataUrl: String) {
    if (!documentReady || pageSizes.isEmpty()) return
    val pageIndex = pageAt(scrollYpx + frameHeight / 2f).coerceIn(0, pageSizes.lastIndex)
    val point = pagePoint(pageIndex, frameWidth / 2f, frameHeight / 2f)
    val annotation = NativePdfShapes.createImage(point.x, point.y, dataUrl)
    annotationsByPage.getOrPut(pageIndex) { mutableListOf() }.add(annotation)
    selectedAnnotationId = annotation.optString("id")
    selectedAnnotationIds.clear()
    selectedAnnotationIds.add(selectedAnnotationId!!)
    selectedAnnotationPage = pageIndex
    emitUpsert(pageIndex, annotation)
    notifySelectionChanged(pageIndex)
    invalidate()
  }

  fun deleteSelectedAnnotation() {
    val pageIndex = selectedAnnotationPage
    val id = selectedAnnotationId ?: return
    val objects = annotationsByPage[pageIndex] ?: return
    val ids = selectedAnnotationIds.ifEmpty { setOf(id) }
    ids.forEach { selectedId ->
      if (objects.removeAll { it.optString("id") == selectedId }) emitDelete(pageIndex, selectedId)
    }
    selectedAnnotationId = null
    selectedAnnotationIds.clear()
    selectedAnnotationPage = -1
    notifySelectionChanged(pageIndex)
    invalidate()
  }

  fun undoLastEdit(): Boolean {
    val edit = undoHistory.pollLast() ?: return false
    historyBytes -= editBytes(edit)
    if (edit.batchChanges != null) applyBatchHistory(edit, undo = true)
    else applyHistoryValue(edit.pageIndex, edit.objectId, edit.before)
    if (edit.objectId == lastSmartShapeRestore?.objectId) clearSmartShapeRestore()
    redoHistory.addLast(edit)
    selectedAnnotationId = null
    selectedAnnotationIds.clear()
    selectedAnnotationPage = -1
    notifySelectionChanged(edit.pageIndex)
    invalidate()
    return true
  }

  fun redoLastEdit(): Boolean {
    val edit = redoHistory.pollLast() ?: return false
    if (edit.batchChanges != null) applyBatchHistory(edit, undo = false)
    else applyHistoryValue(edit.pageIndex, edit.objectId, edit.after)
    if (edit.objectId == lastSmartShapeRestore?.objectId) clearSmartShapeRestore()
    addHistory(edit)
    selectedAnnotationId = null
    selectedAnnotationIds.clear()
    selectedAnnotationPage = -1
    notifySelectionChanged(edit.pageIndex)
    invalidate()
    return true
  }

  private fun drawPage(
    canvas: Canvas,
    index: Int,
    scaleX: Float,
    scaleY: Float,
    visibleTop: Float,
    visibleBottom: Float,
    horizontalOffset: Float = 0f,
  ) {
    val size = pageSizes[index]
    val transform = pageTransform(index, scaleX, scaleY)
    val left = (frameWidth - transform.displayBounds.width * scaleX) / 2f - scrollXpx + horizontalOffset
    val top = pageTop(index)
    val bottom = top + transform.displayBounds.height * scaleY
    if (bottom < visibleTop || top > visibleBottom) return

    val destination = RectF(left, top - scrollYpx, left + transform.displayBounds.width * scaleX, bottom - scrollYpx)
    canvas.drawRect(destination, pagePaint)
    val page = cache[index]
    if (page != null) {
      // onDraw and cache replacement both run on the UI thread, so a bitmap cannot be recycled
      // while Canvas is using it.
      canvas.save()
      canvas.translate(destination.left, destination.top)
      canvas.concat(Matrix().apply { setValues(transform.canvasMatrixValues()) })
      canvas.drawBitmap(
        page.bitmap,
        null,
        RectF(0f, 0f, size.width.toFloat(), size.height.toFloat()),
        bitmapPaint,
      )
      canvas.restore()
    } else {
      val message = if (failedRenderScales.containsKey(index)) "تعذر رسم الصفحة" else "جارٍ تجهيز الصفحة"
      canvas.drawText(message, destination.centerX(), destination.centerY(), placeholderPaint)
    }
    drawSourcePageReference(canvas, index, destination)
    drawPageAnnotations(canvas, index, destination, transform)
  }

  private fun drawSourcePageReference(canvas: Canvas, boardPageIndex: Int, destination: RectF) {
    if (!sourceReferenceOverlayEnabled) return
    val source = sourceReferenceCache[boardPageIndex] ?: return
    canvas.drawBitmap(source.bitmap, null, destination, sourceReferencePaint)
  }

  private fun drawPageAnnotations(
    canvas: Canvas,
    pageIndex: Int,
    destination: RectF,
    transform: NativePdfPageTransform,
  ) {
    val scale = sqrt(transform.scaleX * transform.scaleY).coerceAtLeast(0.01f)
    val objects = annotationsByPage[pageIndex].orEmpty()
    val showGeometryGuide = pageIndex == activePage - 1
      && geometryGuide?.optBoolean("visible", false) == true
      && geometryGuide?.optString("tool") in setOf("ruler", "protractor", "compass")
    val selectionPreview = pageSelectionGesture?.takeIf { it.pageIndex == pageIndex }
    if (objects.isEmpty() && activeStrokePageIndex != pageIndex
      && activeShapePageIndex != pageIndex && !showGeometryGuide && selectionPreview == null
    ) return
    canvas.save()
    canvas.translate(destination.left, destination.top)
    canvas.concat(Matrix().apply { setValues(transform.canvasMatrixValues()) })
    val visibleObjects = objects.toMutableList()
    if (activeStrokePageIndex == pageIndex) {
      val preview = activeSmartShapePreview?.takeIf {
        it.optString("id") == activeStroke?.optString("id")
      }
      if (preview != null) visibleObjects.add(preview)
      else activeStroke?.let(visibleObjects::add)
    }
    if (activeShapePageIndex == pageIndex) activeShapeDraft?.let(visibleObjects::add)
    annotationRenderer.draw(canvas, visibleObjects, highlightBehindInk)
    if (activeTool == "cover-reveal") {
      objects.filter {
        it.optString("type") == "solution-cover" &&
          !it.optBoolean("hidden", false)
      }
        .forEach { drawSolutionCoverHandle(canvas, pageIndex, it, scale) }
    }
    if (selectedAnnotationPage == pageIndex) {
      val selectionIds = selectedAnnotationIds.ifEmpty { setOfNotNull(selectedAnnotationId) }
      selectionIds.forEach { id ->
        objects.firstOrNull { it.optString("id") == id }?.let {
          drawSelectionOutline(canvas, it, scale, showHandles = selectionIds.size == 1)
        }
      }
    }
    if (activeSelectionLassoPage == pageIndex && activeSelectionLasso.size > 1) {
      val lassoPath = Path().apply {
        moveTo(activeSelectionLasso.first().x, activeSelectionLasso.first().y)
        activeSelectionLasso.drop(1).forEach { lineTo(it.x, it.y) }
      }
      selectionLassoPaint.strokeWidth = dp(2) / scale
      canvas.drawPath(lassoPath, selectionLassoPaint)
    }
    if (showGeometryGuide) drawGeometryGuide(canvas, scale)
    selectionPreview?.let { drawPageSelectionPreview(canvas, it, scale) }
    canvas.restore()
  }

  private fun drawPageSelectionPreview(canvas: Canvas, gesture: PageSelectionGesture, scale: Float) {
    if (gesture.points.size < 4) return
    val path = Path()
    path.moveTo(gesture.points[0], gesture.points[1])
    var index = 2
    while (index + 1 < gesture.points.size) {
      path.lineTo(gesture.points[index], gesture.points[index + 1])
      index += 2
    }
    path.close()
    pageSelectionFillPaint.color = Color.argb(22, 15, 110, 115)
    canvas.drawPath(path, pageSelectionFillPaint)
    pageSelectionBorderPaint.color = Color.rgb(201, 160, 63)
    pageSelectionBorderPaint.strokeWidth = 2f / scale.coerceAtLeast(0.01f)
    pageSelectionBorderPaint.pathEffect = DashPathEffect(
      floatArrayOf(8f / scale.coerceAtLeast(0.01f), 5f / scale.coerceAtLeast(0.01f)),
      0f,
    )
    canvas.drawPath(path, pageSelectionBorderPaint)
    pageSelectionBorderPaint.pathEffect = null
  }

  private fun drawGeometryGuide(canvas: Canvas, scale: Float) {
    val guide = geometryGuide ?: return
    if (!guide.optBoolean("visible", false) || scale <= 0f) return
    when (guide.optString("tool")) {
      "ruler" -> drawRulerGuide(canvas, scale, guide)
      "protractor" -> drawProtractorGuide(canvas, scale, guide)
      "compass" -> drawCompassGuide(canvas, scale, guide)
    }
  }

  private fun drawRulerGuide(canvas: Canvas, scale: Float, guide: JSONObject) {
    val ruler = guide.optJSONObject("ruler") ?: return
    val x = ruler.optDouble("x", Double.NaN).toFloat()
    val y = ruler.optDouble("y", Double.NaN).toFloat()
    val length = ruler.optDouble("length", Double.NaN).toFloat()
    val angle = ruler.optDouble("angle", 0.0).toFloat()
    if (!x.isFinite() || !y.isFinite() || !length.isFinite() || length <= 0f || !angle.isFinite()) return

    val opacity = guide.optInt("opacity", 68).coerceIn(0, 100) / 100f
    val alpha = (opacity * 255f).roundToInt().coerceIn(0, 255)
    val lineWidth = 1.5f / scale
    val halfLength = length / 2f
    val top = -23f / scale
    val bottom = 23f / scale

    canvas.save()
    canvas.translate(x, y)
    canvas.rotate(angle)
    geometryFillPaint.color = Color.argb((alpha * 0.82f).roundToInt(), 248, 239, 205)
    canvas.drawRoundRect(-halfLength, top, halfLength, bottom, 7f / scale, 7f / scale, geometryFillPaint)
    geometryStrokePaint.color = Color.argb(alpha, 15, 110, 115)
    geometryStrokePaint.strokeWidth = lineWidth
    canvas.drawRoundRect(-halfLength, top, halfLength, bottom, 7f / scale, 7f / scale, geometryStrokePaint)
    canvas.drawLine(-halfLength, 12f / scale, halfLength, 12f / scale, geometryStrokePaint)

    val tickSpacing = 25f / scale
    val markCount = min(101, (length / tickSpacing).toInt() + 1)
    geometryTextPaint.color = Color.argb(alpha, 49, 92, 97)
    geometryTextPaint.textSize = 9f / scale
    for (index in 0 until markCount) {
      val tickX = -halfLength + index * tickSpacing
      val major = index % 4 == 0
      canvas.drawLine(tickX, -20f / scale, tickX, (if (major) 8f else -4f) / scale, geometryStrokePaint)
      if (major) canvas.drawText((index / 4).toString(), tickX + 2f / scale, -7f / scale, geometryTextPaint)
    }

    if (!guide.optBoolean("locked", false) && guide.optString("mode") == "adjust") {
      val handleRadius = 16f / scale
      geometryFillPaint.color = Color.rgb(15, 110, 115)
      geometryStrokePaint.color = Color.WHITE
      geometryStrokePaint.strokeWidth = lineWidth
      canvas.drawCircle(halfLength, 0f, handleRadius, geometryFillPaint)
      canvas.drawCircle(halfLength, 0f, handleRadius, geometryStrokePaint)
      canvas.drawCircle(0f, -42f / scale, handleRadius, geometryFillPaint)
      canvas.drawCircle(0f, -42f / scale, handleRadius, geometryStrokePaint)
    }
    canvas.restore()
  }

  private fun drawProtractorGuide(canvas: Canvas, scale: Float, guide: JSONObject) {
    val protractor = guide.optJSONObject("protractor") ?: return
    val x = protractor.optDouble("x", Double.NaN).toFloat()
    val y = protractor.optDouble("y", Double.NaN).toFloat()
    val angle = protractor.optDouble("angle", Double.NaN).toFloat()
    val pageIndex = (activePage - 1).coerceIn(0, pageSizes.lastIndex)
    val radius = min(pageSizes[pageIndex].width, pageSizes[pageIndex].height) * 0.23f
    if (!x.isFinite() || !y.isFinite() || !angle.isFinite() || radius <= 0f) return
    val alpha = (guide.optInt("opacity", 68).coerceIn(0, 100) * 255f / 100f).roundToInt()
    val instrumentScale = scale.coerceAtLeast(0.01f)
    val boundary = RectF(-radius, -radius, radius, radius)
    val semicircle = Path().apply {
      moveTo(-radius, 0f)
      arcTo(boundary, 180f, 180f, false)
      close()
    }

    canvas.save()
    canvas.translate(x, y)
    canvas.rotate(angle)
    geometryFillPaint.color = Color.argb((alpha * 0.76f).roundToInt(), 225, 239, 238)
    canvas.drawPath(semicircle, geometryFillPaint)
    geometryStrokePaint.color = Color.argb(alpha, 15, 110, 115)
    geometryStrokePaint.strokeWidth = 1.5f / instrumentScale
    canvas.drawPath(semicircle, geometryStrokePaint)
    canvas.drawLine(-radius, 0f, radius, 0f, geometryStrokePaint)

    geometryTextPaint.color = Color.argb(alpha, 36, 72, 76)
    geometryTextPaint.textSize = 10f / instrumentScale
    for (degrees in 0..180 step 5) {
      val radians = Math.toRadians(degrees.toDouble())
      val outerX = radius * cos(radians).toFloat()
      val outerY = -radius * sin(radians).toFloat()
      val tickLength = when {
        degrees % 30 == 0 -> 15f / instrumentScale
        degrees % 10 == 0 -> 10f / instrumentScale
        else -> 6f / instrumentScale
      }
      val innerRadius = radius - tickLength
      canvas.drawLine(
        innerRadius * cos(radians).toFloat(),
        -innerRadius * sin(radians).toFloat(),
        outerX,
        outerY,
        geometryStrokePaint,
      )
      if (degrees % 30 == 0) {
        val labelRadius = radius - 29f / instrumentScale
        canvas.drawText(
          degrees.toString(),
          labelRadius * cos(radians).toFloat(),
          -labelRadius * sin(radians).toFloat() + 3f / instrumentScale,
          geometryTextPaint,
        )
      }
    }

    if (!guide.optBoolean("locked", false) && guide.optString("mode") == "adjust") {
      val handleRadius = 16f / instrumentScale
      geometryFillPaint.color = Color.rgb(201, 160, 63)
      canvas.drawCircle(0f, 0f, handleRadius, geometryFillPaint)
      geometryStrokePaint.color = Color.WHITE
      canvas.drawCircle(0f, 0f, handleRadius, geometryStrokePaint)
      geometryFillPaint.color = Color.argb(0, 255, 255, 255)
      canvas.drawCircle(0f, -radius * 0.52f, handleRadius, geometryFillPaint)
      geometryFillPaint.color = Color.rgb(15, 110, 115)
      canvas.drawCircle(0f, -radius - 24f / instrumentScale, handleRadius, geometryFillPaint)
      geometryStrokePaint.color = Color.WHITE
      canvas.drawCircle(0f, -radius - 24f / instrumentScale, handleRadius, geometryStrokePaint)
    }

    val rays = protractor.optJSONArray("rays")
    if (guide.optBoolean("showAngle", true) && rays != null && rays.length() >= 2) {
      val first = rays.optDouble(rays.length() - 2, Double.NaN)
      val second = rays.optDouble(rays.length() - 1, Double.NaN)
      if (first.isFinite() && second.isFinite()) {
        val difference = abs(((second - first + 540.0) % 360.0) - 180.0).roundToInt()
        geometryTextPaint.color = Color.rgb(154, 106, 0)
        geometryTextPaint.textSize = 16f / instrumentScale
        geometryTextPaint.isFakeBoldText = true
        canvas.drawText("$difference°", 0f, -radius * 0.45f, geometryTextPaint)
        geometryTextPaint.isFakeBoldText = false
      }
    }

    geometryGuideGesture?.takeIf { it.kind == "draw-protractor" }?.current?.let { current ->
      geometryStrokePaint.color = activeColorInt()
      geometryStrokePaint.strokeWidth = activeWidth.coerceAtLeast(0.5f)
      geometryStrokePaint.pathEffect = DashPathEffect(floatArrayOf(5f / instrumentScale, 4f / instrumentScale), 0f)
      canvas.drawLine(x, y, current.x, current.y, geometryStrokePaint)
      geometryStrokePaint.pathEffect = null
    }
    canvas.restore()
  }

  private fun drawCompassGuide(canvas: Canvas, scale: Float, guide: JSONObject) {
    val compass = guide.optJSONObject("compass") ?: return
    val x = compass.optDouble("x", Double.NaN).toFloat()
    val y = compass.optDouble("y", Double.NaN).toFloat()
    val radius = compass.optDouble("radius", Double.NaN).toFloat()
    if (!x.isFinite() || !y.isFinite() || !radius.isFinite() || radius <= 0f) return
    val instrumentScale = scale.coerceAtLeast(0.01f)
    val alpha = (guide.optInt("opacity", 68).coerceIn(0, 100) * 255f / 100f).roundToInt()
    val boundary = RectF(x - radius, y - radius, x + radius, y + radius)
    geometryFillPaint.color = Color.argb((alpha * 0.12f).roundToInt(), 225, 239, 238)
    canvas.drawCircle(x, y, radius, geometryFillPaint)
    geometryStrokePaint.color = Color.argb(alpha, 15, 110, 115)
    geometryStrokePaint.strokeWidth = 1.5f / instrumentScale
    geometryStrokePaint.pathEffect = DashPathEffect(floatArrayOf(5f / instrumentScale, 4f / instrumentScale), 0f)
    canvas.drawArc(boundary, 0f, 360f, false, geometryStrokePaint)
    geometryStrokePaint.pathEffect = null
    val cross = 14f / instrumentScale
    canvas.drawLine(x - cross, y, x + cross, y, geometryStrokePaint)
    canvas.drawLine(x, y - cross, x, y + cross, geometryStrokePaint)

    if (!guide.optBoolean("locked", false) && guide.optString("mode") == "adjust") {
      val handleRadius = 16f / instrumentScale
      geometryFillPaint.color = Color.rgb(201, 160, 63)
      canvas.drawCircle(x, y, handleRadius, geometryFillPaint)
      geometryFillPaint.color = Color.rgb(15, 110, 115)
      canvas.drawCircle(x + radius, y, handleRadius, geometryFillPaint)
      geometryStrokePaint.color = Color.WHITE
      canvas.drawCircle(x, y, handleRadius, geometryStrokePaint)
      canvas.drawCircle(x + radius, y, handleRadius, geometryStrokePaint)
    }
    if (compass.optBoolean("centerReady", false)) {
      geometryFillPaint.color = Color.rgb(15, 110, 115)
      canvas.drawCircle(x, y, 3f / instrumentScale, geometryFillPaint)
    }
    if (compass.optBoolean("radiusReady", false)) {
      geometryStrokePaint.color = Color.argb((alpha * 0.45f).roundToInt(), 15, 110, 115)
      canvas.drawCircle(x, y, radius, geometryStrokePaint)
    }

    geometryGuideGesture?.takeIf { it.kind == "draw-compass" }?.let { gesture ->
      geometryStrokePaint.color = activeColorInt()
      geometryStrokePaint.strokeWidth = activeWidth.coerceAtLeast(0.5f)
      if (compass.optString("drawType") == "circle") {
        canvas.drawCircle(x, y, radius, geometryStrokePaint)
      } else if (gesture.points.size >= 4) {
        val preview = Path().apply {
          moveTo(gesture.points[0], gesture.points[1])
          var index = 2
          while (index + 1 < gesture.points.size) {
            lineTo(gesture.points[index], gesture.points[index + 1])
            index += 2
          }
        }
        canvas.drawPath(preview, geometryStrokePaint)
      }
    }
  }

  private fun activeColorInt(): Int =
    runCatching { Color.parseColor(activeColor) }.getOrDefault(Color.BLACK)

  private fun drawSolutionCoverHandle(canvas: Canvas, pageIndex: Int, cover: JSONObject, scale: Float) {
    val handle = solutionCoverHandleBounds(pageIndex, cover, scale) ?: return
    val radius = dp(6) / scale
    coverHandleBorderPaint.strokeWidth = dp(2) / scale
    coverHandleGripPaint.strokeWidth = dp(1) / scale
    canvas.drawRoundRect(handle, radius, radius, coverHandleFillPaint)
    canvas.drawRoundRect(handle, radius, radius, coverHandleBorderPaint)
    val gripCenterX = handle.left + dp(16) / scale
    for (offset in -1..1) {
      val gripY = handle.centerY() + offset * dp(5) / scale
      canvas.drawLine(gripCenterX - dp(5) / scale, gripY, gripCenterX + dp(5) / scale, gripY, coverHandleGripPaint)
    }
    val eyeCenterX = handle.left + dp(50) / scale
    val eyeBounds = RectF(eyeCenterX - dp(7) / scale, handle.centerY() - dp(4) / scale, eyeCenterX + dp(7) / scale, handle.centerY() + dp(4) / scale)
    canvas.drawOval(eyeBounds, coverHandleBorderPaint)
    canvas.drawCircle(eyeCenterX, handle.centerY(), dp(2) / scale, coverHandleBorderPaint)
  }

  private fun solutionCoverHandleBounds(pageIndex: Int, cover: JSONObject, scale: Float): RectF? {
    if (scale <= 0f) return null
    val bounds = annotationBounds(cover) ?: return null
    val pageSize = pageSizes.getOrNull(pageIndex) ?: return null
    val handleWidth = dp(COVER_HANDLE_WIDTH_DP) / scale
    val handleHeight = dp(COVER_HANDLE_HEIGHT_DP) / scale
    val progress = if (cover.optBoolean("revealed", false)) 1f
    else cover.optDouble("revealProgress", 0.0).toFloat().coerceIn(0f, 1f)
    val centerX = (bounds.right - handleWidth / 2f).coerceIn(0f, (pageSize.width - handleWidth).coerceAtLeast(0f)) + handleWidth / 2f
    val centerY = (bounds.top + bounds.height() * progress)
      .coerceIn(handleHeight / 2f, (pageSize.height - handleHeight / 2f).coerceAtLeast(handleHeight / 2f))
    return RectF(
      centerX - handleWidth / 2f,
      centerY - handleHeight / 2f,
      centerX + handleWidth / 2f,
      centerY + handleHeight / 2f,
    )
  }

  private fun drawSelectionOutline(canvas: Canvas, annotation: JSONObject, scale: Float, showHandles: Boolean = true) {
    val bounds = annotationBounds(annotation) ?: return
    val padding = max(2f, activeWidth)
    val type = annotation.optString("type")
    val isImage = type == "image"
    val rotation = if (isImage || type == "rect" || type == "ellipse") {
      annotation.optDouble("rotation", 0.0).toFloat()
    } else 0f
    if (abs(rotation) > 0.01f) {
      canvas.save()
      canvas.rotate(rotation, bounds.centerX(), bounds.centerY())
      canvas.drawRect(bounds.left - padding, bounds.top - padding, bounds.right + padding, bounds.bottom + padding, selectionPaint)
      canvas.restore()
    } else {
      canvas.drawRect(bounds.left - padding, bounds.top - padding, bounds.right + padding, bounds.bottom + padding, selectionPaint)
    }
    if (activeTool != "select" || !showHandles || scale <= 0f) return
    if (isImage) drawImageRotationHandle(canvas, bounds, rotation, scale)
    else if (isRotatableGeometry(annotation)) geometryRotationBounds(annotation)?.let {
      drawGeometryRotationHandle(canvas, it, scale, annotation.optJSONObject("crystal") != null)
    }
    if (!isResizableAnnotation(annotation)) return
    val half = dp(SELECTION_HANDLE_SIZE_DP) / scale / 2f
    val handlesBounds = selectionBounds(annotation) ?: bounds
    val corners = selectionHandlePositions(handlesBounds, annotation)
    corners.values.forEach { (x, y) ->
      canvas.drawCircle(x, y, half, selectionHandleFillPaint)
      canvas.drawCircle(x, y, half, coverHandleBorderPaint)
    }
  }

  private fun drawImageRotationHandle(canvas: Canvas, bounds: RectF, rotation: Float, scale: Float) {
    val topCenter = rotateAround(bounds.centerX(), bounds.top, bounds.centerX(), bounds.centerY(), rotation)
    val handle = imageRotationHandlePosition(bounds, rotation, scale)
    selectionPaint.strokeWidth = dp(2) / scale
    canvas.drawLine(topCenter.first, topCenter.second, handle.first, handle.second, selectionPaint)
    val radius = dp(ROTATION_HANDLE_SIZE_DP) / scale / 2f
    canvas.drawCircle(handle.first, handle.second, radius, selectionHandleFillPaint)
    canvas.drawCircle(handle.first, handle.second, radius, coverHandleBorderPaint)
  }

  private fun imageRotationHandlePosition(bounds: RectF, rotation: Float, scale: Float): Pair<Float, Float> {
    val x = bounds.centerX()
    val y = bounds.top - dp(ROTATION_HANDLE_GAP_DP) / scale
    return rotateAround(x, y, bounds.centerX(), bounds.centerY(), rotation)
  }

  private fun rotateAround(x: Float, y: Float, centerX: Float, centerY: Float, degrees: Float): Pair<Float, Float> {
    val radians = Math.toRadians(degrees.toDouble())
    val dx = x - centerX
    val dy = y - centerY
    val rotatedX = centerX + (dx * cos(radians) - dy * sin(radians)).toFloat()
    val rotatedY = centerY + (dx * sin(radians) + dy * cos(radians)).toFloat()
    return rotatedX to rotatedY
  }

  private fun hitImageRotationHandle(annotation: JSONObject, point: PagePoint, scale: Float): Boolean {
    if (annotation.optString("type") != "image" || scale <= 0f) return false
    val bounds = annotationBounds(annotation) ?: return false
    val handle = imageRotationHandlePosition(bounds, annotation.optDouble("rotation", 0.0).toFloat(), scale)
    return hypot(point.x - handle.first, point.y - handle.second) <= dp(ROTATION_HANDLE_HIT_DP) / scale
  }

  private fun drawGeometryRotationHandle(canvas: Canvas, bounds: RectF, scale: Float, isCrystal: Boolean) {
    val handle = geometryRotationHandlePosition(bounds, scale)
    selectionPaint.strokeWidth = dp(2) / scale
    canvas.drawLine(bounds.centerX(), bounds.top, handle.first, handle.second, selectionPaint)
    val radius = dp(ROTATION_HANDLE_SIZE_DP) / scale / 2f
    canvas.drawCircle(handle.first, handle.second, radius, selectionHandleFillPaint)
    canvas.drawCircle(handle.first, handle.second, radius, coverHandleBorderPaint)
    if (isCrystal) {
      geometryRotationLabelPaint.textSize = dp(7) / scale
      canvas.drawText("3D", handle.first, handle.second + dp(3) / scale, geometryRotationLabelPaint)
    }
  }

  private fun geometryRotationBounds(annotation: JSONObject): RectF? {
    val bounds = annotationBounds(annotation) ?: return null
    val type = annotation.optString("type")
    if (type == "curve") {
      val points = mutableListOf<PagePoint>()
      annotation.optJSONArray("anchors")?.let { anchors ->
        for (index in 0 until anchors.length()) {
          val anchor = anchors.optJSONObject(index) ?: continue
          points.add(PagePoint(anchor.optDouble("x").toFloat(), anchor.optDouble("y").toFloat()))
          for (key in listOf("handleIn", "handleOut")) {
            anchor.optJSONObject(key)?.let { handle ->
              points.add(PagePoint(handle.optDouble("x").toFloat(), handle.optDouble("y").toFloat()))
            }
          }
        }
      }
      if (points.isNotEmpty() && points.all { it.x.isFinite() && it.y.isFinite() }) {
        return RectF(
          points.minOf { it.x }, points.minOf { it.y },
          points.maxOf { it.x }, points.maxOf { it.y },
        )
      }
    }
    if (type != "rect" && type != "ellipse") return bounds
    val radians = Math.toRadians(annotation.optDouble("rotation", 0.0))
    val cosine = abs(cos(radians)).toFloat()
    val sine = abs(sin(radians)).toFloat()
    val width = bounds.width() * cosine + bounds.height() * sine
    val height = bounds.width() * sine + bounds.height() * cosine
    return RectF(
      bounds.centerX() - width / 2f,
      bounds.centerY() - height / 2f,
      bounds.centerX() + width / 2f,
      bounds.centerY() + height / 2f,
    )
  }

  private fun geometryRotationHandlePosition(bounds: RectF, scale: Float): Pair<Float, Float> =
    bounds.centerX() to (bounds.top - dp(ROTATION_HANDLE_GAP_DP) / scale)

  private fun hitGeometryRotationHandle(annotation: JSONObject, point: PagePoint, scale: Float): Boolean {
    if (!isRotatableGeometry(annotation) || scale <= 0f) return false
    val bounds = geometryRotationBounds(annotation) ?: return false
    val handle = geometryRotationHandlePosition(bounds, scale)
    return hypot(point.x - handle.first, point.y - handle.second) <= dp(ROTATION_HANDLE_HIT_DP) / scale
  }

  private fun isRotatableGeometry(annotation: JSONObject): Boolean {
    val type = annotation.optString("type")
    return type in setOf("line", "arrow", "rect", "ellipse", "triangle", "polyline", "angle", "curve", "solution-cover") &&
      (annotation.optJSONObject("crystal") == null || type == "polyline")
  }

  private fun isResizableAnnotation(annotation: JSONObject): Boolean = when (annotation.optString("type")) {
    "line", "arrow", "rect", "ellipse", "triangle", "polyline", "angle", "curve", "solution-cover",
    "text", "exam-question" -> annotation.optJSONObject("crystal") == null
    "image" -> true
    else -> false
  }

  private fun selectionHandlePositions(annotationBounds: RectF, annotation: JSONObject): Map<String, Pair<Float, Float>> {
    val left = annotationBounds.left
    val top = annotationBounds.top
    val right = annotationBounds.right
    val bottom = annotationBounds.bottom
    return if (annotation.optString("type") == "text") {
      mapOf("sw" to (left to bottom), "se" to (right to bottom))
    } else {
      mapOf(
        "nw" to (left to top),
        "ne" to (right to top),
        "sw" to (left to bottom),
        "se" to (right to bottom),
      )
    }
  }

  private fun hitSelectionHandle(annotation: JSONObject, point: PagePoint, scale: Float): String? {
    if (!isResizableAnnotation(annotation) || scale <= 0f) return null
    val bounds = selectionBounds(annotation) ?: return null
    val tolerance = dp(SELECTION_HANDLE_HIT_DP) / scale / 2f
    return selectionHandlePositions(bounds, annotation).entries.firstOrNull { (_, center) ->
      abs(point.x - center.first) <= tolerance && abs(point.y - center.second) <= tolerance
    }?.key
  }

  fun cacheAnnotationAsset(assetId: String, filePath: String): Boolean {
    if (released || assetId.isBlank() || assetId.length > 240 || filePath.length > 2_048) return false
    val directory = runCatching { File(context.cacheDir, "native-pdf-experiment").canonicalFile }.getOrNull() ?: return false
    val file = runCatching { File(filePath).canonicalFile }.getOrNull() ?: return false
    if (file.parentFile != directory || !file.isFile || file.length() !in 1..MAX_ANNOTATION_ASSET_BYTES) return false
    annotationAssetFiles.put(assetId, file)?.takeIf { it != file }?.delete()
    invalidate()
    return true
  }

  private fun pruneUnusedAnnotationAssets() {
    val usedAssetIds = annotationsByPage.values.asSequence().flatten()
      .filter { it.optString("type") == "image" }
      .map { it.optString("assetId") }
      .filter(String::isNotBlank)
      .toSet()
    val unused = annotationAssetFiles.keys.filter { it !in usedAssetIds }
    unused.forEach { assetId ->
      annotationBitmapCache.remove("asset:$assetId")?.let { annotationBitmapBytes -= it.allocationByteCount.toLong() }
      annotationAssetFiles.remove(assetId)?.delete()
    }
  }

  private fun annotationBitmapFor(src: String): Bitmap? {
    annotationBitmapCache[src]?.let { return it }
    val assetFile = if (src.startsWith("asset:")) annotationAssetFiles[src.removePrefix("asset:")] else null
    if (src.startsWith("asset:") && assetFile == null) return null
    if (!released && annotationBitmapRequests.add(src)) {
      runCatching {
        renderWorker.execute {
          val bitmap = assetFile?.let(::decodeNativePdfAnnotationImage) ?: decodeNativePdfAnnotationImage(src)
          mainHandler.post {
            annotationBitmapRequests.remove(src)
            if (released || bitmap == null) return@post
            val bytes = bitmap.allocationByteCount.toLong()
            if (bytes <= annotationBitmapCacheBudgetBytes) {
              annotationBitmapCache[src] = bitmap
              annotationBitmapBytes += bytes
              trimAnnotationBitmapCache()
            }
            invalidate()
          }
        }
      }.onFailure { annotationBitmapRequests.remove(src) }
    }
    return null
  }

  private fun trimAnnotationBitmapCache() {
    while (annotationBitmapBytes > annotationBitmapCacheBudgetBytes && annotationBitmapCache.isNotEmpty()) {
      val oldest = annotationBitmapCache.entries.iterator().next()
      annotationBitmapBytes -= oldest.value.allocationByteCount.toLong()
      annotationBitmapCache.remove(oldest.key)
    }
  }

  private fun beginBookPageTurnGesture(event: MotionEvent, pointerIndex: Int): Boolean {
    if (!bookMode || pointerIndex !in 0 until event.pointerCount || pageSizes.isEmpty()
      || pageSelectionMode != "none" || geometryGuideGesture != null
    ) return false
    val toolType = event.getToolType(pointerIndex)
    if (toolType != MotionEvent.TOOL_TYPE_FINGER
      && toolType != MotionEvent.TOOL_TYPE_STYLUS
    ) return false
    val x = event.getX(pointerIndex)
    val pageIndex = (activePage - 1).coerceIn(0, pageSizes.lastIndex)
    val transform = pageTransform(pageIndex, baseScaleX() * zoom, baseScaleY() * zoom)
    val pageLeft = (frameWidth - transform.displayBounds.width * transform.scaleX) / 2f - scrollXpx
    val pageRight = pageLeft + transform.displayBounds.width * transform.scaleX
    if (x < pageLeft || x > pageRight) return false
    val edgeDistance = min(x - pageLeft, pageRight - x)
    val bookWidth = (pageRight - pageLeft).coerceAtLeast(1f)
    val edgeWidth = when (toolType) {
      MotionEvent.TOOL_TYPE_FINGER -> min(dp(88).toFloat(), max(dp(44).toFloat(), bookWidth * 0.09f))
      else -> min(dp(56).toFloat(), max(dp(28).toFloat(), bookWidth * 0.06f))
    }
    if (edgeDistance !in 0f..edgeWidth) return false
    bookPageTurnGesture = BookPageTurnGesture(
      pointerId = event.getPointerId(pointerIndex),
      startX = x,
      startY = event.getY(pointerIndex),
      startedAt = event.eventTime,
    )
    fling.forceFinished(true)
    parent?.requestDisallowInterceptTouchEvent(true)
    return true
  }

  private fun finishBookPageTurnGesture(event: MotionEvent, cancelled: Boolean) {
    val gesture = bookPageTurnGesture ?: return
    bookPageTurnGesture = null
    parent?.requestDisallowInterceptTouchEvent(false)
    if (cancelled) return
    val pointerIndex = event.findPointerIndex(gesture.pointerId)
      .takeIf { it >= 0 } ?: event.actionIndex.coerceIn(0, event.pointerCount - 1)
    val pageDelta = resolveNativePdfBookPageDelta(
      deltaX = event.getX(pointerIndex) - gesture.startX,
      deltaY = event.getY(pointerIndex) - gesture.startY,
      elapsedMs = (event.eventTime - gesture.startedAt).coerceAtLeast(0L),
      swipeDistancePx = dp(48).toFloat(),
      readingDirection = "rtl",
    ) ?: return
    turnBookPage(pageDelta)
  }

  private fun turnBookPage(pageDelta: Int) {
    if (!bookMode || pageSizes.isEmpty() || pageDelta !in setOf(-1, 1)) return
    val fromPageIndex = (activePage - 1).coerceIn(0, pageSizes.lastIndex)
    val toPageIndex = fromPageIndex + pageDelta
    if (toPageIndex !in pageSizes.indices) return
    fling.forceFinished(true)
    activePage = toPageIndex + 1
    scrollXpx = 0f
    scrollYpx = 0f
    bookPageTurnAnimation = BookPageTurnAnimation(
      fromPageIndex = fromPageIndex,
      toPageIndex = toPageIndex,
      pageDelta = pageDelta,
      startedAt = SystemClock.uptimeMillis(),
    )
    refreshVisiblePages()
    onPageChanged(activePage, pageSizes.size)
    postOnAnimation(bookPageTurnFrame)
  }

  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (miniWhiteboardPlacementActive) {
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          if (!documentReady || pageSizes.isEmpty()) return true
          val pointerIndex = event.actionIndex.coerceIn(0, event.pointerCount - 1)
          val pageIndex = pageAt(scrollYpx + event.getY(pointerIndex)).coerceIn(0, pageSizes.lastIndex)
          val startX = event.getX(pointerIndex)
          val startY = event.getY(pointerIndex)
          val start = pagePoint(pageIndex, startX, startY)
          miniWhiteboardPlacementGesture = MiniWhiteboardPlacementGesture(
            pageIndex,
            event.getPointerId(pointerIndex),
            startX,
            startY,
          )
          miniWhiteboardPlacementPreview = MiniWhiteboardPlacementPreview(start, start)
          parent?.requestDisallowInterceptTouchEvent(true)
          invalidate()
          return true
        }
        MotionEvent.ACTION_MOVE -> {
          val gesture = miniWhiteboardPlacementGesture ?: return true
          val pointerIndex = event.findPointerIndex(gesture.pointerId)
          if (pointerIndex >= 0) {
            val start = pagePoint(gesture.pageIndex, gesture.startX, gesture.startY)
            val end = pagePoint(
              gesture.pageIndex,
              event.getX(pointerIndex),
              event.getY(pointerIndex),
            )
            miniWhiteboardPlacementPreview = MiniWhiteboardPlacementPreview(start, end)
            invalidate()
          }
          return true
        }
        MotionEvent.ACTION_UP -> {
          val gesture = miniWhiteboardPlacementGesture
          if (gesture != null && gesture.pageIndex in pageSizes.indices) {
            val pointerIndex = event.findPointerIndex(gesture.pointerId)
              .takeIf { it >= 0 } ?: event.actionIndex.coerceIn(0, event.pointerCount - 1)
            val start = pagePoint(gesture.pageIndex, gesture.startX, gesture.startY)
            val end = pagePoint(
              gesture.pageIndex,
              event.getX(pointerIndex),
              event.getY(pointerIndex),
            )
            val height = kotlin.math.abs(end.y - start.y)
            val transform = pageTransform(gesture.pageIndex, baseScaleX() * zoom, baseScaleY() * zoom)
            val flowScale = if (pageRotation(gesture.pageIndex) == 90f || pageRotation(gesture.pageIndex) == 270f) {
              transform.scaleX
            } else {
              transform.scaleY
            }
            if (height * flowScale > dp(8) && height >= 24f) {
              val pageHeight = pageSizes[gesture.pageIndex].height.toFloat()
              val flow = NativeMiniWhiteboardLayout.flow(
                pageHeight,
                miniWhiteboardSpecs.filter { it.page == gesture.pageIndex + 1 },
              )
              val sourceY = NativeMiniWhiteboardLayout.sourceYAtDisplayY(minOf(start.y, end.y), flow)
              onMiniWhiteboardPlacement?.invoke(
                gesture.pageIndex + 1,
                (sourceY / pageHeight).coerceIn(0f, 1f),
                height.coerceIn(72f, 4096f),
                pageHeight,
              )
            }
          }
          miniWhiteboardPlacementGesture = null
          miniWhiteboardPlacementPreview = null
          parent?.requestDisallowInterceptTouchEvent(false)
          invalidate()
          return true
        }
        MotionEvent.ACTION_CANCEL -> {
          miniWhiteboardPlacementGesture = null
          miniWhiteboardPlacementPreview = null
          parent?.requestDisallowInterceptTouchEvent(false)
          invalidate()
          return true
        }
        else -> return true
      }
    }
    if (miniWhiteboardFingerPassthrough && event.actionMasked == MotionEvent.ACTION_DOWN) {
      val pointerIndex = event.actionIndex.coerceIn(0, event.pointerCount - 1)
      val toolType = event.getToolType(pointerIndex)
      val stylus = toolType == MotionEvent.TOOL_TYPE_STYLUS || toolType == MotionEvent.TOOL_TYPE_ERASER
      if (!stylus || event.getY(pointerIndex) >= height - miniWhiteboardResizeHandleHeightPx) return false
    }
    if (handleMiniMapTouch(event)) return true
    if (bookPageTurnGesture != null) {
      when (event.actionMasked) {
        MotionEvent.ACTION_MOVE -> return true
        MotionEvent.ACTION_POINTER_DOWN -> {
          bookPageTurnGesture = null
          parent?.requestDisallowInterceptTouchEvent(false)
        }
        MotionEvent.ACTION_UP -> {
          finishBookPageTurnGesture(event, cancelled = false)
          return true
        }
        MotionEvent.ACTION_CANCEL -> {
          finishBookPageTurnGesture(event, cancelled = true)
          return true
        }
      }
    }
    if (event.actionMasked == MotionEvent.ACTION_DOWN
      && beginBookPageTurnGesture(event, event.actionIndex)
    ) return true
    val stylusEvent = containsStylusPointer(event)
    if (!stylusEvent && activeStroke == null && geometryGuideGesture == null && pageSelectionGesture == null) {
      scaleDetector.onTouchEvent(event)
    }
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        pageSelectionGestureConsumed = false
        fling.forceFinished(true)
        velocityTracker?.recycle()
        velocityTracker = VelocityTracker.obtain().also { it.addMovement(event) }
        lastTouchX = event.x
        lastTouchY = event.y
        scaling = false
        if (beginPageSelection(event, event.actionIndex)) return true
        if (beginGeometryGuideAdjustment(event, event.actionIndex)) return true
        if (nativeGeometryDrawingEnabled() && geometryPointerAllowed(event, event.actionIndex)) {
          if (geometryGuide?.optString("tool") == "ruler") {
            activeGestureTool = when (activeTool) {
              "highlight" -> "highlight"
              "pencil" -> "pencil"
              else -> "pen"
            }
            beginStroke(event, event.actionIndex)
          } else {
            beginGeometryGuideDrawing(event, event.actionIndex)
          }
        } else if ((stylusEvent || activeTool == "cover-reveal") && !scaleDetector.isInProgress) {
          beginAnnotationGesture(event, event.actionIndex)
        }
        return true
      }
      MotionEvent.ACTION_POINTER_DOWN -> {
        velocityTracker?.addMovement(event)
        if (pageSelectionGesture == null && beginPageSelection(event, event.actionIndex)) return true
        if (activeStroke == null && geometryGuideGesture == null && nativeGeometryDrawingEnabled()
          && geometryPointerAllowed(event, event.actionIndex)
          && !scaleDetector.isInProgress
        ) {
          if (geometryGuide?.optString("tool") == "ruler") {
            activeGestureTool = when (activeTool) {
              "highlight" -> "highlight"
              "pencil" -> "pencil"
              else -> "pen"
            }
            beginStroke(event, event.actionIndex)
          } else {
            beginGeometryGuideDrawing(event, event.actionIndex)
          }
          return true
        }
        if (activeStroke == null && !scaleDetector.isInProgress && !scaling
          && isStylusPointer(event, event.actionIndex)
        ) {
          beginAnnotationGesture(event, event.actionIndex)
        }
        return true
      }
      MotionEvent.ACTION_MOVE -> {
        velocityTracker?.addMovement(event)
        if (pageSelectionGesture != null) {
          val pointerIndex = event.findPointerIndex(pageSelectionGesture!!.pointerId)
          if (pointerIndex >= 0) {
            val viewX = event.getX(pointerIndex)
            val viewY = event.getY(pointerIndex)
            updatePageSelection(
              pageSelectionGesture!!,
              pagePoint(pageSelectionGesture!!.pageIndex, viewX, viewY),
              viewX,
              viewY,
            )
          }
        } else if (geometryGuideGesture != null) {
          val pointerIndex = event.findPointerIndex(geometryGuideGesture!!.pointerId)
          if (pointerIndex >= 0) updateGeometryGuideAdjustment(
            pagePoint(
              geometryGuideGesture!!.pageIndex,
              event.getX(pointerIndex),
              event.getY(pointerIndex),
            ),
          )
        } else if (coverRevealDrag != null) {
          val pointerIndex = event.findPointerIndex(coverRevealDrag!!.pointerId)
          if (pointerIndex >= 0) updateCoverRevealGesture(event.getX(pointerIndex), event.getY(pointerIndex))
        } else if (activeStroke != null) {
          val pointerIndex = event.findPointerIndex(activeStrokePointerId)
          if (pointerIndex >= 0) {
            for (historyIndex in 0 until event.historySize) {
              appendStrokePoint(
                event.getHistoricalX(pointerIndex, historyIndex),
                event.getHistoricalY(pointerIndex, historyIndex),
                event.getHistoricalPressure(pointerIndex, historyIndex),
                isStylusPointer(event, pointerIndex),
                event.getHistoricalAxisValue(MotionEvent.AXIS_TILT, pointerIndex, historyIndex),
                event.getHistoricalAxisValue(MotionEvent.AXIS_ORIENTATION, pointerIndex, historyIndex),
              )
            }
            appendStrokePoint(
              event.getX(pointerIndex),
              event.getY(pointerIndex),
              event.getPressure(pointerIndex),
              isStylusPointer(event, pointerIndex),
              event.getAxisValue(MotionEvent.AXIS_TILT, pointerIndex),
              event.getAxisValue(MotionEvent.AXIS_ORIENTATION, pointerIndex),
            )
            scheduleSmartShapeRecognition()
            invalidate()
          }
        } else if (activeSelectionLassoPage >= 0) {
          val pointerIndex = event.findPointerIndex(activeStrokePointerId)
          if (pointerIndex >= 0) appendSelectionLassoPoint(
            activeSelectionLassoPage,
            event.getX(pointerIndex),
            event.getY(pointerIndex),
          )
        } else if (activeShapeStart != null) {
          val pointerIndex = event.findPointerIndex(activeStrokePointerId)
          if (pointerIndex >= 0) updateAnnotationGesture(event.getX(pointerIndex), event.getY(pointerIndex))
        } else if (movingAnnotationId != null) {
          val pointerIndex = event.findPointerIndex(activeStrokePointerId)
          if (pointerIndex >= 0) {
            if (resizingAnnotationHandle != null) {
              resizeSelectedAnnotation(event.getX(pointerIndex), event.getY(pointerIndex))
            } else {
              moveSelectedAnnotation(event.getX(pointerIndex), event.getY(pointerIndex))
            }
          }
        } else if (activeGestureTool == "eraser" && stylusEvent) {
          val pointerIndex = (0 until event.pointerCount).firstOrNull { isStylusPointer(event, it) } ?: -1
          if (pointerIndex >= 0) eraseAt(
            event.getX(pointerIndex),
            event.getY(pointerIndex),
            event.getPressure(pointerIndex),
            isStylusPointer(event, pointerIndex),
          )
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
        if (pageSelectionGesture?.pointerId == event.getPointerId(event.actionIndex)) {
          finishPageSelection(event, event.actionIndex)
          return true
        }
        if (geometryGuideGesture?.pointerId == event.getPointerId(event.actionIndex)) {
          finishGeometryGuideAdjustment(cancelled = false)
          return true
        }
        if (coverRevealDrag?.pointerId == event.getPointerId(event.actionIndex)) {
          finishCoverRevealGesture(event.getX(event.actionIndex), event.getY(event.actionIndex), true)
          return true
        }
        if (activeSelectionLassoPage >= 0 && event.getPointerId(event.actionIndex) == activeStrokePointerId) {
          appendSelectionLassoPoint(activeSelectionLassoPage, event.getX(event.actionIndex), event.getY(event.actionIndex))
          finishSelectionLasso()
          return true
        }
        if (activeStroke != null && event.getPointerId(event.actionIndex) == activeStrokePointerId) {
          appendStrokePoint(
            event.getX(event.actionIndex),
            event.getY(event.actionIndex),
            event.getPressure(event.actionIndex),
            isStylusPointer(event, event.actionIndex),
            event.getAxisValue(MotionEvent.AXIS_TILT, event.actionIndex),
            event.getAxisValue(MotionEvent.AXIS_ORIENTATION, event.actionIndex),
          )
          commitStroke()
          return true
        }
        if (activeShapeStart != null || movingAnnotationId != null || activeGestureTool == "eraser") {
          finishAnnotationGesture()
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
        pageSelectionGesture?.let { gesture ->
          finishPageSelection(event, event.findPointerIndex(gesture.pointerId).takeIf { it >= 0 } ?: event.actionIndex)
        }
        if (pageSelectionGestureConsumed) {
          pageSelectionGestureConsumed = false
          velocityTracker?.recycle()
          velocityTracker = null
          return true
        }
        if (geometryGuideGesture != null) {
          finishGeometryGuideAdjustment(cancelled = false)
        }
        if (geometryGuideGestureConsumed) {
          geometryGuideGestureConsumed = false
          velocityTracker?.recycle()
          velocityTracker = null
          return true
        }
        if (coverRevealDrag != null) {
          val pointerIndex = event.findPointerIndex(coverRevealDrag!!.pointerId).takeIf { it >= 0 } ?: event.actionIndex
          finishCoverRevealGesture(event.getX(pointerIndex), event.getY(pointerIndex), true)
          velocityTracker?.recycle()
          velocityTracker = null
          refreshVisiblePages()
          flushViewportState()
          return true
        }
        if (activeGestureTool == "cover-reveal") {
          activeGestureTool = activeTool
          activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
        }
        var flingStarted = false
        velocityTracker?.addMovement(event)
        if (activeSelectionLassoPage >= 0) {
          val pointerIndex = event.findPointerIndex(activeStrokePointerId).takeIf { it >= 0 } ?: event.actionIndex
          appendSelectionLassoPoint(activeSelectionLassoPage, event.getX(pointerIndex), event.getY(pointerIndex))
          finishSelectionLasso()
        } else if (activeStroke != null) {
          val pointerIndex = event.findPointerIndex(activeStrokePointerId).takeIf { it >= 0 } ?: event.actionIndex
          appendStrokePoint(
            event.getX(pointerIndex),
            event.getY(pointerIndex),
            event.getPressure(pointerIndex),
            isStylusPointer(event, pointerIndex),
            event.getAxisValue(MotionEvent.AXIS_TILT, pointerIndex),
            event.getAxisValue(MotionEvent.AXIS_ORIENTATION, pointerIndex),
          )
          commitStroke()
        } else if (activeShapeStart != null || movingAnnotationId != null || activeGestureTool == "eraser"
          || activeGestureTool == "text" || activeGestureTool == "exam-question"
        ) {
          finishAnnotationGesture(event.x, event.y)
        } else if (!stylusEvent && !scaleDetector.isInProgress && !scaling) {
          velocityTracker?.computeCurrentVelocity(1000, MAX_FLING_VELOCITY)
          val velocityY = -(velocityTracker?.yVelocity ?: 0f).roundToInt()
          if (abs(velocityY) > MIN_FLING_VELOCITY) {
            flingStarted = true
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
        if (!flingStarted) flushViewportState()
        return true
      }
      MotionEvent.ACTION_CANCEL -> {
        pageSelectionGesture = null
        pageSelectionGestureConsumed = false
        invalidate()
        finishGeometryGuideAdjustment(cancelled = true)
        geometryGuideGestureConsumed = false
        cancelCoverRevealGesture()
        cancelEraserGesture()
        cancelStroke()
        activeSelectionLasso.clear()
        activeSelectionLassoPage = -1
        activeShapeDraft = null
        activeShapeStart = null
        activeShapeCurrent = null
        activeShapePageIndex = -1
        val pageIndex = selectedAnnotationPage
        val objects = annotationsByPage[pageIndex]
        movingAnnotationOriginals.forEach { (id, original) ->
          val index = objects?.indexOfFirst { it.optString("id") == id } ?: -1
          if (index >= 0 && objects != null) objects[index] = original
        }
        if (movingAnnotationOriginals.isEmpty()) movingAnnotationOriginal?.let { original ->
          val index = objects?.indexOfFirst { it.optString("id") == original.optString("id") } ?: -1
          if (index >= 0 && objects != null) objects[index] = original
        }
        movingAnnotationId = null
        movingAnnotationIds = emptySet()
        movingAnnotationOriginals = emptyMap()
        movingAnnotationStart = null
        movingAnnotationLast = null
        movingAnnotationOriginal = null
        movingAnnotationStartBounds = null
        resizingAnnotationHandle = null
        eraserLastPoint = null
        velocityTracker?.recycle()
        velocityTracker = null
        refreshVisiblePages()
        flushViewportState()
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

  private fun geometryPointerAllowed(event: MotionEvent, pointerIndex: Int): Boolean {
    if (pointerIndex !in 0 until event.pointerCount) return false
    return when (event.getToolType(pointerIndex)) {
      MotionEvent.TOOL_TYPE_STYLUS, MotionEvent.TOOL_TYPE_ERASER, MotionEvent.TOOL_TYPE_MOUSE -> true
      MotionEvent.TOOL_TYPE_FINGER -> geometryAllowTouch
      else -> false
    }
  }

  private fun pageSelectionPointerAllowed(event: MotionEvent, pointerIndex: Int): Boolean {
    if (pointerIndex !in 0 until event.pointerCount) return false
    return when (event.getToolType(pointerIndex)) {
      MotionEvent.TOOL_TYPE_STYLUS, MotionEvent.TOOL_TYPE_ERASER, MotionEvent.TOOL_TYPE_MOUSE -> true
      MotionEvent.TOOL_TYPE_FINGER -> pageSelectionAllowTouch
      else -> false
    }
  }

  private fun beginPageSelection(event: MotionEvent, pointerIndex: Int): Boolean {
    if (pageSelectionMode == "none" || !pageSelectionPointerAllowed(event, pointerIndex)
      || pageSizes.isEmpty()
    ) return false
    val pageIndex = pageAt(scrollYpx + event.getY(pointerIndex)).coerceIn(0, pageSizes.lastIndex)
    val point = pagePoint(pageIndex, event.getX(pointerIndex), event.getY(pointerIndex))
    val pageSize = pageSizes[pageIndex]
    pageSelectionGesture = PageSelectionGesture(
      mode = pageSelectionMode,
      shape = pageSelectionShape,
      pointerId = event.getPointerId(pointerIndex),
      pageIndex = pageIndex,
      pageWidth = pageSize.width,
      pageHeight = pageSize.height,
      start = point,
      startViewX = event.getX(pointerIndex),
      startViewY = event.getY(pointerIndex),
      currentViewX = event.getX(pointerIndex),
      currentViewY = event.getY(pointerIndex),
      points = mutableListOf(point.x, point.y),
    )
    pageSelectionGestureConsumed = true
    fling.forceFinished(true)
    invalidate()
    return true
  }

  private fun updatePageSelection(
    gesture: PageSelectionGesture,
    point: PagePoint,
    viewX: Float,
    viewY: Float,
  ) {
    gesture.currentViewX = viewX
    gesture.currentViewY = viewY
    if (gesture.shape == "rectangle") {
      gesture.points.clear()
      val left = min(gesture.startViewX, viewX)
      val top = min(gesture.startViewY, viewY)
      val right = max(gesture.startViewX, viewX)
      val bottom = max(gesture.startViewY, viewY)
      val transform = pageTransform(gesture.pageIndex, baseScaleX() * zoom, baseScaleY() * zoom)
      val pageLeft = (frameWidth - transform.displayBounds.width * transform.scaleX) / 2f
      transform.viewportRectangleToPdf(
        left,
        top,
        right,
        bottom,
        pageLeft,
        pageTop(gesture.pageIndex),
        scrollXpx,
        scrollYpx,
      ).forEach { pagePoint ->
        gesture.points.add(pagePoint.x)
        gesture.points.add(pagePoint.y)
      }
    } else {
      val previousX = gesture.points.getOrNull(gesture.points.size - 2) ?: gesture.start.x
      val previousY = gesture.points.lastOrNull() ?: gesture.start.y
      if (hypot(point.x - previousX, point.y - previousY) > 1.5f) {
        gesture.points.add(point.x)
        gesture.points.add(point.y)
      }
      if (gesture.points.size > 2_400) {
        val reduced = mutableListOf<Float>()
        var index = 0
        while (index + 1 < gesture.points.size) {
          if (index % 6 == 0) {
            reduced.add(gesture.points[index])
            reduced.add(gesture.points[index + 1])
          }
          index += 2
        }
        val lastX = gesture.points[gesture.points.size - 2]
        val lastY = gesture.points.last()
        if (reduced.takeLast(2) != listOf(lastX, lastY)) {
          reduced.add(lastX)
          reduced.add(lastY)
        }
        gesture.points.clear()
        gesture.points.addAll(reduced)
      }
    }
    invalidate()
  }

  private fun finishPageSelection(cancelled: Boolean) {
    val gesture = pageSelectionGesture ?: return
    pageSelectionGesture = null
    if (cancelled) {
      invalidate()
      return
    }
    val rawPoints = gesture.points.toList()
    if (rawPoints.size < 6 || rawPoints.size % 2 != 0) {
      invalidate()
      return
    }
    val points = rawPoints.mapIndexed { index, value ->
      value.coerceIn(0f, if (index % 2 == 0) gesture.pageWidth.toFloat() else gesture.pageHeight.toFloat())
    }
    val xs = points.filterIndexed { index, _ -> index % 2 == 0 }
    val ys = points.filterIndexed { index, _ -> index % 2 == 1 }
    val width = (xs.maxOrNull() ?: 0f) - (xs.minOrNull() ?: 0f)
    val height = (ys.maxOrNull() ?: 0f) - (ys.minOrNull() ?: 0f)
    if (width * height >= 16f) {
      pageSelectionListener?.invoke(
        gesture.pageIndex + 1,
        gesture.mode,
        points,
        gesture.pageWidth,
        gesture.pageHeight,
      )
    }
    invalidate()
  }

  private fun finishPageSelection(event: MotionEvent, pointerIndex: Int) {
    val gesture = pageSelectionGesture ?: return
    if (pointerIndex in 0 until event.pointerCount) {
      val viewX = event.getX(pointerIndex)
      val viewY = event.getY(pointerIndex)
      updatePageSelection(gesture, pagePoint(gesture.pageIndex, viewX, viewY), viewX, viewY)
    }
    finishPageSelection(cancelled = false)
  }

  private fun nativeGeometryDrawingEnabled(): Boolean {
    val guide = geometryGuide ?: return false
    return geometryInputMode == "write" && guide.optString("tool") in setOf("ruler", "protractor", "compass")
      && guide.optBoolean("visible", false)
      && guide.optBoolean("locked", false)
      && guide.optString("mode") == "draw"
  }

  private fun beginGeometryGuideAdjustment(event: MotionEvent, pointerIndex: Int): Boolean {
    val guide = geometryGuide ?: return false
    if (geometryInputMode != "write" || !geometryPointerAllowed(event, pointerIndex)
      || guide.optString("tool") !in setOf("ruler", "protractor", "compass")
      || !guide.optBoolean("visible", false) || pageSizes.isEmpty()
    ) return false
    if (guide.optBoolean("locked", false)) return false
    if (guide.optString("mode") != "adjust"
      && guide.optString("placement") !in setOf("vertex", "center", "radius")
    ) return false
    val pageIndex = pageAt(scrollYpx + event.getY(pointerIndex)).coerceIn(0, pageSizes.lastIndex)
    if (pageIndex != activePage - 1) return false
    val point = pagePoint(pageIndex, event.getX(pointerIndex), event.getY(pointerIndex))
    val tool = guide.optString("tool")
    val instrument = guide.optJSONObject(tool) ?: return false
    val x = instrument.optDouble("x", Double.NaN).toFloat()
    val y = instrument.optDouble("y", Double.NaN).toFloat()
    val angle = instrument.optDouble("angle", 0.0).toFloat()
    val length = when (tool) {
      "ruler" -> instrument.optDouble("length", Double.NaN).toFloat()
      "compass" -> instrument.optDouble("radius", Double.NaN).toFloat()
      else -> min(pageSizes[pageIndex].width, pageSizes[pageIndex].height) * 0.23f
    }
    if (!x.isFinite() || !y.isFinite() || !length.isFinite() || !angle.isFinite()) return false
    val scale = (baseScale() * zoom).coerceAtLeast(0.01f)
    val tolerance = dp(24) / scale
    val placement = guide.optString("placement", "")
    val kind = when {
      placement == "vertex" && tool == "protractor" -> "place-vertex"
      placement == "center" && tool == "compass" -> "place-center"
      placement == "radius" && tool == "compass" -> "place-radius"
      tool == "ruler" -> {
        val radians = Math.toRadians(angle.toDouble())
        val dx = point.x - x
        val dy = point.y - y
        val localX = dx * cos(radians).toFloat() + dy * sin(radians).toFloat()
        val localY = -dx * sin(radians).toFloat() + dy * cos(radians).toFloat()
        when {
          hypot(localX - length / 2f, localY) <= tolerance -> "length"
          hypot(localX, localY + 42f / scale) <= tolerance -> "rotate"
          abs(localX) <= length / 2f && abs(localY) <= 23f / scale -> "move"
          else -> return false
        }
      }
      tool == "protractor" -> {
        val radians = Math.toRadians(angle.toDouble())
        val dx = point.x - x
        val dy = point.y - y
        val localX = dx * cos(radians).toFloat() + dy * sin(radians).toFloat()
        val localY = -dx * sin(radians).toFloat() + dy * cos(radians).toFloat()
        when {
          hypot(localX, localY) <= tolerance -> "move-protractor"
          hypot(localX, localY + length + 24f / scale) <= tolerance -> "rotate-protractor"
          localY <= tolerance && hypot(localX, localY) <= length -> "move-protractor"
          else -> return false
        }
      }
      tool == "compass" -> {
        when {
          hypot(point.x - (x + length), point.y - y) <= tolerance -> "radius-compass"
          hypot(point.x - x, point.y - y) <= tolerance -> "move-compass"
          abs(hypot(point.x - x, point.y - y) - length) <= tolerance -> "move-compass"
          else -> return false
        }
      }
      else -> return false
    }
    val startAngle = if (tool == "compass" && kind == "draw-compass") {
      atan2((point.y - y).toDouble(), (point.x - x).toDouble())
    } else 0.0
    geometryGuideGesture = GeometryGuideGesture(
      kind = kind,
      tool = tool,
      pointerId = event.getPointerId(pointerIndex),
      pageIndex = pageIndex,
      start = point,
      startX = x,
      startY = y,
      startAngle = angle,
      startLength = length,
      originalGuideJson = guide.toString(),
      current = point,
      lastAngle = startAngle,
      compassStartAngle = startAngle,
    )
    geometryGuideGestureConsumed = true
    fling.forceFinished(true)
    return true
  }

  private fun beginGeometryGuideDrawing(event: MotionEvent, pointerIndex: Int): Boolean {
    val guide = geometryGuide ?: return false
    if (!nativeGeometryDrawingEnabled() || !geometryPointerAllowed(event, pointerIndex) || pageSizes.isEmpty()) return false
    val pageIndex = pageAt(scrollYpx + event.getY(pointerIndex)).coerceIn(0, pageSizes.lastIndex)
    if (pageIndex != activePage - 1) return false
    val point = pagePoint(pageIndex, event.getX(pointerIndex), event.getY(pointerIndex))
    val tool = guide.optString("tool")
    val instrument = guide.optJSONObject(tool) ?: return false
    val x = instrument.optDouble("x", Double.NaN).toFloat()
    val y = instrument.optDouble("y", Double.NaN).toFloat()
    if (!x.isFinite() || !y.isFinite()) return false
    when (tool) {
      "protractor" -> if (!instrument.optBoolean("vertexReady", false)) return false
      "compass" -> if (!instrument.optBoolean("centerReady", false) || !instrument.optBoolean("radiusReady", false)) return false
      else -> return false
    }
    val startAngle = atan2((point.y - y).toDouble(), (point.x - x).toDouble())
    geometryGuideGesture = GeometryGuideGesture(
      kind = if (tool == "protractor") "draw-protractor" else "draw-compass",
      tool = tool,
      pointerId = event.getPointerId(pointerIndex),
      pageIndex = pageIndex,
      start = point,
      startX = x,
      startY = y,
      startAngle = instrument.optDouble("angle", 0.0).toFloat(),
      startLength = instrument.optDouble("radius", 0.0).toFloat(),
      originalGuideJson = guide.toString(),
      current = point,
      lastAngle = startAngle,
      compassStartAngle = startAngle,
      points = listOf(point.x, point.y),
    )
    geometryGuideGestureConsumed = true
    fling.forceFinished(true)
    return true
  }

  private fun updateGeometryGuideAdjustment(point: PagePoint) {
    val gesture = geometryGuideGesture ?: return
    val guide = geometryGuide ?: return
    val scale = (baseScale() * zoom).coerceAtLeast(0.01f)
    val instrument = guide.optJSONObject(gesture.tool) ?: return
    var x = gesture.startX
    var y = gesture.startY
    var angle = gesture.startAngle
    var length = gesture.startLength
    when (gesture.kind) {
      "move" -> {
        x += point.x - gesture.start.x
        y += point.y - gesture.start.y
      }
      "length" -> {
        val radians = Math.toRadians(gesture.startAngle.toDouble())
        val projection = (point.x - gesture.startX) * cos(radians).toFloat() +
          (point.y - gesture.startY) * sin(radians).toFloat()
        length = max(70f / scale, projection * 2f)
      }
      "rotate" -> {
        val degrees = Math.toDegrees(atan2((point.y - gesture.startY).toDouble(), (point.x - gesture.startX).toDouble())).toFloat()
        angle = snapGeometryAngle(degrees, guide)
      }
      "move-protractor" -> {
        x += point.x - gesture.start.x
        y += point.y - gesture.start.y
      }
      "rotate-protractor" -> {
        val degrees = Math.toDegrees(atan2((point.y - gesture.startY).toDouble(), (point.x - gesture.startX).toDouble())).toFloat() + 90f
        angle = snapGeometryAngle(degrees, guide)
      }
      "move-compass" -> {
        x += point.x - gesture.start.x
        y += point.y - gesture.start.y
      }
      "radius-compass", "place-radius" -> {
        length = max(12f / scale, hypot(point.x - gesture.startX, point.y - gesture.startY))
      }
      "place-vertex", "place-center" -> {
        x = point.x
        y = point.y
      }
      "draw-protractor" -> {
        val dx = point.x - gesture.startX
        val dy = point.y - gesture.startY
        val distance = hypot(dx, dy)
        var angleFromVertex = atan2(dy.toDouble(), dx.toDouble()) - Math.toRadians(gesture.startAngle.toDouble())
        var degrees = ((-angleFromVertex * 180.0 / Math.PI) % 360.0 + 360.0) % 360.0
        if (degrees > 180.0) degrees = 360.0 - degrees
        if (guide.optBoolean("snap", true)) {
          val step = geometrySnapStep(guide)
          degrees = (degrees / step).roundToInt() * step.toDouble()
        }
        angleFromVertex = Math.toRadians(gesture.startAngle.toDouble()) - Math.toRadians(degrees)
        gesture.current = PagePoint(
          gesture.startX + cos(angleFromVertex).toFloat() * distance,
          gesture.startY + sin(angleFromVertex).toFloat() * distance,
        )
        invalidate()
        return
      }
      "draw-compass" -> {
        val currentAngle = atan2((point.y - gesture.startY).toDouble(), (point.x - gesture.startX).toDouble())
        gesture.sweep += shortestAngleDelta(gesture.lastAngle, currentAngle)
        gesture.lastAngle = currentAngle
        val count = max(12, kotlin.math.ceil(abs(gesture.sweep) * 20.0).toInt())
        val compassX = instrument.optDouble("x", 0.0)
        val compassY = instrument.optDouble("y", 0.0)
        val radius = instrument.optDouble("radius", 0.0)
        gesture.points = (0..count).flatMap { index ->
          val current = gesture.compassStartAngle + gesture.sweep * index / count
          listOf(
            (compassX + radius * cos(current)).toFloat(),
            (compassY + radius * sin(current)).toFloat(),
          )
        }
        gesture.current = point
        invalidate()
        return
      }
    }
    gesture.current = point
    val updated = JSONObject(guide.toString())
    val updatedInstrument = JSONObject(instrument.toString())
    when (gesture.kind) {
      "move", "length", "rotate", "move-protractor", "rotate-protractor", "move-compass",
      "radius-compass", "place-vertex", "place-center", "place-radius" -> {
        updatedInstrument.put("x", x.toDouble())
        updatedInstrument.put("y", y.toDouble())
        if (gesture.tool == "ruler") {
          updatedInstrument.put("length", length.toDouble())
          updatedInstrument.put("angle", angle.toDouble())
        } else if (gesture.tool == "protractor") {
          updatedInstrument.put("angle", angle.toDouble())
          if (gesture.kind == "place-vertex") {
            updatedInstrument.put("vertexReady", true)
            updatedInstrument.put("rays", JSONArray())
          }
        } else {
          updatedInstrument.put("radius", length.toDouble())
          if (gesture.kind == "radius-compass" || gesture.kind == "place-radius") updatedInstrument.put("radiusReady", true)
          if (gesture.kind == "place-center") {
            updatedInstrument.put("centerReady", true)
            updatedInstrument.put("radiusReady", false)
          }
        }
        updated.put(gesture.tool, updatedInstrument)
        geometryGuide = updated
      }
    }
    invalidate()
  }

  private fun snapGeometryAngle(degrees: Float, guide: JSONObject): Float {
    if (!guide.optBoolean("snap", true)) return ((degrees % 360f) + 360f) % 360f
    val step = geometrySnapStep(guide)
    val snapped = ((degrees / step).roundToInt() * step % 360 + 360) % 360
    return snapped.toFloat()
  }

  private fun geometrySnapStep(guide: JSONObject): Int =
    guide.optInt("snapStep", 15).takeIf { it in setOf(5, 15, 30, 45, 90) } ?: 15

  private fun shortestAngleDelta(from: Double, to: Double): Double =
    atan2(kotlin.math.sin(to - from), kotlin.math.cos(to - from))

  private fun finishGeometryGuideAdjustment(cancelled: Boolean) {
    val gesture = geometryGuideGesture ?: return
    geometryGuideGesture = null
    if (cancelled) {
      if (gesture.originalGuideJson.isNotBlank()) {
        geometryGuide = runCatching { JSONObject(gesture.originalGuideJson) }.getOrNull()
      }
      invalidate()
      return
    }
    var guide = geometryGuide ?: return
    when (gesture.kind) {
      "place-vertex", "place-center", "place-radius" -> {
        guide = JSONObject(guide.toString()).put("placement", JSONObject.NULL)
        geometryGuide = guide
      }
      "draw-protractor" -> {
        val distance = hypot(gesture.current.x - gesture.startX, gesture.current.y - gesture.startY)
        if (distance > 2f / (baseScale() * zoom).coerceAtLeast(0.01f)) {
          val degrees = Math.toDegrees(atan2(
            (gesture.current.y - gesture.startY).toDouble(),
            (gesture.current.x - gesture.startX).toDouble(),
          )).roundToInt()
          val protractor = JSONObject(guide.optJSONObject("protractor")?.toString() ?: return)
          val rays = protractor.optJSONArray("rays") ?: JSONArray()
          val nextRays = JSONArray()
          if (rays.length() > 0) nextRays.put(rays.optInt(rays.length() - 1))
          nextRays.put(degrees)
          protractor.put("rays", nextRays)
          guide = JSONObject(guide.toString()).put("protractor", protractor)
          geometryGuide = guide
          val line = JSONObject()
            .put("id", UUID.randomUUID().toString())
            .put("type", "line")
            .put("color", activeColor)
            .put("width", activeWidth)
            .put("x1", gesture.startX)
            .put("y1", gesture.startY)
            .put("x2", gesture.current.x)
            .put("y2", gesture.current.y)
          commitGeometryAnnotation(gesture.pageIndex, line)
        }
      }
      "draw-compass" -> {
        if (abs(gesture.sweep) > 0.08) {
          val compass = guide.optJSONObject("compass") ?: return
          val x = compass.optDouble("x", 0.0)
          val y = compass.optDouble("y", 0.0)
          val radius = compass.optDouble("radius", 0.0)
          val annotation = if (compass.optString("drawType") == "circle") {
            JSONObject()
              .put("id", UUID.randomUUID().toString())
              .put("type", "ellipse")
              .put("color", activeColor)
              .put("width", activeWidth)
              .put("x1", x - radius).put("y1", y - radius)
              .put("x2", x + radius).put("y2", y + radius)
          } else {
            val points = JSONArray()
            gesture.points.forEach { points.put(it.toDouble()) }
            JSONObject()
              .put("id", UUID.randomUUID().toString())
              .put("type", "polyline")
              .put("color", activeColor)
              .put("width", activeWidth)
              .put("points", points)
          }
          commitGeometryAnnotation(gesture.pageIndex, annotation)
        }
      }
    }
    invalidate()
    geometryGuideListener?.invoke(guide.toString())
  }

  private fun commitGeometryAnnotation(pageIndex: Int, annotation: JSONObject) {
    if (pageIndex !in pageSizes.indices) return
    annotationsByPage.getOrPut(pageIndex) { mutableListOf() }.add(annotation)
    emitUpsert(pageIndex, annotation)
  }

  private fun beginAnnotationGesture(event: MotionEvent, pointerIndex: Int) {
    if (!documentReady || pageSizes.isEmpty() || pointerIndex !in 0 until event.pointerCount) return
    val pageIndex = pageAt(scrollYpx + event.getY(pointerIndex)).coerceIn(0, pageSizes.lastIndex)
    val point = pagePoint(pageIndex, event.getX(pointerIndex), event.getY(pointerIndex))
    activeStrokePointerId = event.getPointerId(pointerIndex)
    val tool = if (event.getToolType(pointerIndex) == MotionEvent.TOOL_TYPE_ERASER) "eraser" else activeTool
    activeGestureTool = tool
    when (tool) {
      "pen", "pencil", "highlight" -> beginStroke(event, pointerIndex)
      "select" -> {
        val scale = (baseScale() * zoom).coerceAtLeast(0.01f)
        val previouslySelected = if (selectedAnnotationPage == pageIndex) {
          annotationsByPage[pageIndex]?.firstOrNull { it.optString("id") == selectedAnnotationId }
        } else null
        val hit = hitAnnotation(pageIndex, point)
        val selectedForDoubleTap = previouslySelected
        if (selectedForDoubleTap != null &&
          selectedForDoubleTap.optString("type") in setOf("text", "image", "exam-question") &&
          hit?.optString("id") == selectedForDoubleTap.optString("id") &&
          lastTextTapId == selectedForDoubleTap.optString("id") &&
          event.eventTime - lastTextTapTime in 1..TEXT_EDIT_DOUBLE_TAP_MS
        ) {
          lastTextTapId = null
          lastTextTapTime = 0L
          if (selectedForDoubleTap.optString("type") == "text") showTextEditor(pageIndex, selectedForDoubleTap)
          else if (selectedForDoubleTap.optString("type") == "image") showImageCropEditor(pageIndex, selectedForDoubleTap)
          else showExamQuestionEditor(pageIndex, selectedForDoubleTap)
          return
        }
        val canResizeSelected = selectedAnnotationIds.size <= 1
        val rotateImage = previouslySelected?.takeIf { canResizeSelected }
          ?.let { hitImageRotationHandle(it, point, scale) } == true
        val rotateGeometry = previouslySelected?.takeIf { canResizeSelected && !rotateImage }
          ?.let { hitGeometryRotationHandle(it, point, scale) } == true
        val resizeHandle = previouslySelected?.takeIf { canResizeSelected }?.takeUnless { rotateImage || rotateGeometry }
          ?.let { hitSelectionHandle(it, point, scale) }
        if (previouslySelected != null && (rotateImage || rotateGeometry || resizeHandle != null)) {
          selectedAnnotationId = previouslySelected.optString("id")
          selectedAnnotationIds.clear()
          selectedAnnotationIds.add(selectedAnnotationId!!)
          movingAnnotationId = selectedAnnotationId
          movingAnnotationIds = setOf(selectedAnnotationId!!)
          movingAnnotationOriginal = JSONObject(previouslySelected.toString())
          movingAnnotationOriginals = mapOf(selectedAnnotationId!! to JSONObject(previouslySelected.toString()))
          movingAnnotationStartBounds = if (rotateImage) annotationBounds(previouslySelected) else selectionBounds(previouslySelected)
          resizingAnnotationHandle = when {
            rotateImage -> "rotate"
            rotateGeometry -> "rotate-geometry"
            else -> resizeHandle
          }
          movingAnnotationStart = point
          movingAnnotationLast = point
          notifySelectionChanged(pageIndex)
          invalidate()
          return
        }
        if (hit == null) {
          smartShapeSelectionReturnStyle?.let { returnStyle ->
            selectedAnnotationId = null
            selectedAnnotationPage = -1
            selectedAnnotationIds.clear()
            activeSelectionLassoPage = -1
            activeSelectionLasso.clear()
            movingAnnotationId = null
            movingAnnotationIds = emptySet()
            movingAnnotationOriginals = emptyMap()
            notifySelectionChanged(pageIndex)
            activeTool = returnStyle.tool
            activeGestureTool = returnStyle.tool
            activeColor = returnStyle.color
            activeWidth = returnStyle.width
            activeBrush = returnStyle.brush
            activeBrushPresetId = returnStyle.brushPresetId.orEmpty()
            activeOpacity = returnStyle.opacity
            pressureSensitivity = returnStyle.pressureSensitivity
            smartShapeSelectionReturnStyle = null
            onActiveToolChanged?.invoke(returnStyle.tool, null)
            invalidate()
            return
          }
          selectedAnnotationId = null
          selectedAnnotationPage = -1
          selectedAnnotationIds.clear()
          notifySelectionChanged(pageIndex)
          activeSelectionLassoPage = pageIndex
          activeSelectionLasso.clear()
          activeSelectionLasso.add(point)
          movingAnnotationId = null
          movingAnnotationIds = emptySet()
          movingAnnotationOriginals = emptyMap()
          invalidate()
          return
        }
        val keepMultiSelection = hit.optString("id") in selectedAnnotationIds &&
          selectedAnnotationPage == pageIndex && selectedAnnotationIds.size > 1
        if (!keepMultiSelection) {
          selectedAnnotationIds.clear()
          val groupId = hit.optString("groupId").takeIf { it.isNotBlank() }
          val groupMembers = if (groupId == null) emptyList() else annotationsByPage[pageIndex].orEmpty()
            .filter { !it.optBoolean("hidden", false) && it.optString("groupId") == groupId }
          if (groupMembers.size > 1) selectedAnnotationIds.addAll(groupMembers.map { it.optString("id") })
          else selectedAnnotationIds.add(hit.optString("id"))
        }
        selectedAnnotationId = hit?.optString("id")
        selectedAnnotationPage = pageIndex
        hit?.let { selected ->
          activeColor = selected.optString("color", activeColor)
          activeWidth = if (selected.optString("type") == "text") {
            selected.optDouble("size", activeWidth.toDouble()).toFloat()
          } else selected.optDouble("width", activeWidth.toDouble()).toFloat()
        }
        movingAnnotationId = hit?.optString("id")
        movingAnnotationIds = if (keepMultiSelection) selectedAnnotationIds.toSet() else setOf(hit.optString("id"))
        movingAnnotationOriginal = hit?.let { JSONObject(it.toString()) }
        movingAnnotationOriginals = annotationsByPage[pageIndex].orEmpty()
          .filter { it.optString("id") in movingAnnotationIds }
          .associate { it.optString("id") to JSONObject(it.toString()) }
        movingAnnotationStartBounds = hit?.let(::annotationBounds)
        resizingAnnotationHandle = null
        movingAnnotationStart = point
        movingAnnotationLast = point
        notifySelectionChanged(pageIndex)
        if (hit.optString("type") in setOf("text", "image", "exam-question")) {
          lastTextTapId = hit.optString("id")
          lastTextTapTime = event.eventTime
        } else {
          lastTextTapId = null
          lastTextTapTime = 0L
        }
        invalidate()
      }
      "eraser" -> {
        eraserLastPoint = point
        eraseAt(
          event.getX(pointerIndex),
          event.getY(pointerIndex),
          event.getPressure(pointerIndex),
          isStylusPointer(event, pointerIndex),
        )
      }
      "cover-reveal" -> revealCoverAt(
        pageIndex,
        point,
        event.getX(pointerIndex),
        event.getY(pointerIndex),
        event.getPointerId(pointerIndex),
        isStylusPointer(event, pointerIndex),
      )
      "exam-answer" -> selectExamAnswerAt(pageIndex, point, false)
      "exam-reveal" -> selectExamAnswerAt(pageIndex, point, true)
      else -> {
        activeShapeStart = point
        activeShapeCurrent = point
        activeShapePageIndex = pageIndex
        if (tool == "text" || tool == "exam-question") {
          invalidate()
          return
        }
        activeShapeDraft = runCatching {
          applyActiveShapeStyle(
            NativePdfShapes.create(tool, point.x, point.y, point.x, point.y, activeColor, activeWidth),
          )
        }.getOrNull()
        invalidate()
      }
    }
  }

  private fun updateAnnotationGesture(viewX: Float, viewY: Float) {
    val start = activeShapeStart ?: return
    val pageIndex = activeShapePageIndex
    if (pageIndex !in pageSizes.indices) return
    val current = pagePoint(pageIndex, viewX, viewY)
    activeShapeCurrent = current
    activeShapeDraft = runCatching {
      applyActiveShapeStyle(
        NativePdfShapes.create(activeGestureTool, start.x, start.y, current.x, current.y, activeColor, activeWidth),
      )
    }.getOrNull()
    invalidate()
  }

  private fun appendSelectionLassoPoint(pageIndex: Int, viewX: Float, viewY: Float) {
    if (pageIndex != activeSelectionLassoPage || pageIndex !in pageSizes.indices) return
    val point = pagePoint(pageIndex, viewX, viewY)
    val last = activeSelectionLasso.lastOrNull()
    if (last == null || hypot(point.x - last.x, point.y - last.y) >= dp(2) / (baseScale() * zoom).coerceAtLeast(0.01f)) {
      activeSelectionLasso.add(point)
      invalidate()
    }
  }

  private fun finishSelectionLasso() {
    val pageIndex = activeSelectionLassoPage
    val polygon = activeSelectionLasso.toList()
    if (pageIndex in pageSizes.indices && polygon.size >= 3) {
      val objects = annotationsByPage[pageIndex].orEmpty()
      val ids = objects.asSequence()
        .filterNot { it.optBoolean("hidden", false) }
        .filter { selectionBounds(it)?.let { bounds -> annotationIntersectsLasso(bounds, polygon) } == true }
        .map { it.optString("id") }
        .filter(String::isNotBlank)
        .toCollection(linkedSetOf())
      val groupIds = objects.asSequence()
        .filter { it.optString("id") in ids }
        .map { it.optString("groupId") }
        .filter(String::isNotBlank)
        .toSet()
      objects.asSequence()
        .filterNot { it.optBoolean("hidden", false) }
        .filter { it.optString("groupId") in groupIds }
        .map { it.optString("id") }
        .filter(String::isNotBlank)
        .forEach(ids::add)
      selectedAnnotationIds.clear()
      selectedAnnotationIds.addAll(ids)
      selectedAnnotationId = ids.firstOrNull()
      selectedAnnotationPage = if (ids.isEmpty()) -1 else pageIndex
      notifySelectionChanged(pageIndex)
    }
    activeSelectionLasso.clear()
    activeSelectionLassoPage = -1
    activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
    activeGestureTool = activeTool
    invalidate()
  }

  private fun annotationIntersectsLasso(bounds: RectF, polygon: List<PagePoint>): Boolean {
    val corners = listOf(
      PagePoint(bounds.left, bounds.top),
      PagePoint(bounds.right, bounds.top),
      PagePoint(bounds.right, bounds.bottom),
      PagePoint(bounds.left, bounds.bottom),
      PagePoint(bounds.centerX(), bounds.centerY()),
    )
    return corners.any { pointInPolygon(it, polygon) } ||
      polygon.any { bounds.contains(it.x, it.y) }
  }

  private fun pointInPolygon(point: PagePoint, polygon: List<PagePoint>): Boolean {
    var inside = false
    var previous = polygon.last()
    for (current in polygon) {
      if ((current.y > point.y) != (previous.y > point.y)) {
        val verticalSpan = previous.y - current.y
        if (abs(verticalSpan) > 1e-6f) {
          val crossingX = (previous.x - current.x) * (point.y - current.y) / verticalSpan + current.x
          if (point.x < crossingX) inside = !inside
        }
      }
      previous = current
    }
    return inside
  }

  private fun notifySelectionChanged(pageIndex: Int) {
    val ids = selectedAnnotationIds.toList()
    if (ids.size > 1) onSelectionIdsChanged(pageIndex + 1, ids)
    else onSelectionChanged(pageIndex + 1, ids.firstOrNull())
  }

  private fun finishAnnotationGesture(viewX: Float? = null, viewY: Float? = null) {
    if (activeGestureTool == "eraser") commitEraserGesture()
    val pageIndex = activeShapePageIndex
    val start = activeShapeStart
    val end = if (pageIndex in pageSizes.indices && viewX != null && viewY != null) {
      pagePoint(pageIndex, viewX, viewY)
    } else activeShapeCurrent ?: start
    if (start != null && end != null && pageIndex in pageSizes.indices) {
      when (activeGestureTool) {
        "text" -> onTextRequested(pageIndex + 1, end.x, end.y)
        "exam-question" -> onQuestionRequested(pageIndex + 1, end.x, end.y)
        else -> {
          val annotation = runCatching {
            applyActiveShapeStyle(
              NativePdfShapes.create(activeGestureTool, start.x, start.y, end.x, end.y, activeColor, activeWidth),
            )
          }.getOrNull()
          if (annotation != null) {
            annotationsByPage.getOrPut(pageIndex) { mutableListOf() }.add(annotation)
            selectedAnnotationId = annotation.optString("id")
            selectedAnnotationIds.clear()
            selectedAnnotationIds.add(selectedAnnotationId!!)
            selectedAnnotationPage = pageIndex
            emitUpsert(pageIndex, annotation)
            notifySelectionChanged(pageIndex)
          }
        }
      }
    } else {
      val movedId = movingAnnotationId
      if (movedId != null && selectedAnnotationPage in pageSizes.indices) {
        val objects = annotationsByPage[selectedAnnotationPage].orEmpty()
        val originals = movingAnnotationOriginals.toMutableMap()
        movingAnnotationOriginal?.let { originals.putIfAbsent(it.optString("id"), it) }
        val before = objects.map { current ->
          originals[current.optString("id")] ?: current
        }
        val changes = nativeAnnotationValueChanges(before, objects)
        if (changes.isNotEmpty()) {
          changes.forEach { change ->
            val after = change.after
            if (after == null) emitDelete(selectedAnnotationPage, change.objectId, false)
            else emitUpsert(selectedAnnotationPage, after, false)
          }
          val order = objects.map { it.optString("id") }
          addHistory(
            AnnotationEdit(
              pageIndex = selectedAnnotationPage,
              objectId = "",
              before = null,
              after = null,
              batchChanges = changes,
              beforeOrder = order,
              afterOrder = order,
            ),
          )
          redoHistory.clear()
        }
      }
    }
    activeShapeStart = null
    activeShapeCurrent = null
    activeShapePageIndex = -1
    activeShapeDraft = null
    movingAnnotationId = null
    movingAnnotationIds = emptySet()
    movingAnnotationStart = null
    movingAnnotationLast = null
    movingAnnotationOriginal = null
    movingAnnotationOriginals = emptyMap()
    movingAnnotationStartBounds = null
    resizingAnnotationHandle = null
    eraserLastPoint = null
    activeGestureTool = activeTool
    activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
    invalidate()
  }

  private fun moveSelectedAnnotation(viewX: Float, viewY: Float) {
    val id = movingAnnotationId ?: return
    val pageIndex = selectedAnnotationPage
    if (pageIndex !in pageSizes.indices) return
    val previous = movingAnnotationLast ?: movingAnnotationStart ?: return
    val current = pagePoint(pageIndex, viewX, viewY)
    val gestureStart = movingAnnotationStart
    if (gestureStart != null &&
      hypot(current.x - gestureStart.x, current.y - gestureStart.y) > dp(6) / (baseScale() * zoom).coerceAtLeast(0.01f)
    ) {
      lastTextTapId = null
      lastTextTapTime = 0L
    }
    val dx = current.x - previous.x
    val dy = current.y - previous.y
    if (dx == 0f && dy == 0f) return
    val objects = annotationsByPage[pageIndex] ?: return
    val moveIds = movingAnnotationIds.ifEmpty { setOf(id) }
    var moved = false
    moveIds.forEach { moveId ->
      val index = objects.indexOfFirst { it.optString("id") == moveId }
      if (index >= 0) {
        objects[index] = translateAnnotation(objects[index], dx, dy)
        moved = true
      }
    }
    if (!moved) return
    movingAnnotationLast = current
    invalidate()
  }

  private fun resizeSelectedAnnotation(viewX: Float, viewY: Float) {
    val handle = resizingAnnotationHandle ?: return
    val pageIndex = selectedAnnotationPage
    if (pageIndex !in pageSizes.indices) return
    val original = movingAnnotationOriginal ?: return
    val start = movingAnnotationStartBounds ?: return
    val current = pagePoint(pageIndex, viewX, viewY)
    if (handle == "rotate" && original.optString("type") == "image") {
      val centerX = start.centerX()
      val centerY = start.centerY()
      val startPoint = movingAnnotationStart ?: return
      val startAngle = atan2(startPoint.y - centerY, startPoint.x - centerX)
      val currentAngle = atan2(current.y - centerY, current.x - centerX)
      val delta = atan2(sin(currentAngle - startAngle), cos(currentAngle - startAngle))
      val rotation = original.optDouble("rotation", 0.0) + Math.toDegrees(delta.toDouble())
      val rotated = JSONObject(original.toString()).put("rotation", rotation)
      val objects = annotationsByPage[pageIndex] ?: return
      val index = objects.indexOfFirst { it.optString("id") == movingAnnotationId }
      if (index < 0) return
      objects[index] = rotated
      movingAnnotationLast = current
      invalidate()
      return
    }
    if (handle == "rotate-geometry" && isRotatableGeometry(original)) {
      val startPoint = movingAnnotationStart ?: return
      val rotated = if (original.optJSONObject("crystal") != null) {
        rotateNativeCrystalAnnotation(
          original,
          deltaX = (current.x - startPoint.x) * 0.7,
          deltaY = (current.y - startPoint.y) * 0.7,
        )
      } else {
        val center = geometryRotationCenter(original) ?: return
        val startAngle = atan2(startPoint.y - center.y, startPoint.x - center.x)
        val currentAngle = atan2(current.y - center.y, current.x - center.x)
        val delta = atan2(sin(currentAngle - startAngle), cos(currentAngle - startAngle))
        rotateGeometryAnnotation(original, Math.toDegrees(delta.toDouble()))
      } ?: return
      val objects = annotationsByPage[pageIndex] ?: return
      val index = objects.indexOfFirst { it.optString("id") == movingAnnotationId }
      if (index < 0) return
      objects[index] = rotated
      movingAnnotationLast = current
      invalidate()
      return
    }
    val minimum = 8f
    var left = start.left
    var top = start.top
    var right = start.right
    var bottom = start.bottom

    if (original.optString("type") == "text") {
      if (handle == "sw") left = min(current.x, right - minimum)
      else right = max(current.x, left + minimum)
    } else {
      when (handle) {
        "nw" -> {
          left = min(current.x, right - minimum)
          top = min(current.y, bottom - minimum)
        }
        "ne" -> {
          right = max(current.x, left + minimum)
          top = min(current.y, bottom - minimum)
        }
        "sw" -> {
          left = min(current.x, right - minimum)
          bottom = max(current.y, top + minimum)
        }
        "se" -> {
          right = max(current.x, left + minimum)
          bottom = max(current.y, top + minimum)
        }
      }
    }

    if (original.optString("type") == "image" && original.optBoolean("lockAspectRatio", false) && handle.length == 2) {
      val ratio = (start.width() / start.height()).takeIf { it.isFinite() && it > 0f } ?: 1f
      val anchorX = if ('w' in handle) right else left
      val anchorY = if ('n' in handle) bottom else top
      val width = max(minimum, max(abs(current.x - anchorX), abs(current.y - anchorY) * ratio))
      val height = width / ratio
      if ('w' in handle) left = anchorX - width else right = anchorX + width
      if ('n' in handle) top = anchorY - height else bottom = anchorY + height
    }

    val resized = resizeAnnotationGeometry(original, start, RectF(left, top, right, bottom)) ?: return
    when (resized.optString("type")) {
      "image" -> {
        val quarterTurned = abs(kotlin.math.round(original.optDouble("rotation", 0.0) / 90.0).toInt()) % 2 == 1
        val width = if (quarterTurned) bottom - top else right - left
        val height = if (quarterTurned) right - left else bottom - top
        resized.put("x", (left + right) / 2f - width / 2f)
          .put("y", (top + bottom) / 2f - height / 2f)
          .put("width", width.toDouble())
          .put("height", height.toDouble())
      }
      "exam-question" -> {
        resized.put("x", left.toDouble())
          .put("y", top.toDouble())
          .put("width", (right - left).toDouble())
          .put("height", (bottom - top).toDouble())
      }
      "text" -> {
        resized.put("x", left.toDouble())
          .put("width", (right - left).toDouble())
      }
    }

    val objects = annotationsByPage[pageIndex] ?: return
    val index = objects.indexOfFirst { it.optString("id") == movingAnnotationId }
    if (index < 0) return
    objects[index] = resized
    movingAnnotationLast = current
    invalidate()
  }

  private fun geometryRotationCenter(annotation: JSONObject): PagePoint? {
    if (annotation.optString("type") == "angle") {
      val points = listOf("vertex", "firstEnd", "secondEnd").mapNotNull { key ->
        annotation.optJSONObject(key)?.let { PagePoint(it.optDouble("x").toFloat(), it.optDouble("y").toFloat()) }
      }
      if (points.size != 3) return null
      return PagePoint(points.sumOf { it.x.toDouble() }.toFloat() / 3f, points.sumOf { it.y.toDouble() }.toFloat() / 3f)
    }
    if (annotation.optString("type") in setOf("line", "arrow", "rect", "ellipse")) {
      val x1 = annotation.optDouble("x1", Double.NaN).toFloat()
      val y1 = annotation.optDouble("y1", Double.NaN).toFloat()
      val x2 = annotation.optDouble("x2", Double.NaN).toFloat()
      val y2 = annotation.optDouble("y2", Double.NaN).toFloat()
      if (x1.isFinite() && y1.isFinite() && x2.isFinite() && y2.isFinite()) {
        return PagePoint((x1 + x2) / 2f, (y1 + y2) / 2f)
      }
      return null
    }
    val points = mutableListOf<PagePoint>()
    annotation.optJSONArray("points")?.let { array ->
      for (index in 0 until array.length() / 2) {
        points.add(PagePoint(array.optDouble(index * 2).toFloat(), array.optDouble(index * 2 + 1).toFloat()))
      }
    }
    annotation.optJSONArray("anchors")?.let { anchors ->
      for (index in 0 until anchors.length()) {
        val anchor = anchors.optJSONObject(index) ?: continue
        points.add(PagePoint(anchor.optDouble("x").toFloat(), anchor.optDouble("y").toFloat()))
        for (key in listOf("handleIn", "handleOut")) {
          anchor.optJSONObject(key)?.let { handle ->
            points.add(PagePoint(handle.optDouble("x").toFloat(), handle.optDouble("y").toFloat()))
          }
        }
      }
    }
    if (points.isEmpty() || points.any { !it.x.isFinite() || !it.y.isFinite() }) return null
    val left = points.minOf { it.x }
    val top = points.minOf { it.y }
    val right = points.maxOf { it.x }
    val bottom = points.maxOf { it.y }
    return PagePoint((left + right) / 2f, (top + bottom) / 2f)
  }

  private fun rotateGeometryAnnotation(annotation: JSONObject, deltaDegrees: Double): JSONObject? {
    val center = geometryRotationCenter(annotation) ?: return null
    val type = annotation.optString("type")
    val radians = Math.toRadians(deltaDegrees)
    fun rotate(x: Double, y: Double): Pair<Double, Double> {
      val dx = x - center.x
      val dy = y - center.y
      return (center.x + dx * cos(radians) - dy * sin(radians)) to
        (center.y + dx * sin(radians) + dy * cos(radians))
    }
    val rotated = JSONObject(annotation.toString())
    when (type) {
      "rect", "ellipse" -> {
        val degrees = ((annotation.optDouble("rotation", 0.0) + deltaDegrees) % 360.0 + 360.0) % 360.0
        rotated.put("rotation", degrees)
      }
      "line", "arrow" -> {
        val first = rotate(annotation.optDouble("x1"), annotation.optDouble("y1"))
        val second = rotate(annotation.optDouble("x2"), annotation.optDouble("y2"))
        rotated.put("x1", first.first).put("y1", first.second)
          .put("x2", second.first).put("y2", second.second)
      }
      "angle" -> {
        for (key in listOf("vertex", "firstEnd", "secondEnd")) {
          val point = annotation.optJSONObject(key) ?: return null
          val next = rotate(point.optDouble("x"), point.optDouble("y"))
          rotated.put(key, JSONObject(point.toString()).put("x", next.first).put("y", next.second))
        }
      }
      "triangle", "polyline", "solution-cover" -> {
        val points = annotation.optJSONArray("points") ?: return null
        val next = JSONArray()
        for (index in 0 until points.length() / 2) {
          val point = rotate(points.optDouble(index * 2), points.optDouble(index * 2 + 1))
          next.put(point.first).put(point.second)
        }
        rotated.put("points", next)
      }
      "curve" -> {
        val anchors = annotation.optJSONArray("anchors") ?: return null
        val next = JSONArray()
        for (index in 0 until anchors.length()) {
          val anchor = anchors.optJSONObject(index) ?: return null
          val point = rotate(anchor.optDouble("x"), anchor.optDouble("y"))
          val rotatedAnchor = JSONObject(anchor.toString()).put("x", point.first).put("y", point.second)
          for (key in listOf("handleIn", "handleOut")) {
            val handle = anchor.optJSONObject(key) ?: continue
            val rotatedHandle = rotate(handle.optDouble("x"), handle.optDouble("y"))
            rotatedAnchor.put(key, JSONObject(handle.toString())
              .put("x", rotatedHandle.first).put("y", rotatedHandle.second))
          }
          next.put(rotatedAnchor)
        }
        rotated.put("anchors", next)
      }
      else -> return null
    }
    return rotated
  }

  private fun resizeAnnotationGeometry(original: JSONObject, start: RectF, next: RectF): JSONObject? {
    val resized = JSONObject(original.toString())
    val type = resized.optString("type")
    fun mapX(x: Double): Double = mapResizeCoordinate(x.toFloat(), start.left, start.right, next.left, next.right)
    fun mapY(y: Double): Double = mapResizeCoordinate(y.toFloat(), start.top, start.bottom, next.top, next.bottom)
    when (type) {
      "line", "arrow", "rect", "ellipse" -> {
        resized.put("x1", mapX(original.optDouble("x1")))
          .put("y1", mapY(original.optDouble("y1")))
          .put("x2", mapX(original.optDouble("x2")))
          .put("y2", mapY(original.optDouble("y2")))
      }
      "triangle", "polyline", "solution-cover" -> {
        val source = original.optJSONArray("points") ?: return null
        val points = JSONArray()
        for (index in 0 until source.length() / 2) {
          points.put(mapX(source.optDouble(index * 2)))
          points.put(mapY(source.optDouble(index * 2 + 1)))
        }
        resized.put("points", points)
      }
      "angle" -> {
        for (key in listOf("vertex", "firstEnd", "secondEnd")) {
          val point = original.optJSONObject(key) ?: return null
          resized.put(key, JSONObject(point.toString())
            .put("x", mapX(point.optDouble("x")))
            .put("y", mapY(point.optDouble("y"))))
        }
      }
      "curve" -> {
        val source = original.optJSONArray("anchors") ?: return null
        val anchors = JSONArray()
        for (index in 0 until source.length()) {
          val anchor = source.optJSONObject(index) ?: return null
          val resizedAnchor = JSONObject(anchor.toString())
            .put("x", mapX(anchor.optDouble("x")))
            .put("y", mapY(anchor.optDouble("y")))
          for (key in listOf("handleIn", "handleOut")) {
            val handle = anchor.optJSONObject(key) ?: continue
            resizedAnchor.put(key, JSONObject(handle.toString())
              .put("x", mapX(handle.optDouble("x")))
              .put("y", mapY(handle.optDouble("y"))))
          }
          anchors.put(resizedAnchor)
        }
        resized.put("anchors", anchors)
      }
      "image", "exam-question", "text" -> Unit
      else -> return null
    }
    return resized
  }

  private fun mapResizeCoordinate(value: Float, sourceStart: Float, sourceEnd: Float, targetStart: Float, targetEnd: Float): Double {
    val sourceSpan = sourceEnd - sourceStart
    if (abs(sourceSpan) < 0.001f) return ((targetStart + targetEnd) / 2f).toDouble()
    return (targetStart + (value - sourceStart) / sourceSpan * (targetEnd - targetStart)).toDouble()
  }

  private fun eraseAt(viewX: Float, viewY: Float, pressure: Float = 1f, stylusInput: Boolean = false) {
    val pageIndex = pageAt(scrollYpx + viewY).coerceIn(0, pageSizes.lastIndex)
    val point = pagePoint(pageIndex, viewX, viewY)
    if (pageIndex !in eraserOriginalsByPage) {
      eraserOriginalsByPage[pageIndex] = EraserPageSnapshot(
        annotationsByPage[pageIndex].orEmpty().map { it.optString("id") },
      )
    }
    val pressureFactor = if (eraserPressureEnabled && stylusInput && pressure.isFinite() && pressure > 0f) {
      0.5f + pressure.coerceIn(0f, 1f) * 0.5f
    } else 1f
    val radius = max(1f, activeWidth * pressureFactor / 2f)
    val sample = NativeEraserSample(point.x, point.y, radius)
    val previous = if (eraserLastPageIndex == pageIndex) {
      eraserLastPoint?.let { NativeEraserSample(it.x, it.y, eraserLastRadius.takeIf { value -> value > 0f } ?: radius) }
    } else null
    val samples = NativePdfEraser.sweep(previous, sample, eraserSensitivity)
    val objects = annotationsByPage[pageIndex] ?: mutableListOf<JSONObject>().also { annotationsByPage[pageIndex] = it }
    if (eraserMode == "area") {
      val next = mutableListOf<JSONObject>()
      objects.forEach { annotation ->
        val type = annotation.optString("type")
        val openUnfilledPolyline = type == "polyline" &&
          !annotation.optBoolean("closed", false) &&
          !annotation.optBoolean("arrowHead", false) &&
          !annotation.optBoolean("chevronHead", false) &&
          annotation.optString("fillColor").let { it.isBlank() || it == "null" }
        val erasableClosedOutline = NativePdfEraser.canPartiallyEraseClosedOutline(annotation)
        if (annotation.optBoolean("hidden", false) ||
          (type !in setOf("pen", "highlight", "line", "arrow", "curve") &&
            !openUnfilledPolyline && !erasableClosedOutline) ||
          (eraserOnlyHighlighter && type != "highlight")
        ) {
          next.add(annotation)
        } else if (type == "line") {
          val runs = NativePdfEraser.eraseLinePartially(annotation, samples)
          if (runs.size != 1 || runs.firstOrNull() !== annotation) recordEraserOriginal(pageIndex, annotation)
          next.addAll(runs)
        } else if (type == "arrow") {
          val runs = NativePdfEraser.eraseArrowPartially(annotation, samples)
          if (runs.size != 1 || runs.firstOrNull() !== annotation) recordEraserOriginal(pageIndex, annotation)
          next.addAll(runs)
        } else if (type == "curve") {
          val runs = NativePdfEraser.eraseCurvePartially(annotation, samples)
          if (runs != null) recordEraserOriginal(pageIndex, annotation)
          next.addAll(runs ?: listOf(annotation))
        } else if (erasableClosedOutline) {
          val runs = NativePdfEraser.eraseClosedOutlinePartially(annotation, samples)
          if (runs != null) recordEraserOriginal(pageIndex, annotation)
          next.addAll(runs ?: listOf(annotation))
        } else if (openUnfilledPolyline) {
          val runs = NativePdfEraser.erasePolylinePartially(annotation, samples)
          if (runs.size != 1 || runs.firstOrNull() !== annotation) recordEraserOriginal(pageIndex, annotation)
          next.addAll(runs)
        } else {
          val runs = NativePdfEraser.eraseStrokePartially(annotation, samples)
          if (runs.size != 1 || runs.firstOrNull() !== annotation) {
            recordEraserOriginal(pageIndex, annotation)
          }
          next.addAll(runs)
        }
      }
      annotationsByPage[pageIndex] = next
    } else {
      val hitRect = RectF(point.x - radius, point.y - radius, point.x + radius, point.y + radius)
      val candidates = objects.filter { annotation ->
        if (annotation.optBoolean("hidden", false)) return@filter false
        if (eraserOnlyHighlighter && annotation.optString("type") != "highlight") return@filter false
        val hit = when (eraserMode) {
          "stroke" -> annotation.optString("type") in setOf("pen", "highlight") &&
            NativePdfEraser.hitsStroke(annotation, samples)
          else -> {
            val bounds = annotationBounds(annotation) ?: return@filter false
            val tolerance = max(radius, activeWidth * 1.5f)
            RectF(bounds.left - tolerance, bounds.top - tolerance, bounds.right + tolerance, bounds.bottom + tolerance)
              .contains(point.x, point.y) || RectF.intersects(bounds, hitRect)
          }
        }
        hit
      }
      if (candidates.isNotEmpty()) {
        candidates.forEach { annotation -> recordEraserOriginal(pageIndex, annotation) }
        val hitIds = candidates.map { it.optString("id") }.toSet()
        objects.removeAll { it.optString("id") in hitIds }
      }
    }
    eraserLastPoint = point
    eraserLastPageIndex = pageIndex
    eraserLastRadius = radius
    invalidate()
  }

  private fun commitEraserGesture() {
    eraserOriginalsByPage.forEach { (pageIndex, snapshot) ->
      val currentObjects = annotationsByPage[pageIndex].orEmpty()
      val currentById = currentObjects.associateBy { it.optString("id") }
      val originalIds = snapshot.originalOrder.toSet()
      val affectedIds = linkedSetOf<String>().apply {
        addAll(snapshot.changed.keys)
        currentObjects.map { it.optString("id") }
          .filterTo(this) { it !in originalIds }
      }
      val changes = affectedIds.mapNotNull { id ->
        val before = snapshot.changed[id]?.let { JSONObject(it.toString()) }
        val after = currentById[id]?.let { JSONObject(it.toString()) }
        if (before?.toString() == after?.toString()) null
        else NativeAnnotationValueChange(id, before, after)
      }
      if (changes.isNotEmpty()) {
        changes.forEach { change ->
          if (change.after == null) emitDelete(pageIndex, change.objectId, false)
          else emitUpsert(pageIndex, change.after, false)
        }
        addHistory(
          AnnotationEdit(
            pageIndex = pageIndex,
            objectId = "",
            before = null,
            after = null,
            batchChanges = changes,
            beforeOrder = snapshot.originalOrder,
            afterOrder = currentObjects.map { it.optString("id") },
          ),
        )
        redoHistory.clear()
      }
      if (selectedAnnotationPage == pageIndex) {
        val previousCount = selectedAnnotationIds.size
        selectedAnnotationIds.retainAll(currentById.keys)
        if (selectedAnnotationId !in currentById) selectedAnnotationId = selectedAnnotationIds.firstOrNull()
        if (selectedAnnotationIds.size != previousCount) {
          if (selectedAnnotationIds.isEmpty()) selectedAnnotationPage = -1
          notifySelectionChanged(pageIndex)
        }
      }
    }
    eraserOriginalsByPage.clear()
    eraserLastPoint = null
    eraserLastPageIndex = -1
  }

  private fun cancelEraserGesture() {
    eraserOriginalsByPage.forEach { (pageIndex, snapshot) ->
      val currentById = annotationsByPage[pageIndex].orEmpty().associateBy { it.optString("id") }
      val restored = snapshot.originalOrder.mapNotNull { id ->
        snapshot.changed[id]?.let { JSONObject(it.toString()) } ?: currentById[id]
      }
      annotationsByPage[pageIndex] = restored.toMutableList()
    }
    val hadChanges = eraserOriginalsByPage.isNotEmpty()
    eraserOriginalsByPage.clear()
    eraserLastPoint = null
    eraserLastPageIndex = -1
    if (hadChanges) invalidate()
  }

  private fun recordEraserOriginal(pageIndex: Int, annotation: JSONObject) {
    val snapshot = eraserOriginalsByPage[pageIndex] ?: return
    val id = annotation.optString("id")
    if (id in snapshot.originalOrder && id !in snapshot.changed) {
      snapshot.changed[id] = JSONObject(annotation.toString())
    }
  }

  private fun revealCoverAt(
    pageIndex: Int,
    point: PagePoint,
    viewX: Float,
    viewY: Float,
    pointerId: Int,
    isStylus: Boolean,
  ) {
    val scale = (baseScale() * zoom).coerceAtLeast(0.01f)
    val handleMatch = annotationsByPage[pageIndex].orEmpty().asReversed().firstNotNullOfOrNull { cover ->
      if (cover.optString("type") != "solution-cover" || cover.optBoolean("hidden", false)) {
        return@firstNotNullOfOrNull null
      }
      val handle = solutionCoverHandleBounds(pageIndex, cover, scale) ?: return@firstNotNullOfOrNull null
      if (handle.contains(point.x, point.y)) cover to handle else null
    }
    if (handleMatch != null) {
      val (cover, handle) = handleMatch
      val coverBounds = annotationBounds(cover) ?: return
      val progress = if (cover.optBoolean("revealed", false)) 1f
      else cover.optDouble("revealProgress", 0.0).toFloat().coerceIn(0f, 1f)
      coverRevealDrag = CoverRevealDrag(
        pageIndex = pageIndex,
        objectId = cover.optString("id"),
        pointerId = pointerId,
        startY = point.y,
        startViewX = viewX,
        startViewY = viewY,
        startProgress = progress,
        coverHeight = coverBounds.height(),
        toggleEyeOnTap = point.x >= handle.left + dp(32) / scale,
        original = JSONObject(cover.toString()),
      )
      activeStrokePointerId = pointerId
      activeGestureTool = "cover-reveal"
      return
    }

    if (!isStylus) return
    val cover = hitAnnotation(pageIndex, point)
      ?.takeIf { it.optString("type") == "solution-cover" && !it.optBoolean("hidden", false) }
      ?: return
    cover.put("revealed", true).put("revealProgress", 1.0)
    emitUpsert(pageIndex, cover)
    invalidate()
  }

  private fun updateCoverRevealGesture(viewX: Float, viewY: Float) {
    val drag = coverRevealDrag ?: return
    if (drag.toggleEyeOnTap) return
    val point = pagePoint(drag.pageIndex, viewX, viewY)
    if (drag.coverHeight <= 0f) return
    val nextProgress = (drag.startProgress + (point.y - drag.startY) / drag.coverHeight)
      .coerceIn(0f, 1f)
      .let { (it * 4f).roundToInt() / 4f }
    val cover = annotationsByPage[drag.pageIndex]?.firstOrNull { it.optString("id") == drag.objectId } ?: return
    val currentProgress = if (cover.optBoolean("revealed", false)) 1f
    else cover.optDouble("revealProgress", 0.0).toFloat().coerceIn(0f, 1f)
    if (nextProgress == currentProgress && cover.optBoolean("revealed", false) == (nextProgress >= 1f)) return
    cover.put("revealProgress", nextProgress.toDouble())
      .put("revealed", nextProgress >= 1f)
    emitUpsert(drag.pageIndex, cover)
    invalidate()
  }

  private fun finishCoverRevealGesture(viewX: Float, viewY: Float, commit: Boolean) {
    val drag = coverRevealDrag ?: return
    if (commit) {
      if (drag.toggleEyeOnTap) {
        val movedX = viewX - drag.startViewX
        val movedY = viewY - drag.startViewY
        val tapSlop = dp(12).toFloat()
        if (movedX * movedX + movedY * movedY <= tapSlop * tapSlop) {
          annotationsByPage[drag.pageIndex]?.firstOrNull { it.optString("id") == drag.objectId }?.let { cover ->
            val reveal = cover.optBoolean("revealed", false).not() &&
              cover.optDouble("revealProgress", 0.0) < 1.0
            cover.put("revealProgress", if (reveal) 1.0 else 0.0)
              .put("revealed", reveal)
            emitUpsert(drag.pageIndex, cover)
          }
        }
      } else {
        updateCoverRevealGesture(viewX, viewY)
      }
    } else {
      restoreCoverRevealGesture(drag)
    }
    coverRevealDrag = null
    activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
    activeGestureTool = activeTool
    invalidate()
  }

  private fun cancelCoverRevealGesture() {
    coverRevealDrag?.let(::restoreCoverRevealGesture)
    coverRevealDrag = null
    if (activeGestureTool == "cover-reveal") activeGestureTool = activeTool
    if (activeStrokePointerId != MotionEvent.INVALID_POINTER_ID) {
      activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
    }
  }

  private fun restoreCoverRevealGesture(drag: CoverRevealDrag) {
    val objects = annotationsByPage[drag.pageIndex] ?: return
    val index = objects.indexOfFirst { it.optString("id") == drag.objectId }
    if (index < 0) return
    val current = objects[index]
    if (current.toString() == drag.original.toString()) return
    val restored = JSONObject(drag.original.toString())
    objects[index] = restored
    emitUpsert(drag.pageIndex, restored, false)
  }

  private fun selectExamAnswerAt(pageIndex: Int, point: PagePoint, reveal: Boolean) {
    val question = hitAnnotation(pageIndex, point)?.takeIf { it.optString("type") == "exam-question" } ?: return
    val updated = JSONObject(question.toString())
    if (reveal) {
      updated.put("revealed", true)
    } else {
      val options = updated.optJSONArray("options") ?: return
      val yOffset = point.y - updated.optDouble("y", 0.0).toFloat() - 32f
      val selected = (yOffset / 18f).toInt()
      if (selected !in 0 until options.length()) return
      updated.put("selectedIndex", selected)
    }
    val objects = annotationsByPage[pageIndex] ?: return
    val index = objects.indexOfFirst { it.optString("id") == updated.optString("id") }
    if (index < 0) return
    objects[index] = updated
    emitUpsert(pageIndex, updated)
    invalidate()
  }

  private fun showImageCropEditor(pageIndex: Int, annotation: JSONObject) {
    val objectId = annotation.optString("id")
    val crop = annotation.optJSONObject("crop") ?: JSONObject()
    val controls = linkedMapOf(
      "left" to Pair("قص من اليسار", crop.optDouble("left", 0.0)),
      "top" to Pair("قص من الأعلى", crop.optDouble("top", 0.0)),
      "right" to Pair("قص من اليمين", crop.optDouble("right", 0.0)),
      "bottom" to Pair("قص من الأسفل", crop.optDouble("bottom", 0.0)),
    )
    val sliders = linkedMapOf<String, SeekBar>()
    val panel = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(20), dp(8), dp(20), dp(8))
    }
    controls.forEach { (key, control) ->
      panel.addView(TextView(context).apply { text = control.first })
      val slider = SeekBar(context).apply {
        max = 45
        progress = (control.second.coerceIn(0.0, 0.45) * 100.0).roundToInt()
      }
      sliders[key] = slider
      panel.addView(slider)
    }
    AlertDialog.Builder(context)
      .setTitle("قص الصورة")
      .setView(panel)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("حفظ") { _, _ ->
        val objects = annotationsByPage[pageIndex] ?: return@setPositiveButton
        val index = objects.indexOfFirst { it.optString("id") == objectId }
        if (index < 0) return@setPositiveButton
        val previous = objects[index]
        val horizontal = normalizeCropPair(
          (sliders["left"]?.progress ?: 0) / 100f,
          (sliders["right"]?.progress ?: 0) / 100f,
        )
        val vertical = normalizeCropPair(
          (sliders["top"]?.progress ?: 0) / 100f,
          (sliders["bottom"]?.progress ?: 0) / 100f,
        )
        val updated = JSONObject(previous.toString())
        if (horizontal.first == 0f && horizontal.second == 0f && vertical.first == 0f && vertical.second == 0f) {
          updated.remove("crop")
        } else {
          updated.put("crop", JSONObject()
            .put("left", horizontal.first.toDouble())
            .put("right", horizontal.second.toDouble())
            .put("top", vertical.first.toDouble())
            .put("bottom", vertical.second.toDouble()))
        }
        if (updated.toString() != previous.toString()) {
          objects[index] = updated
          emitUpsert(pageIndex, updated)
          invalidate()
        }
      }
      .show()
  }

  private fun normalizeCropPair(first: Float, second: Float): Pair<Float, Float> {
    val safeFirst = first.coerceIn(0f, 0.45f)
    val safeSecond = second.coerceIn(0f, 0.45f)
    val total = safeFirst + safeSecond
    if (total <= 0.9f) return safeFirst to safeSecond
    val factor = 0.9f / total
    return safeFirst * factor to safeSecond * factor
  }

  private fun showExamQuestionEditor(pageIndex: Int, annotation: JSONObject) {
    val objectId = annotation.optString("id")
    val oldOptions = annotation.optJSONArray("options") ?: JSONArray()
    val optionCount = max(2, oldOptions.length())
    val panel = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(20), dp(8), dp(20), dp(8))
    }
    val questionInput = EditText(context).apply {
      setText(annotation.optString("question"))
      hint = "نص السؤال"
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
      minLines = 2
      maxLines = 4
      setSingleLine(false)
      textDirection = TEXT_DIRECTION_FIRST_STRONG
    }
    panel.addView(questionInput)
    val optionInputs = (0 until optionCount).map { index ->
      val input = EditText(context).apply {
        setText(oldOptions.optString(index))
        hint = "الاختيار ${index + 1}"
        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        setSingleLine(false)
        textDirection = TEXT_DIRECTION_FIRST_STRONG
      }
      panel.addView(input)
      input
    }
    panel.addView(TextView(context).apply { text = "رقم الإجابة الصحيحة" })
    val correctAnswer = SeekBar(context).apply {
      max = optionCount - 1
      progress = annotation.optInt("correctIndex", 0).coerceIn(0, optionCount - 1)
    }
    panel.addView(correctAnswer)
    val revealAnswer = CheckBox(context).apply {
      text = "إظهار الإجابة الصحيحة"
      isChecked = annotation.optBoolean("revealed", false)
    }
    panel.addView(revealAnswer)
    val scrollablePanel = ScrollView(context).apply { addView(panel) }
    val dialog = AlertDialog.Builder(context)
      .setTitle("تعديل السؤال")
      .setView(scrollablePanel)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("حفظ", null)
      .create()
    dialog.setOnShowListener {
      dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
        val question = questionInput.text.toString().trimEnd()
        val options = optionInputs.map { it.text.toString().trimEnd() }
        if (question.isBlank() || options.any(String::isBlank)) {
          Toast.makeText(context, "أدخل السؤال وكل الاختيارات.", Toast.LENGTH_SHORT).show()
          return@setOnClickListener
        }
        val objects = annotationsByPage[pageIndex]
        val index = objects?.indexOfFirst { it.optString("id") == objectId } ?: -1
        if (index < 0 || objects == null) {
          dialog.dismiss()
          return@setOnClickListener
        }
        val previous = objects[index]
        val updated = JSONObject(previous.toString())
          .put("question", question)
          .put("options", JSONArray().apply { options.forEach(::put) })
          .put("correctIndex", correctAnswer.progress)
          .put("revealed", revealAnswer.isChecked)
        if (updated.toString() != previous.toString()) {
          objects[index] = updated
          emitUpsert(pageIndex, updated)
          invalidate()
        }
        dialog.dismiss()
      }
    }
    dialog.show()
  }

  private fun showTextEditor(pageIndex: Int, annotation: JSONObject) {
    val objectId = annotation.optString("id")
    val editor = EditText(context).apply {
      setText(annotation.optString("text"))
      setSelection(text.length)
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
      minLines = 3
      maxLines = 8
      setSingleLine(false)
      textDirection = TEXT_DIRECTION_FIRST_STRONG
    }
    val dialog = AlertDialog.Builder(context)
      .setTitle("تعديل النص")
      .setView(editor)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("حفظ") { _, _ ->
        val objects = annotationsByPage[pageIndex] ?: return@setPositiveButton
        val index = objects.indexOfFirst { it.optString("id") == objectId }
        if (index < 0) return@setPositiveButton
        val previous = objects[index]
        val text = editor.text.toString().trimEnd()
        if (text.isBlank()) {
          objects.removeAt(index)
          if (selectedAnnotationId == objectId) {
            selectedAnnotationId = null
            selectedAnnotationIds.remove(objectId)
            selectedAnnotationPage = -1
            notifySelectionChanged(pageIndex)
          }
          emitDelete(pageIndex, objectId)
        } else if (text != previous.optString("text")) {
          val updated = JSONObject(previous.toString())
            .put("text", text)
            .put(
              "width",
              annotationRenderer.measureTextWidth(
                text,
                previous.optDouble("size", 16.0).toFloat(),
                previous.optString("fontWeight").contains("bold", true),
              ).toDouble(),
            )
          objects[index] = updated
          emitUpsert(pageIndex, updated)
        }
        invalidate()
      }
      .create()
    dialog.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE)
    dialog.setOnShowListener {
      editor.requestFocus()
      editor.post { dialog.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE) }
    }
    dialog.show()
  }

  private fun hitAnnotation(pageIndex: Int, point: PagePoint): JSONObject? {
    val scale = (baseScale() * zoom).coerceAtLeast(0.01f)
    val tolerance = max(10f, activeWidth * 3f) / scale
    return annotationsByPage[pageIndex].orEmpty().asReversed().firstOrNull { annotation ->
      val bounds = annotationBounds(annotation) ?: return@firstOrNull false
      val hitPoint = if (annotation.optString("type") == "image") {
        val rotation = -annotation.optDouble("rotation", 0.0).toFloat()
        val unrotated = rotateAround(point.x, point.y, bounds.centerX(), bounds.centerY(), rotation)
        PagePoint(unrotated.first, unrotated.second)
      } else point
      RectF(bounds.left - tolerance, bounds.top - tolerance, bounds.right + tolerance, bounds.bottom + tolerance)
        .contains(hitPoint.x, hitPoint.y)
    }
  }

  private fun annotationBounds(annotation: JSONObject): RectF? {
    val type = annotation.optString("type")
    if (type == "line" || type == "arrow" || type == "rect" || type == "ellipse") {
      val x1 = annotation.optDouble("x1", Double.NaN).toFloat()
      val y1 = annotation.optDouble("y1", Double.NaN).toFloat()
      val x2 = annotation.optDouble("x2", Double.NaN).toFloat()
      val y2 = annotation.optDouble("y2", Double.NaN).toFloat()
      if (x1.isFinite() && y1.isFinite() && x2.isFinite() && y2.isFinite()) return RectF(min(x1, x2), min(y1, y2), max(x1, x2), max(y1, y2))
    }
    if (type == "text") {
      val x = annotation.optDouble("x", Double.NaN).toFloat()
      val y = annotation.optDouble("y", Double.NaN).toFloat()
      val width = annotation.optDouble("width", Double.NaN).toFloat()
      val size = annotation.optDouble("size", 16.0).toFloat()
      val lines = annotation.optString("text").count { it == '\n' } + 1
      val height = size * TEXT_LINE_HEIGHT * lines
      if (x.isFinite() && y.isFinite() && width.isFinite() && size.isFinite() && height.isFinite()) {
        return RectF(x, y, x + width, y + height)
      }
    }
    if (type == "image" || type == "exam-question") {
      val x = annotation.optDouble("x", Double.NaN).toFloat()
      val y = annotation.optDouble("y", Double.NaN).toFloat()
      val width = annotation.optDouble("width", Double.NaN).toFloat()
      val height = annotation.optDouble("height", Double.NaN).toFloat()
      if (x.isFinite() && y.isFinite() && width.isFinite() && height.isFinite()) return RectF(x, y, x + width, y + height)
    }
    val xs = mutableListOf<Float>()
    val ys = mutableListOf<Float>()
    annotation.optJSONArray("points")?.let { points ->
      for (index in 0 until points.length() / 2) {
        val x = points.optDouble(index * 2, Double.NaN).toFloat()
        val y = points.optDouble(index * 2 + 1, Double.NaN).toFloat()
        if (x.isFinite() && y.isFinite()) { xs.add(x); ys.add(y) }
      }
    }
    annotation.optJSONArray("anchors")?.let { anchors ->
      for (index in 0 until anchors.length()) {
        val anchor = anchors.optJSONObject(index) ?: continue
        xs.add(anchor.optDouble("x", Double.NaN).toFloat())
        ys.add(anchor.optDouble("y", Double.NaN).toFloat())
      }
    }
    for (key in listOf("vertex", "firstEnd", "secondEnd")) {
      annotation.optJSONObject(key)?.let { point ->
        xs.add(point.optDouble("x", Double.NaN).toFloat())
        ys.add(point.optDouble("y", Double.NaN).toFloat())
      }
    }
    if (xs.isEmpty()) return null
    return RectF(xs.min(), ys.min(), xs.max(), ys.max())
  }

  private fun selectionBounds(annotation: JSONObject): RectF? {
    val bounds = annotationBounds(annotation) ?: return null
    if (annotation.optString("type") != "image") return bounds
    val radians = Math.toRadians(annotation.optDouble("rotation", 0.0))
    val cosine = abs(cos(radians)).toFloat()
    val sine = abs(sin(radians)).toFloat()
    val width = bounds.width() * cosine + bounds.height() * sine
    val height = bounds.width() * sine + bounds.height() * cosine
    return RectF(
      bounds.centerX() - width / 2f,
      bounds.centerY() - height / 2f,
      bounds.centerX() + width / 2f,
      bounds.centerY() + height / 2f,
    )
  }

  private fun translateAnnotation(annotation: JSONObject, dx: Float, dy: Float): JSONObject {
    val moved = JSONObject(annotation.toString())
    if (moved.has("x")) moved.put("x", moved.optDouble("x") + dx)
    if (moved.has("y")) moved.put("y", moved.optDouble("y") + dy)
    for (key in listOf("x1", "x2")) if (moved.has(key)) moved.put(key, moved.optDouble(key) + dx)
    for (key in listOf("y1", "y2")) if (moved.has(key)) moved.put(key, moved.optDouble(key) + dy)
    moved.optJSONArray("points")?.let { points ->
      for (index in 0 until points.length() / 2) {
        points.put(index * 2, points.optDouble(index * 2) + dx)
        points.put(index * 2 + 1, points.optDouble(index * 2 + 1) + dy)
      }
    }
    moved.optJSONArray("anchors")?.let { anchors ->
      for (index in 0 until anchors.length()) {
        val anchor = anchors.optJSONObject(index) ?: continue
        shiftJsonPoint(anchor, dx, dy)
        anchor.optJSONObject("handleIn")?.let { shiftJsonPoint(it, dx, dy) }
        anchor.optJSONObject("handleOut")?.let { shiftJsonPoint(it, dx, dy) }
      }
    }
    for (key in listOf("vertex", "firstEnd", "secondEnd")) moved.optJSONObject(key)?.let { shiftJsonPoint(it, dx, dy) }
    moved.optJSONObject("crystal")?.optJSONObject("frame")?.let { frame ->
      frame.put("x", frame.optDouble("x") + dx)
      frame.put("y", frame.optDouble("y") + dy)
    }
    return moved
  }

  private fun shiftJsonPoint(point: JSONObject, dx: Float, dy: Float) {
    point.put("x", point.optDouble("x") + dx)
    point.put("y", point.optDouble("y") + dy)
  }

  private fun emitUpsert(pageIndex: Int, annotation: JSONObject) =
    emitUpsert(pageIndex, annotation, true)

  private fun emitUpsert(pageIndex: Int, annotation: JSONObject, trackHistory: Boolean) {
    val id = annotation.optString("id")
    val key = annotationKey(pageIndex, id)
    val previous = persistedAnnotations[key]?.let { JSONObject(it.toString()) }
    val saved = JSONObject(annotation.toString())
    if (trackHistory) {
      addHistory(AnnotationEdit(pageIndex, id, previous, saved))
      redoHistory.clear()
    }
    persistedAnnotations[key] = JSONObject(saved.toString())
    onAnnotationOperationCommitted(pageIndex + 1, "upsert", id, saved)
  }

  private fun emitDelete(pageIndex: Int, objectId: String, trackHistory: Boolean = true) {
    val key = annotationKey(pageIndex, objectId)
    val previous = persistedAnnotations.remove(key)
    if (trackHistory) {
      addHistory(AnnotationEdit(pageIndex, objectId, previous?.let { JSONObject(it.toString()) }, null))
      redoHistory.clear()
    }
    onAnnotationOperationCommitted(pageIndex + 1, "delete", objectId, null)
  }

  private fun applyHistoryValue(pageIndex: Int, objectId: String, value: JSONObject?) {
    val objects = annotationsByPage.getOrPut(pageIndex) { mutableListOf() }
    val existing = objects.indexOfFirst { it.optString("id") == objectId }
    if (existing >= 0) objects.removeAt(existing)
    if (value == null) {
      persistedAnnotations.remove(annotationKey(pageIndex, objectId))
      onAnnotationOperationCommitted(pageIndex + 1, "delete", objectId, null)
    } else {
      val restored = JSONObject(value.toString())
      objects.add(restored)
      persistedAnnotations[annotationKey(pageIndex, objectId)] = JSONObject(restored.toString())
      onAnnotationOperationCommitted(pageIndex + 1, "upsert", objectId, restored)
    }
  }

  private fun applyBatchHistory(edit: AnnotationEdit, undo: Boolean) {
    val changes = edit.batchChanges ?: return
    val order = if (undo) edit.beforeOrder.orEmpty() else edit.afterOrder.orEmpty()
    val changesById = changes.associateBy { it.objectId }
    val currentById = annotationsByPage[edit.pageIndex].orEmpty().associateBy { it.optString("id") }
    val restored = order.mapNotNull { id ->
      val change = changesById[id]
      val target = if (change != null) {
        if (undo) change.before else change.after
      } else currentById[id]
      target?.let { JSONObject(it.toString()) }
    }
    annotationsByPage[edit.pageIndex] = restored.toMutableList()
    changes.forEach { change ->
      val target = if (undo) change.before else change.after
      if (target == null) emitDelete(edit.pageIndex, change.objectId, false)
      else emitUpsert(edit.pageIndex, target, false)
    }
    pruneUnusedAnnotationAssets()
  }

  private fun addHistory(edit: AnnotationEdit) {
    undoHistory.addLast(edit)
    historyBytes += editBytes(edit)
    while (undoHistory.size > MAX_UNDO_HISTORY_COUNT || historyBytes > MAX_UNDO_HISTORY_BYTES) {
      val removed = undoHistory.pollFirst() ?: break
      historyBytes -= editBytes(removed)
    }
  }

  private fun editBytes(edit: AnnotationEdit): Long {
    val singleBytes = (edit.before?.toString()?.length?.toLong() ?: 0L) * 2L +
      (edit.after?.toString()?.length?.toLong() ?: 0L) * 2L
    val batchBytes = edit.batchChanges.orEmpty().sumOf { change ->
      change.objectId.length * 2L +
        (change.before?.toString()?.length?.toLong() ?: 0L) * 2L +
        (change.after?.toString()?.length?.toLong() ?: 0L) * 2L
    } + edit.beforeOrder.orEmpty().sumOf { it.length * 2L } +
      edit.afterOrder.orEmpty().sumOf { it.length * 2L }
    return 96L + singleBytes + batchBytes
  }

  private fun annotationKey(pageIndex: Int, objectId: String) = "$pageIndex:$objectId"

  private fun pagePoint(pageIndex: Int, viewX: Float, viewY: Float): PagePoint {
    val transform = pageTransform(pageIndex, baseScaleX() * zoom, baseScaleY() * zoom)
    val pageLeft = (frameWidth - transform.displayBounds.width * transform.scaleX) / 2f
    val point = transform.viewportToPdf(
      viewX,
      viewY,
      pageLeft,
      pageTop(pageIndex),
      scrollXpx,
      scrollYpx,
    )
    return PagePoint(point.x, point.y)
  }

  private fun beginStroke(event: MotionEvent, pointerIndex: Int) {
    if (!documentReady || pointerIndex !in 0 until event.pointerCount || pageSizes.isEmpty()) return
    val pageIndex = pageAt(scrollYpx + event.getY(pointerIndex)).coerceIn(0, pageSizes.lastIndex)
    val points = JSONArray()
    val color = activeColor
    val width = activeWidth.coerceIn(0.1f, 64f)
    val opacity = activeOpacity
    val requestedBrush = activeBrush
    val brushPresetId = activeBrushPresetId
    val brush = (if (activeGestureTool == "pencil" && requestedBrush !in setOf("pencil", "pencil-2b")) "pencil" else requestedBrush)
      .takeIf { it in setOf("pen", "pencil", "pencil-2b", "marker", "fountain", "felt-tip", "brush") }
      ?: "pen"
    val stroke = JSONObject()
      .put("id", UUID.randomUUID().toString())
      .put("type", if (activeGestureTool == "highlight") "highlight" else "pen")
      .put("color", color)
      .put("width", width)
      .put("opacity", opacity)
      .put("brush", brush)
    brushPresetId.takeIf { it.isNotBlank() }?.let { stroke.put("brushPresetId", it) }
    stroke.put("points", points)
    resetSmartShapeRecognitionState()
    activeStroke = stroke
    activeStrokePoints = points
    activeStrokePressureEnabled = pressureModeEnabled && isStylusPointer(event, pointerIndex)
    activeStrokePressureSensitivity = pressureSensitivity
    activeStrokeSmoothing = activeSmoothing
    activeStrokeStabilizer = activeStabilizer
    activeStrokeSpeedPreset = activeSpeedPreset
    activeStrokeLowLatency = activeLowLatency
    activeStrokeHandwritingEnhancement = activeHandwritingEnhancement
    activeStrokeWidths = if (activeStrokePressureEnabled) JSONArray() else null
    activeStrokeNibRotations = null
    activeStrokeTilts = null
    activeStrokePressureMin = Float.POSITIVE_INFINITY
    activeStrokePressureMax = Float.NEGATIVE_INFINITY
    activeStrokePageIndex = pageIndex
    activeStrokePointerId = event.getPointerId(pointerIndex)
    appendStrokePoint(
      event.getX(pointerIndex),
      event.getY(pointerIndex),
      event.getPressure(pointerIndex),
      isStylusPointer(event, pointerIndex),
      event.getAxisValue(MotionEvent.AXIS_TILT, pointerIndex),
      event.getAxisValue(MotionEvent.AXIS_ORIENTATION, pointerIndex),
    )
    invalidate()
  }

  private fun appendStrokePoint(
    viewX: Float,
    viewY: Float,
    pressure: Float = 1f,
    stylusInput: Boolean = false,
    tiltRadians: Float? = null,
    orientationRadians: Float? = null,
  ) {
    val points = activeStrokePoints ?: return
    val stroke = activeStroke ?: return
    val pageIndex = activeStrokePageIndex
    if (pageIndex !in pageSizes.indices) return
    val pagePoint = pagePoint(pageIndex, viewX, viewY)
    val scale = (baseScale() * zoom).coerceAtLeast(0.01f)
    var pdfX = pagePoint.x
    var pdfY = pagePoint.y
    val guide = geometryGuide
    val ruler = guide?.optJSONObject("ruler")
    if (geometryInputMode == "write" && guide?.optBoolean("visible", false) == true
      && guide.optBoolean("locked", false) && guide.optString("mode") == "draw"
      && guide.optString("tool") == "ruler" && ruler != null
    ) {
      val angle = Math.toRadians(ruler.optDouble("angle", 0.0))
      val originX = ruler.optDouble("x", 0.0).toFloat() - sin(angle).toFloat() * 12f / scale
      val originY = ruler.optDouble("y", 0.0).toFloat() + cos(angle).toFloat() * 12f / scale
      val deltaX = pdfX - originX
      val deltaY = pdfY - originY
      val distance = deltaX * cos(angle).toFloat() + deltaY * sin(angle).toFloat()
      pdfX = originX + distance * cos(angle).toFloat()
      pdfY = originY + distance * sin(angle).toFloat()
    }
    updateSmartShapeHoldPoint(PagePoint(pdfX, pdfY), scale)
    if (points.length() >= 2) {
      val lastX = points.optDouble(points.length() - 2, 0.0).toFloat()
      val lastY = points.optDouble(points.length() - 1, 0.0).toFloat()
      val filtered = nativePdfFilterStrokePoint(
        lastX,
        lastY,
        pdfX,
        pdfY,
        activeStrokeSmoothing,
        activeStrokeStabilizer,
        activeStrokeSpeedPreset,
        activeStrokeLowLatency,
        activeStrokeHandwritingEnhancement,
      )
      pdfX = filtered.first
      pdfY = filtered.second
      if (abs(pdfX - lastX) + abs(pdfY - lastY) < MIN_STROKE_POINT_DISTANCE) return
    }
    points.put(pdfX.toDouble()).put(pdfY.toDouble())
    val tip = if (stylusInput) {
      nativePdfStylusSample(orientationRadians, tiltRadians, pageRotation(pageIndex))
    } else NativePdfStylusSample(null, null)
    if (tip.nibRotationDegrees != null && activeStrokeNibRotations == null) {
      activeStrokeNibRotations = JSONArray().also { samples ->
        repeat(points.length() / 2 - 1) { samples.put(0.0) }
      }
    }
    if (tip.tiltFactor != null && activeStrokeTilts == null) {
      activeStrokeTilts = JSONArray().also { samples ->
        repeat(points.length() / 2 - 1) { samples.put(0.0) }
      }
    }
    activeStrokeNibRotations?.let { samples ->
      val previous = samples.optDouble(samples.length() - 1, 0.0).toFloat()
      samples.put((tip.nibRotationDegrees ?: previous).toDouble())
    }
    activeStrokeTilts?.let { samples ->
      val previous = samples.optDouble(samples.length() - 1, 0.0).toFloat()
      samples.put((tip.tiltFactor ?: previous).toDouble())
    }
    activeStrokeWidths?.let { widths ->
      val factor = if (activeStrokePressureEnabled && stylusInput && pressure.isFinite() && pressure > 0f) {
        pressureWidthFactor(pressure, activeStrokePressureSensitivity)
      } else 1f
      widths.put(factor.toDouble())
      activeStrokePressureMin = min(activeStrokePressureMin, factor)
      activeStrokePressureMax = max(activeStrokePressureMax, factor)
      if (activeStrokePressureMax - activeStrokePressureMin >= MIN_VARIABLE_PRESSURE_DELTA) {
        stroke.put("widths", widths)
      }
    }
  }

  private fun updateSmartShapeHoldPoint(point: PagePoint, scale: Float) {
    val tolerance = 3.5f / scale.coerceAtLeast(0.5f)
    val anchor = activeSmartShapeHoldAnchor
    if (anchor == null || hypot(point.x - anchor.x, point.y - anchor.y) > tolerance) {
      activeSmartShapeHoldAnchor = point
      activeStrokeLastMovementUptime = SystemClock.uptimeMillis()
      cancelSmartShapeRecognition(clearPreview = true)
    }
    activeSmartShapeLastRawPoint = point
  }

  private fun scheduleSmartShapeRecognition() {
    val points = activeStrokePoints ?: return
    val stroke = activeStroke ?: return
    if (!smartShapesEnabled || activeGestureTool !in setOf("pen", "pencil", "highlight")
      || points.length() < MIN_SMART_SHAPE_POINTS * 2 || smartShapeRecognitionTask != null
    ) return
    val strokeId = stroke.optString("id")
    val delay = (smartShapeHoldDelayMs - (SystemClock.uptimeMillis() - activeStrokeLastMovementUptime))
      .coerceAtLeast(0L)
    val task = object : Runnable {
      override fun run() {
        if (smartShapeRecognitionTask !== this) return
        smartShapeRecognitionTask = null
        val currentStroke = activeStroke ?: return
        if (currentStroke.optString("id") != strokeId) return
        val remaining = smartShapeHoldDelayMs -
          (SystemClock.uptimeMillis() - activeStrokeLastMovementUptime)
        if (remaining > 0L) {
          scheduleSmartShapeRecognition()
          return
        }
        if (!isSmartShapeHoldStable()) return
        val preview = recognizedSmartShapeAnnotation(currentStroke) ?: return
        activeSmartShapePreview = preview
        invalidate()
      }
    }
    smartShapeRecognitionTask = task
    mainHandler.postDelayed(task, delay)
  }

  private fun isSmartShapeHoldStable(): Boolean {
    val anchor = activeSmartShapeHoldAnchor ?: return false
    val last = activeSmartShapeLastRawPoint ?: return false
    val tolerance = 3.5f / (baseScale() * zoom).coerceAtLeast(0.5f)
    return nativePdfSmartShapeHoldIsStable(
      SystemClock.uptimeMillis() - activeStrokeLastMovementUptime,
      smartShapeHoldDelayMs,
      last.x,
      last.y,
      anchor.x,
      anchor.y,
      tolerance,
    )
  }

  private fun recognizedSmartShapeAnnotation(stroke: JSONObject): JSONObject? {
    if (!smartShapesEnabled || activeGestureTool !in setOf("pen", "pencil", "highlight")
      || !isSmartShapeHoldStable()
    ) return null
    val points = activeStrokePoints ?: return null
    if (points.length() < MIN_SMART_SHAPE_POINTS * 2) return null
    val flatPoints = List(points.length()) { index -> points.optDouble(index, Double.NaN).toFloat() }
    val recognized = recognizeNativePdfSmartShape(flatPoints, smartShapeSensitivity) ?: return null
    val widthFactors = stroke.optJSONArray("widths")?.let { widths ->
      List(widths.length()) { index -> widths.optDouble(index, Double.NaN).toFloat() }
    }
    val shapeType = if (recognized.type == "circle") "ellipse" else recognized.type
    val shape = JSONObject()
      .put("id", stroke.optString("id"))
      .put("type", shapeType)
      .put("color", stroke.optString("color", activeColor))
      .put(
        "width",
        stroke.optDouble("width", activeWidth.toDouble()).toFloat() *
          nativePdfSmartShapePressureWidthFactor(widthFactors),
      )
      .put("opacity", stroke.optDouble("opacity", 1.0))
    if (stroke.optString("type") == "highlight") shape.put("highlightInk", true)
    if (recognized.type in setOf("line", "arrow", "rect", "ellipse", "circle")) {
      shape.put("x1", recognized.x1.toDouble())
        .put("y1", recognized.y1.toDouble())
        .put("x2", recognized.x2.toDouble())
        .put("y2", recognized.y2.toDouble())
    } else {
      val shapePoints = JSONArray()
      recognized.points.forEach { shapePoints.put(it.toDouble()) }
      shape.put("points", shapePoints)
      if (recognized.closed) shape.put("closed", true)
      if (recognized.straightSegments) shape.put("straightSegments", true)
    }
    recognized.shapeKind?.let { shape.put("shapeKind", it) }
    if (recognized.chevronHead) shape.put("chevronHead", true)
    if (recognized.doubleHead) shape.put("doubleHead", true)
    if (recognized.arrowHead) shape.put("arrowHead", true)
    if (recognized.smooth) shape.put("smooth", true)
    if (recognized.cloud) shape.put("cloud", true)
    if (recognized.heart) shape.put("heart", true)
    if (recognized.breaks.isNotEmpty()) {
      shape.put("breaks", JSONArray().apply { recognized.breaks.forEach { put(it) } })
    }
    return shape
  }

  private fun cancelSmartShapeRecognition(clearPreview: Boolean) {
    smartShapeRecognitionTask?.let(mainHandler::removeCallbacks)
    smartShapeRecognitionTask = null
    if (clearPreview && activeSmartShapePreview != null) {
      activeSmartShapePreview = null
      invalidate()
    }
  }

  private fun resetSmartShapeRecognitionState() {
    cancelSmartShapeRecognition(clearPreview = false)
    activeSmartShapePreview = null
    activeSmartShapeHoldAnchor = null
    activeSmartShapeLastRawPoint = null
    activeStrokeLastMovementUptime = 0L
  }

  fun restoreLastRecognizedShape(): Boolean {
    val candidate = lastSmartShapeRestore ?: return false
    val key = annotationKey(candidate.pageIndex, candidate.objectId)
    val current = persistedAnnotations[key]
    if (!canRestoreNativePdfSmartShape(
        candidate,
        current?.optString("id"),
        current?.toString(),
        SystemClock.uptimeMillis(),
      )
    ) {
      clearSmartShapeRestore()
      return false
    }
    val objects = annotationsByPage[candidate.pageIndex] ?: run {
      clearSmartShapeRestore()
      return false
    }
    val index = objects.indexOfFirst { it.optString("id") == candidate.objectId }
    if (index < 0) {
      clearSmartShapeRestore()
      return false
    }
    val original = JSONObject(candidate.originalJson)
    objects[index] = original
    emitUpsert(candidate.pageIndex, original)
    clearSmartShapeRestore()
    invalidate()
    return true
  }

  private fun rememberSmartShapeRestore(original: JSONObject, recognized: JSONObject, pageIndex: Int) {
    clearSmartShapeRestore()
    val candidate = NativePdfSmartShapeRestore(
      pageIndex = pageIndex,
      objectId = recognized.optString("id"),
      originalJson = original.toString(),
      recognizedJson = recognized.toString(),
      expiresAtUptimeMillis = SystemClock.uptimeMillis() + SMART_SHAPE_RESTORE_WINDOW_MS,
    )
    lastSmartShapeRestore = candidate
    onSmartShapeRestoreAvailabilityChanged?.invoke(true)
    val task = Runnable {
      if (lastSmartShapeRestore === candidate) clearSmartShapeRestore()
    }
    smartShapeRestoreExpiryTask = task
    mainHandler.postDelayed(task, SMART_SHAPE_RESTORE_WINDOW_MS)
  }

  private fun clearSmartShapeRestore() {
    smartShapeRestoreExpiryTask?.let(mainHandler::removeCallbacks)
    smartShapeRestoreExpiryTask = null
    val wasAvailable = lastSmartShapeRestore != null
    lastSmartShapeRestore = null
    if (wasAvailable) onSmartShapeRestoreAvailabilityChanged?.invoke(false)
  }

  private fun commitStroke() {
    val stroke = activeStroke
    val points = activeStrokePoints
    val pageIndex = activeStrokePageIndex
    var autoSelectedShapeId: String? = null
    if (stroke != null && points != null && points.length() >= 2 && pageIndex in pageSizes.indices) {
      if (activeStrokeWidths != null &&
        activeStrokePressureMax - activeStrokePressureMin >= MIN_VARIABLE_PRESSURE_DELTA
      ) {
        stroke.put("widths", activeStrokeWidths)
      } else {
        stroke.remove("widths")
      }
      activeStrokeNibRotations?.let { stroke.put("nibRotations", it) } ?: stroke.remove("nibRotations")
      activeStrokeTilts?.let { stroke.put("tilts", it) } ?: stroke.remove("tilts")
      val recognizedShape = recognizedSmartShapeAnnotation(stroke)
      val objects = annotationsByPage.getOrPut(pageIndex) { mutableListOf() }
      objects.add(stroke)
      emitUpsert(pageIndex, stroke)
      if (recognizedShape != null) {
        val strokeIndex = objects.indexOfLast { it.optString("id") == stroke.optString("id") }
        if (strokeIndex >= 0) {
          objects[strokeIndex] = recognizedShape
          rememberSmartShapeRestore(stroke, recognizedShape, pageIndex)
          autoSelectedShapeId = recognizedShape.optString("id")
          val brush = stroke.optString("brush", activeBrush)
          val annotationType = stroke.optString("type", "pen")
          smartShapeSelectionReturnStyle = NativePdfSmartShapeInkStyle(
            tool = nativePdfSmartShapeResumeTool(annotationType, brush),
            annotationType = annotationType,
            color = stroke.optString("color", activeColor),
            width = stroke.optDouble("width", activeWidth.toDouble()).toFloat(),
            brush = brush,
            brushPresetId = stroke.optString("brushPresetId").takeIf { it.isNotBlank() },
            opacity = stroke.optDouble("opacity", activeOpacity.toDouble()).toFloat(),
            pressureSensitivity = activeStrokePressureSensitivity,
          )
        }
        emitUpsert(pageIndex, recognizedShape)
      }
    }
    resetSmartShapeRecognitionState()
    activeStroke = null
    activeStrokePoints = null
    activeStrokePressureEnabled = false
    activeStrokePressureSensitivity = pressureSensitivity
    activeStrokeWidths = null
    activeStrokeNibRotations = null
    activeStrokeTilts = null
    activeStrokePressureMin = Float.POSITIVE_INFINITY
    activeStrokePressureMax = Float.NEGATIVE_INFINITY
    activeStrokePageIndex = -1
    activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
    autoSelectedShapeId?.let { objectId ->
      activeTool = "select"
      activeGestureTool = "select"
      selectedAnnotationId = objectId
      selectedAnnotationIds.clear()
      selectedAnnotationIds.add(objectId)
      selectedAnnotationPage = pageIndex
      notifySelectionChanged(pageIndex)
      onActiveToolChanged?.invoke("select", smartShapeSelectionReturnStyle)
    }
    invalidate()
  }

  private fun cancelStroke() {
    resetSmartShapeRecognitionState()
    activeStroke = null
    activeStrokePoints = null
    activeStrokePressureEnabled = false
    activeStrokePressureSensitivity = pressureSensitivity
    activeStrokeWidths = null
    activeStrokeNibRotations = null
    activeStrokeTilts = null
    activeStrokePressureMin = Float.POSITIVE_INFINITY
    activeStrokePressureMax = Float.NEGATIVE_INFINITY
    activeStrokePageIndex = -1
    activeStrokePointerId = MotionEvent.INVALID_POINTER_ID
    invalidate()
  }

  private fun pressureWidthFactor(pressure: Float, sensitivity: Int): Float {
    if (!pressure.isFinite()) return 1f
    val actualFactor = 0.35f + pressure.coerceIn(0f, 1f) * 1.1f
    val blend = (sensitivity / 100f).coerceIn(0f, 2f)
    return (1f + (actualFactor - 1f) * blend).coerceIn(0.1f, 2f)
      .let { (it * 100f).roundToInt() / 100f }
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

  private val bookPageTurnFrame = object : Runnable {
    override fun run() {
      val turn = bookPageTurnAnimation ?: return
      if (released) return
      if (SystemClock.uptimeMillis() - turn.startedAt >= BOOK_PAGE_TURN_DURATION_MS) {
        bookPageTurnAnimation = null
        invalidate()
        refreshVisiblePages()
        flushViewportState()
        return
      }
      invalidate()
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
    failedRenderScales.keys.removeAll { it !in desired }
    renderRetryAttempts.keys.removeAll { it !in desired }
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
        if (failedScale != null && abs(failedScale - request.scale) < FAILED_SCALE_MATCH_EPSILON) {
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
    refreshSourceReferenceRequests()
    removeCallbacks(viewportStateSettler)
    postDelayed(viewportStateSettler, VIEWPORT_STATE_SETTLE_MS)
  }

  private fun buildRenderPlan(): List<RenderRequest> {
    if (bookMode) {
      val current = (activePage - 1).coerceIn(0, pageSizes.lastIndex)
      val indices = listOf(current, current + 1, current - 1)
        .filter { it in pageSizes.indices }
      return indices.mapIndexed { order, pageIndex ->
        val priority = if (order == 0) PRIORITY_VISIBLE else PRIORITY_NEIGHBOR
        val desiredScale = effectiveBitmapScale(pageSizes[pageIndex], max(baseScaleX(), baseScaleY()) * zoom)
        RenderRequest(pageIndex, desiredScale, priority, abs(pageIndex - current))
      }.sortedWith(
        compareBy<RenderRequest> { it.priority }
          .thenBy { it.distance }
          .thenBy { it.pageIndex },
      )
    }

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
      val desiredScale = effectiveBitmapScale(pageSizes[pageIndex], max(baseScaleX(), baseScaleY()) * zoom)
      RenderRequest(pageIndex, desiredScale, order.first, order.second)
    }.sortedWith(
      compareBy<RenderRequest> { it.priority }
        .thenBy { it.distance }
        .thenBy { it.pageIndex },
    )
  }

  private fun refreshSourceReferenceRequests() {
    if (!sourceReferenceOverlayEnabled || sourceReferencePageSizes.isEmpty() || sourcePageByBoardPage.isEmpty()) {
      synchronized(sourceReferenceLock) {
        desiredSourceReferenceRequests.clear()
        pendingSourceReferenceRequests.clear()
      }
      return
    }

    val visibleReferenceCount = visiblePages.count { sourcePageByBoardPage.containsKey(it) }.coerceAtLeast(1)
    val desired = visiblePages.mapNotNull { boardPageIndex ->
      val sourcePageIndex = sourcePageByBoardPage[boardPageIndex] ?: return@mapNotNull null
      val sourceSize = sourceReferencePageSizes[sourcePageIndex] ?: return@mapNotNull null
      val boardSize = pageSizes.getOrNull(boardPageIndex) ?: return@mapNotNull null
      val requestedScale = max(
        boardSize.width * baseScaleX() * zoom / sourceSize.width,
        boardSize.height * baseScaleY() * zoom / sourceSize.height,
      )
      SourceReferenceRequest(
        boardPageIndex = boardPageIndex,
        sourcePageIndex = sourcePageIndex,
        scale = effectiveSourceReferenceScale(sourceSize, requestedScale, visibleReferenceCount),
        distance = abs(boardPageIndex - pageAt(scrollYpx + frameHeight / 2f)),
      )
    }.sortedWith(compareBy<SourceReferenceRequest> { it.distance }.thenBy { it.boardPageIndex })

    synchronized(sourceReferenceLock) {
      desiredSourceReferenceRequests.clear()
      desired.forEach { desiredSourceReferenceRequests[it.boardPageIndex] = it }
      pendingSourceReferenceRequests.keys.removeAll { it !in desiredSourceReferenceRequests }
      for (request in desired) {
        val cached = sourceReferenceCache[request.boardPageIndex]
        if (cached != null && cached.scale >= request.scale * CACHE_QUALITY_RATIO
          && cached.scale <= request.scale * SOURCE_REFERENCE_SCALE_OVERSIZE_RATIO
        ) {
          pendingSourceReferenceRequests.remove(request.boardPageIndex)
          continue
        }
        val inFlight = inFlightSourceReferenceRequests[request.boardPageIndex]
        if (inFlight != null && inFlight.sourcePageIndex == request.sourcePageIndex
          && inFlight.scale >= request.scale * CACHE_QUALITY_RATIO
          && inFlight.scale <= request.scale * SOURCE_REFERENCE_SCALE_OVERSIZE_RATIO
        ) continue
        pendingSourceReferenceRequests[request.boardPageIndex] = request
      }
      if (pendingSourceReferenceRequests.isNotEmpty() && !sourceReferenceDrainQueued) {
        sourceReferenceDrainQueued = true
        try {
          renderWorker.execute { drainSourceReferenceRequests() }
        } catch (_: Exception) {
          sourceReferenceDrainQueued = false
        }
      }
    }
  }

  private fun drainSourceReferenceRequests() {
    while (!released) {
      val request = synchronized(sourceReferenceLock) {
        val next = pendingSourceReferenceRequests.values.minWithOrNull(
          compareBy<SourceReferenceRequest> { it.distance }.thenBy { it.boardPageIndex },
        )
        if (next == null) {
          sourceReferenceDrainQueued = false
          return
        }
        pendingSourceReferenceRequests.remove(next.boardPageIndex)
        inFlightSourceReferenceRequests[next.boardPageIndex] = next
        next
      }

      val bitmap = renderSourceReference(request)
      if (bitmap == null) {
        synchronized(sourceReferenceLock) {
          if (inFlightSourceReferenceRequests[request.boardPageIndex] == request) {
            inFlightSourceReferenceRequests.remove(request.boardPageIndex)
          }
        }
        continue
      }

      val stillDesired = synchronized(sourceReferenceLock) {
        desiredSourceReferenceRequests[request.boardPageIndex]?.sourcePageIndex == request.sourcePageIndex
      }
      if (stillDesired && !released) {
        mainHandler.post {
          synchronized(sourceReferenceLock) {
            if (inFlightSourceReferenceRequests[request.boardPageIndex] == request) {
              inFlightSourceReferenceRequests.remove(request.boardPageIndex)
            }
          }
          acceptSourceReference(request, bitmap)
        }
      } else {
        bitmap.recycle()
        synchronized(sourceReferenceLock) {
          if (inFlightSourceReferenceRequests[request.boardPageIndex] == request) {
            inFlightSourceReferenceRequests.remove(request.boardPageIndex)
          }
        }
      }
    }
    synchronized(sourceReferenceLock) {
      sourceReferenceDrainQueued = false
    }
  }

  private fun renderSourceReference(request: SourceReferenceRequest): Bitmap? {
    if (released) return null
    val renderer = workerSourceReferenceRenderer ?: return null
    val size = workerSourceReferencePageSizes[request.sourcePageIndex] ?: return null
    var bitmap: Bitmap? = null
    try {
      val scale = effectiveSourceReferenceScale(size, request.scale)
      val rendered = Bitmap.createBitmap(
        max(1, (size.width * scale).roundToInt()),
        max(1, (size.height * scale).roundToInt()),
        Bitmap.Config.ARGB_8888,
      )
      bitmap = rendered
      rendered.eraseColor(Color.WHITE)
      val page = renderer.openPage(request.sourcePageIndex)
      try {
        page.render(rendered, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      } finally {
        page.close()
      }
      val stillDesired = synchronized(sourceReferenceLock) {
        desiredSourceReferenceRequests[request.boardPageIndex]?.sourcePageIndex == request.sourcePageIndex
      }
      if (!stillDesired || released) {
        rendered.recycle()
        return null
      }
      return rendered
    } catch (error: Exception) {
      bitmap?.recycle()
      Log.w(TAG, "Failed to render source page ${request.sourcePageIndex + 1}", error)
      return null
    } catch (error: OutOfMemoryError) {
      bitmap?.recycle()
      Log.w(TAG, "Source-page reference exceeded the available bitmap memory", error)
      return null
    }
  }

  private fun acceptSourceReference(request: SourceReferenceRequest, bitmap: Bitmap) {
    val currentDesired = synchronized(sourceReferenceLock) {
      desiredSourceReferenceRequests[request.boardPageIndex]?.sourcePageIndex == request.sourcePageIndex
    }
    if (released || !currentDesired) {
      bitmap.recycle()
      return
    }
    val sourceWidth = sourceReferencePageSizes[request.sourcePageIndex]?.width?.toFloat()
    if (sourceWidth == null || sourceWidth <= 0f) {
      bitmap.recycle()
      return
    }
    val resultScale = bitmap.width.toFloat() / sourceWidth
    val current = sourceReferenceCache[request.boardPageIndex]
    if (current != null && current.scale >= resultScale * CACHE_QUALITY_RATIO
      && current.scale <= resultScale * SOURCE_REFERENCE_SCALE_OVERSIZE_RATIO
    ) {
      bitmap.recycle()
      refreshSourceReferenceRequests()
      return
    }
    sourceReferenceCache[request.boardPageIndex] = CachedPage(bitmap, resultScale)
    sourceReferenceBitmapBytes += bitmap.allocationByteCount
    if (current != null) sourceReferenceBitmapBytes -= current.bitmap.allocationByteCount
    trimSourceReferenceCache()
    invalidate()
    refreshSourceReferenceRequests()
  }

  private fun trimSourceReferenceCache() {
    while (sourceReferenceBitmapBytes > MAX_SOURCE_REFERENCE_BITMAP_BYTES) {
      val candidate = sourceReferenceCache.entries.firstOrNull {
        it.key !in visiblePages && synchronized(sourceReferenceLock) {
          it.key !in desiredSourceReferenceRequests
        }
      } ?: return
      sourceReferenceCache.remove(candidate.key)
      sourceReferenceBitmapBytes -= candidate.value.bitmap.allocationByteCount
      // Do not recycle: Android may still reference the bitmap in a submitted frame.
    }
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

  private fun renderOcrRegion(pageIndex: Int, region: NativePdfTextRegion): String {
    check(!released) { "PDF viewport is closed." }
    val pdf = workerRenderer ?: error("PDF renderer is unavailable.")
    val size = workerPageSizes.getOrNull(pageIndex) ?: error("PDF page is unavailable.")
    val left = (region.left.coerceIn(0f, 1f) * size.width).roundToInt().coerceIn(0, size.width - 1)
    val top = (region.top.coerceIn(0f, 1f) * size.height).roundToInt().coerceIn(0, size.height - 1)
    val right = (region.right.coerceIn(0f, 1f) * size.width).roundToInt().coerceIn(left + 1, size.width)
    val bottom = (region.bottom.coerceIn(0f, 1f) * size.height).roundToInt().coerceIn(top + 1, size.height)
    val quad = region.quadPoints?.takeIf { it.size == 8 }?.mapIndexed { index, value ->
      value * if (index % 2 == 0) size.width else size.height
    }
    val regionWidth = if (quad == null) {
      (right - left).toFloat()
    } else {
      (distance(quad[0], quad[1], quad[2], quad[3]) +
        distance(quad[6], quad[7], quad[4], quad[5])) / 2f
    }
    val regionHeight = if (quad == null) {
      (bottom - top).toFloat()
    } else {
      (distance(quad[0], quad[1], quad[6], quad[7]) +
        distance(quad[2], quad[3], quad[4], quad[5])) / 2f
    }
    val pixelScale = sqrt(MAX_OCR_IMAGE_PIXELS.toFloat() / (regionWidth.toFloat() * regionHeight))
    val edgeScale = MAX_OCR_IMAGE_EDGE.toFloat() / max(regionWidth, regionHeight)
    val scale = min(MAX_OCR_IMAGE_SCALE, min(pixelScale, edgeScale)).coerceAtLeast(0.1f)
    val outputWidth = max(1, (regionWidth * scale).roundToInt())
    val outputHeight = max(1, (regionHeight * scale).roundToInt())
    val bitmap = Bitmap.createBitmap(outputWidth, outputHeight, Bitmap.Config.ARGB_8888)
    val output = ByteArrayOutputStream()
    try {
      bitmap.eraseColor(Color.WHITE)
      val transform = if (quad == null) {
        Matrix().apply {
          setScale(scale, scale)
          postTranslate(-left * scale, -top * scale)
        }
      } else {
        val source = FloatArray(8) { quad[it] }
        val destination = floatArrayOf(
          0f, 0f,
          outputWidth.toFloat(), 0f,
          outputWidth.toFloat(), outputHeight.toFloat(),
          0f, outputHeight.toFloat(),
        )
        Matrix().apply {
          check(setPolyToPoly(source, 0, destination, 0, 4)) {
            "Selected PDF quadrilateral cannot be rectified."
          }
        }
      }
      val page = pdf.openPage(pageIndex)
      try {
        page.render(
          bitmap,
          Rect(0, 0, outputWidth, outputHeight),
          transform,
          PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY,
        )
      } finally {
        page.close()
      }
      check(bitmap.compress(Bitmap.CompressFormat.JPEG, OCR_IMAGE_JPEG_QUALITY, output)) {
        "Could not encode selected PDF region."
      }
      check(output.size() <= MAX_OCR_IMAGE_BYTES) { "Selected region image is too large." }
      return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    } finally {
      bitmap.recycle()
      output.close()
    }
  }

  private fun distance(x1: Float, y1: Float, x2: Float, y2: Float): Float =
    hypot((x2 - x1).toDouble(), (y2 - y1).toDouble()).toFloat()

  private fun renderTeacherCropRegion(
    pageIndex: Int,
    points: List<Float>,
    sourceWidth: Int,
    sourceHeight: Int,
    region: NativePdfTextRegion,
  ): String {
    check(!released) { "PDF viewport is closed." }
    val pdf = workerRenderer ?: error("PDF renderer is unavailable.")
    val size = workerPageSizes.getOrNull(pageIndex) ?: error("PDF page is unavailable.")
    val left = (region.left * size.width).roundToInt().coerceIn(0, size.width - 1)
    val top = (region.top * size.height).roundToInt().coerceIn(0, size.height - 1)
    val right = (region.right * size.width).roundToInt().coerceIn(left + 1, size.width)
    val bottom = (region.bottom * size.height).roundToInt().coerceIn(top + 1, size.height)
    val regionWidth = right - left
    val regionHeight = bottom - top
    val pixelScale = sqrt(MAX_TEACHER_CROP_PIXELS.toFloat() / (regionWidth.toFloat() * regionHeight))
    val edgeScale = MAX_TEACHER_CROP_EDGE.toFloat() / max(regionWidth, regionHeight)
    val scale = min(MAX_TEACHER_CROP_SCALE, min(pixelScale, edgeScale)).coerceAtLeast(0.1f)
    val outputWidth = max(1, (regionWidth * scale).roundToInt())
    val outputHeight = max(1, (regionHeight * scale).roundToInt())
    val bitmap = Bitmap.createBitmap(outputWidth, outputHeight, Bitmap.Config.ARGB_8888)
    val output = ByteArrayOutputStream()
    try {
      bitmap.eraseColor(Color.WHITE)
      val transform = Matrix().apply {
        setScale(scale, scale)
        postTranslate(-left * scale, -top * scale)
      }
      val page = pdf.openPage(pageIndex)
      try {
        page.render(
          bitmap,
          Rect(0, 0, outputWidth, outputHeight),
          transform,
          PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY,
        )
      } finally {
        page.close()
      }

      val selectionPath = Path()
      val pathPoints = nativePdfTeacherCropPathPoints(
        points,
        sourceWidth,
        sourceHeight,
        size.width,
        size.height,
        left,
        top,
        scale,
      ) ?: error("Selected PDF region is invalid.")
      for (index in pathPoints.indices step 2) {
        val x = pathPoints[index]
        val y = pathPoints[index + 1]
        if (index == 0) selectionPath.moveTo(x, y) else selectionPath.lineTo(x, y)
      }
      selectionPath.close()
      val maskCanvas = Canvas(bitmap)
      @Suppress("DEPRECATION")
      maskCanvas.clipPath(selectionPath, android.graphics.Region.Op.DIFFERENCE)
      maskCanvas.drawColor(Color.TRANSPARENT, android.graphics.PorterDuff.Mode.CLEAR)

      check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)) {
        "Could not encode selected PDF region."
      }
      check(output.size() <= MAX_TEACHER_CROP_BYTES) { "Selected crop image is too large." }
      return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    } finally {
      bitmap.recycle()
      output.close()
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
    renderRetryAttempts.remove(request.pageIndex)
    trimCache()
    invalidate()
    refreshVisiblePages()
    queueSourceReferenceDocumentLoad()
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
      val attempts = renderRetryAttempts[request.pageIndex] ?: 0
      if (request.pageIndex in visiblePages && attempts < MAX_VISIBLE_RENDER_RETRIES) {
        renderRetryAttempts[request.pageIndex] = attempts + 1
        postDelayed({
          if (released || request.pageIndex !in visiblePages) return@postDelayed
          failedRenderScales.remove(request.pageIndex)
          refreshVisiblePages()
        }, VISIBLE_RENDER_RETRY_DELAY_MS * (attempts + 1L))
      }
    }
  }

  private fun isPageDesired(pageIndex: Int): Boolean = synchronized(renderLock) {
    desiredScales.containsKey(pageIndex)
  }

  private fun trimCache() {
    while (cache.size > MAX_CACHED_PAGES || bitmapBytes > pageBitmapCacheBudgetBytes) {
      // Never evict a page the current render plan still wants: it would be requested again at once,
      // and large landscape pages would then re-render forever.
      val candidate = cache.entries.firstOrNull {
        it.key !in visiblePages && !isPageDesired(it.key)
      } ?: return
      cache.remove(candidate.key)
      bitmapBytes -= candidate.value.bitmap.allocationByteCount
      failedRenderScales.remove(candidate.key)
      renderRetryAttempts.remove(candidate.key)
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
        rebuildDisplayPageGeometry()
        documentReady = true
        activePage = requestedPage.coerceIn(1, pageSizes.size)
        applyInitialPagePosition()
        pageGeometryListener?.invoke(pageSizes.map { it.width to it.height })
        onPageChanged(activePage, pageSizes.size)
        refreshVisiblePages()
      }
    } catch (_: Exception) {
      mainHandler.post {
        if (!released) errorListener?.invoke("تعذر قراءة PDF في العارض الأصلي. قد يكون محميًا أو غير مدعوم.")
      }
    }
  }

  private fun queueSourceReferenceDocumentLoad() {
    val sourceFile = sourceReferencePdfFile
    if (released || !sourceReferenceOverlayEnabled || sourceFile?.isFile != true
      || sourceReferenceDocumentLoadAttempted
    ) return
    sourceReferenceDocumentLoadAttempted = true
    try {
      renderWorker.execute { loadSourceReferenceDocument(sourceFile) }
    } catch (_: Exception) {}
  }

  /** Load mapped reference-page metadata after the first board raster is already queued. */
  private fun loadSourceReferenceDocument(sourceFile: File) {
    var descriptor: ParcelFileDescriptor? = null
    var renderer: PdfRenderer? = null
    try {
      if (released) return
      descriptor = ParcelFileDescriptor.open(sourceFile, ParcelFileDescriptor.MODE_READ_ONLY)
      renderer = PdfRenderer(descriptor)
      val mappings = NativePdfSourcePageReferences.parse(
        penStyle.optJSONObject("sourcePageReferences")?.toString().orEmpty(),
        workerPageSizes.size,
        renderer.pageCount,
      )
      val measuredSizes = mutableMapOf<Int, PageSize>()
      for (index in mappings.values.toSet()) {
        if (released) return
        val page = renderer.openPage(index)
        val size = try {
          PageSize(page.width, page.height)
        } finally {
          page.close()
        }
        measuredSizes[index] = size
      }
      if (released || measuredSizes.isEmpty()) return
      workerSourceReferenceRenderer = renderer
      workerSourceReferenceDescriptor = descriptor
      workerSourceReferencePageSizes = measuredSizes
      renderer = null
      descriptor = null
      mainHandler.post {
        if (released) return@post
        sourceReferencePageSizes.clear()
        sourceReferencePageSizes.putAll(measuredSizes)
        sourcePageByBoardPage.clear()
        sourcePageByBoardPage.putAll(mappings)
        refreshVisiblePages()
      }
    } catch (error: Exception) {
      Log.w(TAG, "Source-page reference PDF could not be opened", error)
    } finally {
      runCatching { renderer?.close() }
      runCatching { descriptor?.close() }
    }
  }

  private fun applyInitialPagePosition() {
    if (initialPositionApplied || !documentReady || frameWidth <= 0 || frameHeight <= 0) return
    val anchorIndex = initialAnchorPageRequested.coerceIn(1, pageSizes.size) - 1
    scrollYpx = if (bookMode) 0f else pageTop(anchorIndex) +
      initialAnchorOffset * displayPageBounds(anchorIndex).height * baseScaleY() * zoom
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

  private fun pageRotation(pageIndex: Int): Float =
    normalizeNativePdfRotation(pageRotationOverrides.optDouble((pageIndex + 1).toString(), defaultPageRotation.toDouble()).toFloat())

  private fun pageTransform(pageIndex: Int, scaleX: Float, scaleY: Float): NativePdfPageTransform {
    val size = pageSizes[pageIndex]
    return NativePdfPageTransform(
      size.width.toFloat(),
      pageContentHeight(pageIndex),
      pageRotation(pageIndex),
      scaleX,
      scaleY,
    )
  }

  private fun displayPageBounds(pageIndex: Int): NativePdfPageBounds =
    pageTransform(pageIndex, 1f, 1f).displayBounds

  private fun pageContentHeight(pageIndex: Int): Float {
    val size = pageSizes.getOrNull(pageIndex) ?: return 1f
    return NativeMiniWhiteboardLayout.flow(
      size.height.toFloat(),
      miniWhiteboardSpecs.filter { it.page == pageIndex + 1 },
    ).height
  }

  private fun miniWhiteboardPlacements(pageIndex: Int): List<NativeMiniWhiteboardPlacement> {
    val size = pageSizes.getOrNull(pageIndex) ?: return emptyList()
    return NativeMiniWhiteboardLayout.flow(
      size.height.toFloat(),
      miniWhiteboardSpecs.filter { it.page == pageIndex + 1 },
    ).extensions
  }

  private fun dispatchMiniWhiteboardLayout() {
    val listener = miniWhiteboardLayoutListener ?: return
    if (!documentReady || frameWidth <= 0 || frameHeight <= 0) {
      if (lastMiniWhiteboardBounds.isNotEmpty()) {
        lastMiniWhiteboardBounds = emptyList()
        listener(emptyList())
      }
      return
    }
    val scaleX = baseScaleX() * zoom
    val scaleY = baseScaleY() * zoom
    val visibleTop = scrollYpx - dp(4096)
    val visibleBottom = scrollYpx + frameHeight + dp(4096)
    val bounds = mutableListOf<NativeMiniWhiteboardScreenBounds>()
    val firstPage = pageAt(visibleTop.coerceAtLeast(0f)).coerceIn(0, pageSizes.lastIndex)
    val lastPage = pageAt(visibleBottom.coerceAtLeast(0f)).coerceIn(firstPage, pageSizes.lastIndex)
    for (pageIndex in firstPage..lastPage) {
      val top = pageTop(pageIndex)
      if (top > visibleBottom || top + displayPageBounds(pageIndex).height * scaleY < visibleTop) continue
      val transform = pageTransform(pageIndex, scaleX, scaleY)
      val pageLeft = (frameWidth - transform.displayBounds.width * scaleX) / 2f - scrollXpx
      miniWhiteboardPlacements(pageIndex).forEach { placement ->
        val corners = listOf(
          transform.pdfToDisplay(0f, placement.displayTop),
          transform.pdfToDisplay(pageSizes[pageIndex].width.toFloat(), placement.displayTop),
          transform.pdfToDisplay(0f, placement.displayTop + placement.displayHeight),
          transform.pdfToDisplay(pageSizes[pageIndex].width.toFloat(), placement.displayTop + placement.displayHeight),
        )
        val left = pageLeft + corners.minOf { it.x } * scaleX
        val right = pageLeft + corners.maxOf { it.x } * scaleX
        val itemTop = top - scrollYpx + corners.minOf { it.y } * scaleY
        val itemBottom = top - scrollYpx + corners.maxOf { it.y } * scaleY
        bounds.add(
          NativeMiniWhiteboardScreenBounds(
            id = placement.spec.id,
            page = pageIndex + 1,
            rect = RectF(left, itemTop, right.coerceAtLeast(left + 1f), itemBottom.coerceAtLeast(itemTop + 1f)),
            rotation = pageRotation(pageIndex),
            pageWidth = pageSizes[pageIndex].width,
            pageHeight = placement.displayHeight.toInt().coerceAtLeast(1),
          ),
        )
      }
    }
    if (bounds == lastMiniWhiteboardBounds) return
    lastMiniWhiteboardBounds = bounds
    listener(bounds)
  }

  private fun parseMiniWhiteboardSpecs(json: JSONArray?): List<NativeMiniWhiteboardSpec> {
    if (json == null) return emptyList()
    return (0 until json.length()).mapNotNull { index ->
      val item = json.optJSONObject(index) ?: return@mapNotNull null
      val id = item.optString("id").takeIf { it.isNotBlank() && it.length <= 120 } ?: return@mapNotNull null
      val page = item.optInt("page", 0).takeIf { it in 1..MAX_DOCUMENT_PAGES } ?: return@mapNotNull null
      val height = item.optDouble("height", Double.NaN).toFloat()
        .takeIf { it.isFinite() && it in 24f..4096f } ?: return@mapNotNull null
      val anchorY = item.optDouble("anchorY", 0.0).toFloat()
      val ratioValue = item.optDouble("anchorRatio", Double.NaN).toFloat()
      NativeMiniWhiteboardSpec(
        id = id,
        page = page,
        anchorY = anchorY,
        anchorRatio = ratioValue.takeIf { it.isFinite() }?.coerceIn(0f, 1f),
        height = height,
        collapsed = item.optBoolean("collapsed", false),
        order = item.optInt("order", index).coerceAtLeast(0),
      )
    }
  }

  private fun baseScaleX(): Float {
    val referenceIndex = (fitReferencePage - 1).coerceIn(0, pageSizes.lastIndex.coerceAtLeast(0))
    val referenceWidth = pageSizes.getOrNull(referenceIndex)?.let { displayPageBounds(referenceIndex).width } ?: widestPageWidth
    val widthScale = ((frameWidth - dp(PAGE_HORIZONTAL_INSET_DP)).coerceAtLeast(1) / referenceWidth)
      .coerceAtLeast(0.01f)
    if (fitMode != "page" && fitMode != "fill" && fitMode != "stretch") return widthScale
    val referenceHeight = pageSizes.getOrNull(referenceIndex)?.let { displayPageBounds(referenceIndex).height } ?: 1f
    val heightScale = ((frameHeight - dp(PAGE_VERTICAL_INSET_DP)).coerceAtLeast(1) / referenceHeight)
      .coerceAtLeast(0.01f)
    return when (fitMode) {
      "page" -> min(widthScale, heightScale)
      "fill" -> max(widthScale, heightScale)
      else -> widthScale
    }
  }

  private fun baseScaleY(): Float {
    if (fitMode != "stretch") return baseScaleX()
    val referenceIndex = (fitReferencePage - 1).coerceIn(0, pageSizes.lastIndex.coerceAtLeast(0))
    val referenceHeight = pageSizes.getOrNull(referenceIndex)?.let { displayPageBounds(referenceIndex).height } ?: 1f
    return ((frameHeight - dp(PAGE_VERTICAL_INSET_DP)).coerceAtLeast(1) / referenceHeight)
      .coerceAtLeast(0.01f)
  }

  private fun baseScale(): Float = sqrt(baseScaleX() * baseScaleY()).coerceAtLeast(0.01f)

  private fun rebuildDisplayPageGeometry() {
    prefixPageHeights.clear()
    widestPageWidth = 1f
    var accumulatedHeight = 0f
    pageSizes.indices.forEach { index ->
      val bounds = displayPageBounds(index)
      accumulatedHeight += bounds.height
      prefixPageHeights.add(accumulatedHeight)
      widestPageWidth = max(widestPageWidth, bounds.width)
    }
  }

  private fun captureViewportPageAnchor(viewportX: Float, viewportY: Float): ViewportPageAnchor {
    val pageIndex = pageAt(scrollYpx + viewportY).coerceIn(0, pageSizes.lastIndex)
    return ViewportPageAnchor(
      pageIndex = pageIndex,
      point = pagePoint(pageIndex, viewportX, viewportY),
      viewportX = viewportX,
      viewportY = viewportY,
    )
  }

  private fun restoreViewportPageAnchor(anchor: ViewportPageAnchor?) {
    if (anchor == null || anchor.pageIndex !in pageSizes.indices) {
      clampScroll()
      return
    }
    if (bookMode) activePage = anchor.pageIndex + 1
    val transform = pageTransform(anchor.pageIndex, baseScaleX() * zoom, baseScaleY() * zoom)
    val display = transform.pdfToDisplay(anchor.point.x, anchor.point.y)
    val pageLeft = (frameWidth - transform.displayBounds.width * transform.scaleX) / 2f
    scrollXpx = pageLeft + display.x * transform.scaleX - anchor.viewportX
    scrollYpx = pageTop(anchor.pageIndex) + display.y * transform.scaleY - anchor.viewportY
    clampScroll()
  }

  private fun pageTop(index: Int): Float {
    if (bookMode) {
      val pageHeight = displayPageBounds(index).height * baseScaleY() * zoom
      return nativePdfBookPageTop(pageHeight, frameHeight.toFloat(), 1f) ?: 0f
    }
    if (index <= 0) return 0f
    return (prefixPageHeights.getOrNull(index - 1) ?: 0f) * baseScaleY() * zoom +
      dp(PAGE_GAP_DP) * index
  }

  private fun pageAt(contentY: Float): Int {
    if (bookMode) return (activePage - 1).coerceIn(0, pageSizes.lastIndex.coerceAtLeast(0))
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
    return points * baseScaleY() * zoom + dp(PAGE_GAP_DP) * gaps
  }

  private fun maxScrollY(): Float = if (bookMode && pageSizes.isNotEmpty()) {
    val index = (activePage - 1).coerceIn(0, pageSizes.lastIndex)
    (pageTop(index) + displayPageBounds(index).height * baseScaleY() * zoom - frameHeight).coerceAtLeast(0f)
  } else {
    (totalHeight() - frameHeight).coerceAtLeast(0f)
  }

  private fun minScrollY(): Float = if (bookMode && pageSizes.isNotEmpty()) {
    min(0f, pageTop((activePage - 1).coerceIn(0, pageSizes.lastIndex)))
  } else {
    0f
  }

  private fun maxHorizontalOffset(): Float {
    val pageWidth = if (bookMode && pageSizes.isNotEmpty()) {
      displayPageBounds((activePage - 1).coerceIn(0, pageSizes.lastIndex)).width
    } else {
      widestPageWidth
    }
    val totalWidth = pageWidth * baseScaleX() * zoom
    return ((totalWidth - frameWidth).coerceAtLeast(0f) / 2f)
  }

  private fun clampScroll() {
    scrollYpx = scrollYpx.coerceIn(minScrollY(), maxScrollY())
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
    cancelEraserGesture()
    removeCallbacks(bookPageTurnFrame)
    bookPageTurnGesture = null
    bookPageTurnAnimation = null
    released = true
    clearSmartShapeRestore()
    cancelStroke()
    fling.forceFinished(true)
    removeCallbacks(flingFrame)
    removeCallbacks(viewportStateSettler)
    velocityTracker?.recycle()
    velocityTracker = null
    synchronized(renderLock) {
      pendingRequests.clear()
      desiredScales.clear()
    }
    synchronized(sourceReferenceLock) {
      desiredSourceReferenceRequests.clear()
      pendingSourceReferenceRequests.clear()
      inFlightSourceReferenceRequests.clear()
      sourceReferenceDrainQueued = false
    }
    // Leave cached bitmaps to GC; Android's render thread may still reference the last submitted frame.
    cache.clear()
    sourceReferenceCache.clear()
    sourceReferencePageSizes.clear()
    sourcePageByBoardPage.clear()
    sourceReferenceBitmapBytes = 0L
    annotationBitmapCache.clear()
    annotationBitmapRequests.clear()
    val assetFiles = annotationAssetFiles.values.toList()
    annotationAssetFiles.clear()
    failedRenderScales.clear()
    visiblePages.clear()
    bitmapBytes = 0L
    renderWorker.execute {
      closeWorkerDocument()
      assetFiles.forEach(File::delete)
    }
    renderWorker.shutdown()
  }

  private fun closeWorkerDocument() {
    runCatching { workerSourceReferenceRenderer?.close() }
    workerSourceReferenceRenderer = null
    runCatching { workerSourceReferenceDescriptor?.close() }
    workerSourceReferenceDescriptor = null
    workerSourceReferencePageSizes = emptyMap()
    runCatching { workerRenderer?.close() }
    workerRenderer = null
    runCatching { workerDescriptor?.close() }
    workerDescriptor = null
    workerPageSizes = emptyList()
  }

  companion object {
    private const val TAG = "NativePdfReader"
    private const val BOOK_PAGE_TURN_DURATION_MS = 320L
    private const val MIN_ZOOM = 0.6f
    private const val MAX_ZOOM = 5f
    private const val MIN_BITMAP_SCALE = 0.05f
    private const val PAGE_GAP_DP = 10
    private const val PAGE_HORIZONTAL_INSET_DP = 24
    private const val PAGE_VERTICAL_INSET_DP = 24
    private const val MAX_MINI_WHITEBOARDS = 128
    private const val MAX_MINI_WHITEBOARD_JSON_CHARS = 8 * 1024 * 1024
    private const val COVER_HANDLE_WIDTH_DP = 68
    private const val COVER_HANDLE_HEIGHT_DP = 36
    private const val SELECTION_HANDLE_SIZE_DP = 12
    private const val SELECTION_HANDLE_HIT_DP = 32
    private const val ROTATION_HANDLE_SIZE_DP = 13
    private const val ROTATION_HANDLE_GAP_DP = 28
    private const val ROTATION_HANDLE_HIT_DP = 24
    private const val TEXT_EDIT_DOUBLE_TAP_MS = 350L
    private const val MAX_CACHED_PAGES = 6
    private const val MAX_VISIBLE_RENDER_RETRIES = 2
    private const val VISIBLE_RENDER_RETRY_DELAY_MS = 350L
    private const val FAILED_SCALE_MATCH_EPSILON = 0.025f
    private const val DEFAULT_PAGE_BITMAP_CACHE_BYTES = 96L * 1024L * 1024L
    private const val MAX_SOURCE_REFERENCE_BITMAP_BYTES = 24L * 1024L * 1024L
    private const val MAX_SOURCE_REFERENCE_PIXELS = 2_000_000L
    private const val MAX_SOURCE_REFERENCE_SIDE = 3_072
    private const val SOURCE_REFERENCE_ALPHA = 56
    private const val MAX_OCR_IMAGE_EDGE = 2_048
    private const val MAX_OCR_IMAGE_PIXELS = 2_000_000
    private const val MAX_OCR_IMAGE_SCALE = 4f
    private const val MAX_OCR_IMAGE_BYTES = 2_500_000
    private const val OCR_IMAGE_JPEG_QUALITY = 88
    private const val MAX_TEACHER_CROP_EDGE = 3_072
    private const val MAX_TEACHER_CROP_PIXELS = 3_000_000
    private const val MAX_TEACHER_CROP_SCALE = 1.5f
    private const val MAX_TEACHER_CROP_BYTES = 8_000_000
    private const val DEFAULT_ANNOTATION_BITMAP_CACHE_BYTES = 24L * 1024L * 1024L
    private const val MAX_ANNOTATION_ASSET_BYTES = 30L * 1024L * 1024L
    private const val TEXT_LINE_HEIGHT = 1.4f
    private const val MAX_UNDO_HISTORY_COUNT = 100
    private const val MAX_UNDO_HISTORY_BYTES = 16L * 1024L * 1024L
    private const val MAX_BITMAP_PIXELS = 12_000_000
    private const val MAX_BITMAP_SIDE = 8192
    private const val CACHE_QUALITY_RATIO = 0.88f
    private const val SOURCE_REFERENCE_SCALE_OVERSIZE_RATIO = 1.12f
    private const val PRIORITY_VISIBLE = 0
    private const val PRIORITY_NEIGHBOR = 1
    private const val MIN_FLING_VELOCITY = 90
    private const val MAX_FLING_VELOCITY = 16_000f
    private const val SCALE_END_SETTLE_MS = 80L
    private const val VIEWPORT_STATE_SETTLE_MS = 140L
    private const val MIN_STROKE_POINT_DISTANCE = 0.15f
    private const val MIN_SMART_SHAPE_POINTS = 8
    private const val SMART_SHAPE_RESTORE_WINDOW_MS = 8_000L
    private const val MIN_VARIABLE_PRESSURE_DELTA = 0.02f
    private const val MAX_DOCUMENT_PAGES = 100_000
    private val ALLOWED_ANNOTATION_TYPES = setOf(
      "pen", "highlight", "line", "arrow", "rect", "ellipse", "triangle", "polyline",
      "angle", "curve", "text", "image", "solution-cover", "exam-question",
    )

    private fun effectiveSourceReferenceScale(
      size: PageSize,
      requestedScale: Float,
      visibleReferenceCount: Int = 1,
    ): Float {
      if (size.width <= 0 || size.height <= 0 || !requestedScale.isFinite() || requestedScale <= 0f) {
        return 0.001f
      }
      val byPixels = kotlin.math.sqrt(
        min(
          MAX_SOURCE_REFERENCE_PIXELS,
          (MAX_SOURCE_REFERENCE_BITMAP_BYTES / 4L / visibleReferenceCount.coerceAtLeast(1)).coerceAtLeast(1L),
        ).toDouble() / (size.width.toDouble() * size.height.toDouble()),
      ).toFloat()
      val bySide = min(
        MAX_SOURCE_REFERENCE_SIDE.toFloat() / size.width,
        MAX_SOURCE_REFERENCE_SIDE.toFloat() / size.height,
      )
      return min(requestedScale, min(byPixels, bySide)).coerceAtLeast(0.001f)
    }
  }
}
