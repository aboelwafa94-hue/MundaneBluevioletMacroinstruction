package com.abuelwafa.studio

import android.app.AlertDialog
import android.app.ProgressDialog
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.webkit.WebView
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/**
 * Hosts native PDF viewports above the existing Tauri WebView.
 *
 * React continues to own workspace chrome and layout. Each PDF view owns its
 * raster and gestures, so neither scroll frames nor pen samples cross the JS
 * bridge. Bounds and toolbar commands are sent only when workspace state changes.
 */
internal class NativePdfWorkspaceOverlay(
  private val activity: MainActivity,
  private val webView: WebView,
) : FrameLayout(activity) {
  private data class Viewport(
    val id: String,
    val docId: String,
    val annotationDocId: String,
    val pdfFile: File,
    val sourceReferencePdfFile: File?,
    val view: NativePdfReaderView,
    val annotationLayer: String,
    var zIndex: Int,
    val miniWhiteboards: MutableMap<String, MiniWhiteboardViewport> = linkedMapOf(),
    val pendingMiniWhiteboardIds: MutableSet<String> = mutableSetOf(),
    val pendingMiniWhiteboardAnnotations: MutableMap<String, List<JSONObject>> = mutableMapOf(),
    var miniWhiteboardSpecs: JSONArray = JSONArray(),
    var latestMiniWhiteboardBounds: List<NativeMiniWhiteboardScreenBounds> = emptyList(),
    var focusedMiniWhiteboardId: String? = null,
    var penStyle: JSONObject = JSONObject(),
  )

  private data class MiniWhiteboardViewport(
    val id: String,
    val pdfFile: File,
    val view: NativePdfReaderView,
    val resizeHandle: View,
    val collapsedStrip: TextView,
    val controls: LinearLayout,
    var appearanceSignature: String,
    var rotation: Float,
    var left: Int = Int.MIN_VALUE,
    var top: Int = Int.MIN_VALUE,
    var width: Int = 0,
    var height: Int = 0,
  )

  private val viewports = linkedMapOf<String, Viewport>()
  private val journalWorker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfWorkspaceJournal").apply { isDaemon = true }
  }
  private val textExtractionWorker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfTextExtraction").apply { isDaemon = true }
  }
  private val miniWhiteboardWorker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativeMiniWhiteboardPaper").apply { isDaemon = true }
  }
  private val pdfExportWorker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfExport").apply { isDaemon = true }
  }
  private var pdfExportBusy = false
  private var pdfExportProgressDialog: ProgressDialog? = null
  private var disposed = false

  init {
    setBackgroundColor(Color.TRANSPARENT)
    clipChildren = true
    clipToPadding = true
    isClickable = false
    isFocusable = false
  }

  fun attachViewport(
    viewportId: String,
    docId: String,
    pdfPath: String,
    annotationsPath: String?,
    pageNumber: Int,
    penStyleJson: String,
    zIndex: Int,
    leftCssPx: Float,
    topCssPx: Float,
    widthCssPx: Float,
    heightCssPx: Float,
    devicePixelRatio: Float,
    sourceReferencePdfPath: String?,
  ): Boolean {
    if (disposed || viewportId.isBlank() || viewportId.length > MAX_VIEWPORT_ID_LENGTH || docId.isBlank()) return false
    val pdfFile = File(pdfPath)
    if (!pdfFile.isFile || !pdfFile.canRead()) return false
    val sourceReferencePdfFile = sourceReferencePdfPath
      ?.takeIf { it.isNotBlank() }
      ?.let(::File)
    if (sourceReferencePdfFile != null
      && (!isOwnedSourceReferencePdf(sourceReferencePdfFile) || !sourceReferencePdfFile.canRead()
        || sourceReferencePdfFile.absolutePath == pdfFile.absolutePath)
    ) return false

    val previous = viewports[viewportId]
    val safeStyle = runCatching { JSONObject(penStyleJson) }.getOrDefault(JSONObject())
    val annotationLayer = safeStyle.optString("annotationLayer", "page")
      .takeIf { it == "page" || it == "board" } ?: return false
    val annotationDocId = safeStyle.optString("annotationDocId", docId)
      .takeIf { it.isNotBlank() && it.length <= MAX_ANNOTATION_DOC_ID_LENGTH } ?: return false
    if (previous?.docId == docId && previous.pdfFile.absolutePath == pdfFile.absolutePath
      && previous.sourceReferencePdfFile?.absolutePath == sourceReferencePdfFile?.absolutePath
      && previous.annotationLayer == annotationLayer && previous.annotationDocId == annotationDocId) {
      File(annotationsPath.orEmpty()).delete()
      previous.zIndex = zIndex
      previous.penStyle = JSONObject(safeStyle.toString())
      previous.miniWhiteboardSpecs = safeStyle.optJSONArray("miniWhiteboards")
        ?.let { JSONArray(it.toString()) } ?: JSONArray()
      previous.view.setMiniWhiteboards(previous.miniWhiteboardSpecs.toString())
      return updateBounds(viewportId, leftCssPx, topCssPx, widthCssPx, heightCssPx, devicePixelRatio, true, zIndex)
    }
    previous?.let(::removeViewport)

    val annotations = try {
      readAnnotationSnapshot(annotationsPath)
    } catch (error: Exception) {
      File(annotationsPath.orEmpty()).delete()
      showError("تعذر تحميل التعليقات المحفوظة: ${error.message ?: "بيانات غير صالحة"}")
      return false
    }
    File(annotationsPath.orEmpty()).delete()

    lateinit var reader: NativePdfReaderView
    reader = NativePdfReaderView(
      activity,
      pdfFile,
      pageNumber.coerceAtLeast(1),
      annotations,
      penStyleJson,
      { page, kind, objectId, annotation ->
        journalWorker.execute {
          runCatching {
            NativePdfAnnotationJournal.appendOperation(
              activity,
              annotationDocId,
              page,
              java.util.UUID.randomUUID().toString(),
              kind,
              objectId,
              annotation?.let { JSONObject(it.toString()) },
              annotationLayer,
            )
          }.onFailure { error ->
            activity.runOnUiThread {
              Toast.makeText(
                activity,
                "تعذر حفظ تعديل التعليق: ${error.message ?: "خطأ في التخزين"}",
                Toast.LENGTH_LONG,
              ).show()
            }
          }
        }
      },
      { page, x, y -> showTextDialog(reader, page, x, y) },
      { page, x, y -> showQuestionDialog(reader, page, x, y) },
      onSelectionChanged = { page, objectId ->
        dispatchAnnotationSelection(viewportId, docId, annotationLayer, page, objectId)
      },
      onSelectionIdsChanged = { page, objectIds ->
        dispatchAnnotationSelections(viewportId, docId, annotationLayer, page, objectIds)
      },
      sourceReferencePdfFile = sourceReferencePdfFile,
      onPageChanged = { page, count ->
        val anchor = reader.currentViewportAnchor()
        dispatchPageChanged(
          viewportId,
          docId,
          page,
          count,
          anchor?.first ?: page,
          anchor?.second ?: 0f,
          reader.currentZoom(),
        )
      },
    )
    reader.setAnnotationStyle(
      safeStyle.optString("color", "#176d70"),
      safeStyle.optDouble("width", 2.0).toFloat(),
    )
    reader.setActiveBrush(safeStyle.optString("brush", "pen"))
    reader.setActiveTool(safeStyle.optString("tool", "pen"))
    reader.setSmartShapeRecognitionSettings(
      safeStyle.optBoolean("smartShapesEnabled", true),
      safeStyle.optInt("smartShapeHoldDelayMs", 500),
      safeStyle.optString("smartShapeSensitivity", "balanced"),
    )
    reader.setActiveShapeStyle(safeStyle.optJSONObject("shapeStyle")?.toString() ?: "{}")
    reader.setHighlightBehindInk(safeStyle.optBoolean("highlightBehindInk", false))
    reader.setZoomSettledListener { zoom -> dispatchZoomChanged(viewportId, docId, zoom) }
    reader.onActiveToolChanged = { tool, returnStyle ->
      dispatchActiveToolChanged(viewportId, docId, tool, returnStyle)
    }
    reader.setViewportStateListener { page, count, anchorPage, anchorOffset, zoom ->
      dispatchPageChanged(viewportId, docId, page, count, anchorPage, anchorOffset, zoom)
    }
    reader.setPageGeometryListener { pageSizes ->
      dispatchPageGeometryChanged(viewportId, docId, pageSizes)
    }
    reader.setGeometryGuideListener { guideJson -> dispatchGeometryGuideChanged(viewportId, docId, guideJson) }
    reader.setPageSelectionListener { page, mode, points, pageWidth, pageHeight ->
      dispatchPageRegionSelection(viewportId, docId, page, mode, points, pageWidth, pageHeight)
    }

    val viewport = Viewport(
      viewportId,
      docId,
      annotationDocId,
      pdfFile,
      sourceReferencePdfFile,
      reader,
      annotationLayer,
      zIndex,
    )
    viewport.penStyle = JSONObject(safeStyle.toString())
    viewport.miniWhiteboardSpecs = safeStyle.optJSONArray("miniWhiteboards")
      ?.let { JSONArray(it.toString()) } ?: JSONArray()
    reader.onMiniWhiteboardPlacement = { page, anchorRatio, height, pageHeight ->
      dispatchMiniWhiteboardPlacement(viewport, page, anchorRatio, height, pageHeight)
    }
    viewports[viewportId] = viewport
    reader.setMiniWhiteboardLayoutListener { bounds ->
      viewport.latestMiniWhiteboardBounds = bounds
      updateMiniWhiteboardBounds(viewport, bounds)
    }
    addView(
      reader,
      LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT),
    )
    updateViewportCacheBudgets()
    return updateBounds(viewportId, leftCssPx, topCssPx, widthCssPx, heightCssPx, devicePixelRatio, true, zIndex)
  }

  fun updateBounds(
    viewportId: String,
    leftCssPx: Float,
    topCssPx: Float,
    widthCssPx: Float,
    heightCssPx: Float,
    devicePixelRatio: Float,
    visible: Boolean,
    zIndex: Int,
  ): Boolean {
    val viewport = viewports[viewportId] ?: return false
    viewport.zIndex = zIndex
    if (!visible || widthCssPx <= 0f || heightCssPx <= 0f) {
      viewport.view.visibility = View.GONE
      viewport.miniWhiteboards.values.forEach { mini ->
        mini.view.visibility = View.GONE
        mini.resizeHandle.visibility = View.GONE
        mini.collapsedStrip.visibility = View.GONE
        mini.controls.visibility = View.GONE
      }
      return true
    }
    if (!leftCssPx.isFinite() || !topCssPx.isFinite()
      || !widthCssPx.isFinite() || !heightCssPx.isFinite()
      || !devicePixelRatio.isFinite() || devicePixelRatio !in MIN_DEVICE_PIXEL_RATIO..MAX_DEVICE_PIXEL_RATIO
      || widthCssPx > MAX_VIEWPORT_CSS_SIZE || heightCssPx > MAX_VIEWPORT_CSS_SIZE
    ) return false

    val webLocation = IntArray(2)
    val overlayLocation = IntArray(2)
    webView.getLocationOnScreen(webLocation)
    getLocationOnScreen(overlayLocation)
    val left = (webLocation[0] - overlayLocation[0] + leftCssPx * devicePixelRatio).roundToInt()
    val top = (webLocation[1] - overlayLocation[1] + topCssPx * devicePixelRatio).roundToInt()
    val width = (widthCssPx * devicePixelRatio).roundToInt().coerceAtLeast(1)
    val height = (heightCssPx * devicePixelRatio).roundToInt().coerceAtLeast(1)

    val params = viewport.view.layoutParams as? LayoutParams ?: return false
    params.width = width
    params.height = height
    params.leftMargin = left
    params.topMargin = top
    viewport.view.layoutParams = params
    viewport.view.visibility = View.VISIBLE
    reorderViewports()
    return true
  }

  fun setTool(
    viewportId: String,
    tool: String,
    temporarySelection: Boolean,
    color: String,
    width: Float,
    brush: String,
    eraserMode: String,
    eraserSensitivity: Int,
    eraserOnlyHighlighter: Boolean,
    eraserPressureEnabled: Boolean,
    opacity: Float,
    pressureModeEnabled: Boolean,
    pressureSensitivity: Int,
    shapeStyleJson: String,
    highlightBehindInk: Boolean,
    zoomEnabled: Boolean,
    brushPresetId: String,
    smoothing: Int,
    stabilizer: String,
    speedPreset: String,
    lowLatency: Boolean,
    handwritingEnhancement: Boolean,
    smartShapesEnabled: Boolean,
    smartShapeHoldDelayMs: Int,
    smartShapeSensitivity: String,
  ): Boolean {
    val viewport = viewports[viewportId] ?: return false
    val reader = viewport.view
    if (!width.isFinite() || width !in 0.5f..96f || !opacity.isFinite() || opacity !in 0f..1f) return false
    if (eraserSensitivity !in 0..200) return false
    if (pressureSensitivity !in 0..200) return false
    if (brushPresetId.length > 100 || smoothing !in 0..100
      || stabilizer !in setOf("low", "medium", "high")
      || speedPreset !in setOf("fast", "balanced", "precise")
      || smartShapeHoldDelayMs !in 0..2000
      || smartShapeSensitivity !in setOf("conservative", "balanced", "sensitive")
    ) return false
    reader.setActiveTool(tool.take(48), temporarySelection)
    reader.setAnnotationStyle(color.take(32), width, opacity)
    reader.setActiveBrush(brush.take(32))
    reader.setEraserMode(eraserMode.take(16))
    reader.setEraserStyle(eraserSensitivity, eraserOnlyHighlighter, eraserPressureEnabled)
    reader.setPressureStyle(pressureModeEnabled, pressureSensitivity)
    reader.setBrushStudioProfile(
      brushPresetId, smoothing, stabilizer, speedPreset, lowLatency, handwritingEnhancement,
    )
    reader.setSmartShapeRecognitionSettings(
      smartShapesEnabled, smartShapeHoldDelayMs, smartShapeSensitivity,
    )
    reader.setActiveShapeStyle(shapeStyleJson)
    reader.setHighlightBehindInk(highlightBehindInk)
    reader.setZoomEnabled(zoomEnabled)
    viewport.penStyle
      .put("tool", tool.take(48))
      .put("color", color.take(32))
      .put("width", width.toDouble())
      .put("opacity", opacity.toDouble())
      .put("brush", brush.take(32))
      .put("eraserMode", eraserMode.take(16))
      .put("eraserSensitivity", eraserSensitivity)
      .put("eraserOnlyHighlighter", eraserOnlyHighlighter)
      .put("eraserPressureEnabled", eraserPressureEnabled)
      .put("pressureModeEnabled", pressureModeEnabled)
      .put("pressureSensitivity", pressureSensitivity)
      .put("brushPresetId", brushPresetId)
      .put("smoothing", smoothing)
      .put("stabilizer", stabilizer)
      .put("speedPreset", speedPreset)
      .put("lowLatency", lowLatency)
      .put("handwritingEnhancement", handwritingEnhancement)
      .put("smartShapesEnabled", smartShapesEnabled)
      .put("smartShapeHoldDelayMs", smartShapeHoldDelayMs)
      .put("smartShapeSensitivity", smartShapeSensitivity)
      .put("shapeStyle", runCatching { JSONObject(shapeStyleJson) }.getOrDefault(JSONObject()))
      .put("highlightBehindInk", highlightBehindInk)
      .put("zoomEnabled", zoomEnabled)
    viewport.miniWhiteboards.values.forEach { mini -> applyMiniWhiteboardTool(viewport, mini.view) }
    return true
  }

  fun goToPage(viewportId: String, pageNumber: Int): Boolean {
    if (pageNumber < 1) return false
    val reader = viewports[viewportId]?.view ?: return false
    reader.goToPage(pageNumber)
    return true
  }

  fun setMiniWhiteboards(viewportId: String, serialized: String): Boolean {
    if (serialized.length > MAX_MINI_WHITEBOARD_JSON_CHARS) return false
    val viewport = viewports[viewportId] ?: return false
    val next = runCatching { JSONArray(serialized) }.getOrNull() ?: return false
    if (next.length() > MAX_MINI_WHITEBOARDS) return false
    val copy = JSONArray(next.toString())
    val previous = viewport.miniWhiteboardSpecs
    viewport.miniWhiteboardSpecs = copy
    if (!viewport.view.setMiniWhiteboards(copy.toString())) {
      viewport.miniWhiteboardSpecs = previous
      return false
    }
    val activeIds = (0 until copy.length()).mapNotNull { copy.optJSONObject(it)?.optString("id") }.toSet()
    (viewport.miniWhiteboards.keys - activeIds).toList().forEach { removeMiniWhiteboard(viewport, it) }
    viewport.pendingMiniWhiteboardAnnotations.keys.retainAll(activeIds)
    return true
  }

  fun setMiniWhiteboardPlacementMode(viewportId: String, active: Boolean): Boolean {
    val viewport = viewports[viewportId] ?: return false
    if (viewport.annotationLayer != "page") return false
    viewport.view.setMiniWhiteboardPlacementMode(active)
    return true
  }

  fun replaceMiniWhiteboardAnnotations(viewportId: String, extensionId: String, annotationsJson: String): Boolean {
    if (extensionId.isBlank() || extensionId.length > MAX_MINI_WHITEBOARD_ID_LENGTH
      || annotationsJson.toByteArray(Charsets.UTF_8).size > MAX_PAGE_ANNOTATIONS_BYTES
    ) return false
    val objects = runCatching {
      val array = JSONArray(annotationsJson)
      List(array.length()) { index ->
        array.optJSONObject(index)?.let { JSONObject(it.toString()) }
          ?: throw IllegalArgumentException("تعليق السبورة المصغرة غير صالح.")
      }
    }.getOrElse { return false }
    val viewport = viewports[viewportId] ?: return false
    if (findMiniWhiteboardSpecIndex(viewport, extensionId) < 0) return false
    viewport.pendingMiniWhiteboardAnnotations[extensionId] = objects
    val child = viewport.miniWhiteboards[extensionId]?.view ?: return true
    return child.replacePageAnnotationsFromWorkspace(1, objects)
  }

  fun resizeMiniWhiteboard(viewportId: String, extensionId: String, height: Float): Boolean {
    if (!height.isFinite() || height !in 24f..4096f) return false
    val viewport = viewports[viewportId] ?: return false
    if (!viewport.view.setMiniWhiteboardHeight(extensionId, height)) return false
    updateMiniWhiteboardSpec(viewport, extensionId) {
      it.put("height", height.toDouble()).put("collapsed", false)
    }
    return true
  }

  fun finishMiniWhiteboardResize(viewportId: String, extensionId: String, height: Float): Boolean {
    if (!height.isFinite() || height !in 24f..4096f) return false
    val viewport = viewports[viewportId] ?: return false
    if (!viewport.view.setMiniWhiteboardHeight(extensionId, height)) return false
    updateMiniWhiteboardSpec(viewport, extensionId) {
      it.put("height", height.toDouble()).put("collapsed", false)
    }
    viewport.miniWhiteboards[extensionId]?.appearanceSignature = ""
    viewport.view.setMiniWhiteboards(viewport.miniWhiteboardSpecs.toString())
    dispatchMiniWhiteboardResized(viewport, extensionId, height)
    return true
  }

  fun toggleMiniWhiteboardCollapsed(viewportId: String, extensionId: String): Boolean {
    val viewport = viewports[viewportId] ?: return false
    val index = findMiniWhiteboardSpecIndex(viewport, extensionId)
    if (index < 0) return false
    val collapsed = !viewport.miniWhiteboardSpecs.optJSONObject(index).optBoolean("collapsed", false)
    updateMiniWhiteboardSpec(viewport, extensionId) { it.put("collapsed", collapsed) }
    if (!viewport.view.setMiniWhiteboardCollapsed(extensionId, collapsed)) {
      updateMiniWhiteboardSpec(viewport, extensionId) { it.put("collapsed", !collapsed) }
      return false
    }
    dispatchMiniWhiteboardCollapsed(viewport, extensionId, collapsed)
    return true
  }

  fun deleteMiniWhiteboard(viewportId: String, extensionId: String): Boolean {
    val viewport = viewports[viewportId] ?: return false
    if (findMiniWhiteboardSpecIndex(viewport, extensionId) < 0) return false
    dispatchMiniWhiteboardDeleted(viewport, extensionId)
    return true
  }

  fun scrollToAnchor(viewportId: String, pageNumber: Int, offset: Float): Boolean {
    val viewport = viewports[viewportId] ?: return false
    return viewport.view.scrollToAnchor(pageNumber, offset)
  }

  fun zoom(viewportId: String, factor: Float): Boolean {
    if (!factor.isFinite() || factor !in 0.2f..5f) return false
    val reader = viewports[viewportId]?.view ?: return false
    reader.zoomBy(factor)
    return true
  }

  fun setFitMode(viewportId: String, mode: String, referencePage: Int): Boolean {
    val viewport = viewports[viewportId] ?: return false
    if (!viewport.view.setFitMode(mode, referencePage)) return false
    dispatchZoomChanged(viewportId, viewport.docId, viewport.view.currentZoom(), preserveFit = true)
    return true
  }

  fun setBookMode(viewportId: String, enabled: Boolean): Boolean {
    val viewport = viewports[viewportId] ?: return false
    return viewport.view.setBookMode(enabled)
  }

  fun setPageRotations(viewportId: String, rotationJson: String): Boolean {
    if (rotationJson.length > 32_768) return false
    val viewport = viewports[viewportId] ?: return false
    return viewport.view.setPageRotations(rotationJson)
  }

  fun setGeometryGuide(viewportId: String, guideJson: String, inputMode: String, allowTouch: Boolean): Boolean {
    if (guideJson.length > 8_192 || inputMode !in setOf("write", "scroll")) return false
    return viewports[viewportId]?.view?.setGeometryGuide(guideJson, inputMode, allowTouch) ?: false
  }

  fun setPageSelection(viewportId: String, mode: String, shape: String, allowTouch: Boolean): Boolean {
    if (mode !in setOf("none", "teacher-crop", "teacher-cover", "translator-text", "translator-ocr")
      || shape !in setOf("rectangle", "freehand")
    ) return false
    return viewports[viewportId]?.view?.setPageSelectionMode(mode, shape, allowTouch) ?: false
  }

  fun extractTextRegion(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean {
    if (disposed || viewportId.isBlank() || viewportId.length > MAX_VIEWPORT_ID_LENGTH
      || requestId <= 0 || pageNumber <= 0 || pageWidth !in 1..MAX_PAGE_DIMENSION
      || pageHeight !in 1..MAX_PAGE_DIMENSION || pointsJson.length > MAX_SELECTION_POINTS_JSON_LENGTH
    ) return false
    val viewport = viewports[viewportId] ?: return false
    val region = runCatching {
      val pointArray = JSONArray(pointsJson)
      NativePdfTextExtractor.normalizeOcrRegion(
        List(pointArray.length()) { index -> pointArray.getDouble(index).toFloat() },
        pageWidth,
        pageHeight,
      )
    }.getOrNull() ?: return false
    return runCatching {
      textExtractionWorker.execute {
        val result = runCatching {
          NativePdfTextExtractor.extract(activity, viewport.pdfFile, pageNumber, region)
        }
        dispatchTextExtractionResult(
          viewportId = viewportId,
          docId = viewport.docId,
          requestId = requestId,
          text = result.getOrDefault(""),
          error = result.exceptionOrNull()?.let { "تعذر استخراج النص محليًا؛ سيتم تجربة OCR." },
        )
      }
      true
    }.getOrDefault(false)
  }

  fun renderTextRegionForOcr(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean {
    if (disposed || viewportId.isBlank() || viewportId.length > MAX_VIEWPORT_ID_LENGTH
      || requestId <= 0 || pageNumber <= 0 || pageWidth !in 1..MAX_PAGE_DIMENSION
      || pageHeight !in 1..MAX_PAGE_DIMENSION || pointsJson.length > MAX_SELECTION_POINTS_JSON_LENGTH
    ) return false
    val viewport = viewports[viewportId] ?: return false
    val region = runCatching {
      val pointArray = JSONArray(pointsJson)
      NativePdfTextExtractor.normalizeOcrRegion(
        List(pointArray.length()) { index -> pointArray.getDouble(index).toFloat() },
        pageWidth,
        pageHeight,
      )
    }.getOrNull() ?: return false
    return viewport.view.renderTextRegionAsOcrImage(pageNumber, region) { imageBase64, error ->
      dispatchOcrImageResult(
        viewportId = viewportId,
        docId = viewport.docId,
        requestId = requestId,
        imageBase64 = imageBase64,
        error = error,
      )
    }
  }

  fun renderTeacherCrop(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean {
    if (disposed || viewportId.isBlank() || viewportId.length > MAX_VIEWPORT_ID_LENGTH
      || requestId <= 0 || pageNumber <= 0 || pageWidth !in 1..MAX_PAGE_DIMENSION
      || pageHeight !in 1..MAX_PAGE_DIMENSION || pointsJson.length > MAX_SELECTION_POINTS_JSON_LENGTH
    ) return false
    val viewport = viewports[viewportId] ?: return false
    val points = runCatching {
      val pointArray = JSONArray(pointsJson)
      List(pointArray.length()) { index -> pointArray.getDouble(index).toFloat() }
    }.getOrNull() ?: return false
    return viewport.view.renderTeacherCrop(pageNumber, points, pageWidth, pageHeight) { imageBase64, error ->
      dispatchTeacherCropResult(
        viewportId = viewportId,
        docId = viewport.docId,
        requestId = requestId,
        imageBase64 = imageBase64,
        error = error,
      )
    }
  }

  fun undo(viewportId: String): Boolean {
    val viewport = viewports[viewportId] ?: return false
    val mini = viewport.focusedMiniWhiteboardId?.let { viewport.miniWhiteboards[it]?.view }
    return mini?.undoLastEdit() ?: viewport.view.undoLastEdit()
  }

  fun redo(viewportId: String): Boolean {
    val viewport = viewports[viewportId] ?: return false
    val mini = viewport.focusedMiniWhiteboardId?.let { viewport.miniWhiteboards[it]?.view }
    return mini?.redoLastEdit() ?: viewport.view.redoLastEdit()
  }

  fun replacePageAnnotations(viewportId: String, pageNumber: Int, annotationsJson: String): Boolean {
    if (pageNumber < 1 || annotationsJson.toByteArray(Charsets.UTF_8).size > MAX_PAGE_ANNOTATIONS_BYTES) return false
    val objects = runCatching {
      val array = JSONArray(annotationsJson)
      List(array.length()) { index ->
        array.optJSONObject(index)?.let { JSONObject(it.toString()) }
          ?: throw IllegalArgumentException("تعليق الصفحة غير صالح.")
      }
    }.getOrElse { return false }
    return viewports[viewportId]?.view?.replacePageAnnotationsFromWorkspace(pageNumber, objects) ?: false
  }

  fun cacheAnnotationImage(viewportId: String, assetId: String, filePath: String): Boolean {
    val viewport = viewports[viewportId] ?: return false
    var cached = viewport.view.cacheAnnotationAsset(assetId, filePath)
    viewport.miniWhiteboards.values.forEach { mini ->
      cached = mini.view.cacheAnnotationAsset(assetId, filePath) || cached
    }
    return cached
  }

  fun closeViewport(viewportId: String) {
    viewports.remove(viewportId)?.let { viewport ->
      viewport.view.flushViewportState()
      removeViewport(viewport)
      updateViewportCacheBudgets()
    }
  }

  fun showPdfExportDialog(
    viewportId: String,
    currentPage: Int,
    pageCount: Int,
    title: String,
    highlightBehindInk: Boolean,
  ): Boolean {
    if (disposed || pdfExportBusy || pageCount !in 1..MAX_DOCUMENT_PAGES
      || currentPage !in 1..pageCount
    ) return false
    val viewport = viewports[viewportId] ?: return false
    val options = arrayOf(
      "تصدير الصفحة الحالية ($currentPage)",
      "تصدير كل الصفحات ($pageCount)",
      "تحديد أرقام الصفحات",
    )
    AlertDialog.Builder(activity)
      .setTitle("تصدير نسخة PDF بالتعليقات")
      .setItems(options) { _, selected ->
        when (selected) {
          0 -> startPdfExport(viewport, listOf(currentPage), title, highlightBehindInk)
          1 -> startPdfExport(viewport, (1..pageCount).toList(), title, highlightBehindInk)
          2 -> showPdfExportPageRangeDialog(viewport, pageCount, title, highlightBehindInk)
        }
      }
      .setNegativeButton("إلغاء", null)
      .show()
    return true
  }

  private fun showPdfExportPageRangeDialog(
    viewport: Viewport,
    pageCount: Int,
    title: String,
    highlightBehindInk: Boolean,
  ) {
    val input = EditText(activity).apply {
      inputType = InputType.TYPE_CLASS_TEXT
      isSingleLine = true
      hint = "مثال: 1-3، 5"
      textDirection = View.TEXT_DIRECTION_LTR
      setPadding(dp(20), dp(12), dp(20), dp(12))
    }
    val dialog = AlertDialog.Builder(activity)
      .setTitle("حدد الصفحات")
      .setMessage("اكتب أرقام الصفحات أو نطاقات بينها فاصلة. عدد الصفحات: $pageCount")
      .setView(input)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("تصدير", null)
      .create()
    dialog.setOnShowListener {
      dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
        val pages = runCatching {
          NativePdfExportOptions.parsePageRange(input.text.toString(), pageCount)
        }.getOrElse { error ->
          Toast.makeText(activity, error.message ?: "نطاق الصفحات غير صالح.", Toast.LENGTH_LONG).show()
          return@setOnClickListener
        }
        dialog.dismiss()
        startPdfExport(viewport, pages, title, highlightBehindInk)
      }
    }
    dialog.show()
  }

  private fun startPdfExport(
    viewport: Viewport,
    pageNumbers: List<Int>,
    title: String,
    highlightBehindInk: Boolean,
  ) {
    if (disposed || pdfExportBusy || viewports[viewport.id] !== viewport) return
    if (pageNumbers.isEmpty() || pageNumbers.any { it !in 1..MAX_DOCUMENT_PAGES }) {
      Toast.makeText(activity, "قائمة صفحات التصدير غير صالحة.", Toast.LENGTH_LONG).show()
      return
    }

    pdfExportBusy = true
    val progressDialog = ProgressDialog(activity).apply {
      setTitle("تصدير PDF بالتعليقات")
      setMessage("جارٍ تجهيز الصفحات...")
      setProgressStyle(ProgressDialog.STYLE_HORIZONTAL)
      max = pageNumbers.size
      progress = 0
      setCancelable(false)
      setCanceledOnTouchOutside(false)
      show()
    }
    pdfExportProgressDialog = progressDialog
    val annotationAssets = viewport.view.annotationAssetFilesForExport()
    val pageRotations = runCatching {
      pageNumbers.associateWith(viewport.view::pageRotationForExport)
    }.getOrElse { error ->
      pdfExportBusy = false
      pdfExportProgressDialog = null
      progressDialog.dismiss()
      Toast.makeText(activity, error.message ?: "تعذر قراءة تدوير الصفحات.", Toast.LENGTH_LONG).show()
      return
    }
    try {
      pdfExportWorker.execute {
        try {
          journalWorker.submit {}.get(30, TimeUnit.SECONDS)
          val pendingJournalJson = NativePdfAnnotationJournal.readPendingJson(activity)
          val output = NativePdfExportService(activity).export(
            sourceFile = viewport.pdfFile,
            pageNumbers = pageNumbers,
            annotationsForPage = { pageNumber -> snapshotPageAnnotations(viewport, pageNumber) },
            annotationAssets = annotationAssets,
            highlightBehindInk = highlightBehindInk,
            pageRotationForPage = { pageNumber -> pageRotations[pageNumber] ?: 0f },
            pendingAnnotationJournalJson = pendingJournalJson,
            annotationDocId = viewport.annotationDocId,
            annotationLayer = viewport.annotationLayer,
          ) { done, total ->
            activity.runOnUiThread {
              if (!disposed && pdfExportProgressDialog === progressDialog) {
                progressDialog.progress = done
                progressDialog.setMessage("تم تجهيز $done من $total صفحة")
              }
            }
          }
          activity.runOnUiThread {
            if (disposed) {
              output.delete()
              return@runOnUiThread
            }
            pdfExportBusy = false
            pdfExportProgressDialog = null
            progressDialog.dismiss()
            val safeTitle = title.trim().ifEmpty { "annotated.pdf" }
            if (!activity.requestNativePdfExportSave(output, safeTitle)) {
              output.delete()
              Toast.makeText(activity, "تعذر فتح نافذة حفظ PDF.", Toast.LENGTH_LONG).show()
            }
          }
        } catch (error: Exception) {
          activity.runOnUiThread {
            pdfExportBusy = false
            if (pdfExportProgressDialog === progressDialog) pdfExportProgressDialog = null
            progressDialog.dismiss()
            Toast.makeText(
              activity,
              error.message ?: "تعذر تصدير PDF بالتعليقات.",
              Toast.LENGTH_LONG,
            ).show()
          }
        }
      }
    } catch (error: Exception) {
      pdfExportBusy = false
      pdfExportProgressDialog = null
      progressDialog.dismiss()
      Toast.makeText(activity, error.message ?: "تعذر بدء تصدير PDF.", Toast.LENGTH_LONG).show()
    }
  }

  private fun snapshotPageAnnotations(viewport: Viewport, pageNumber: Int): List<JSONObject> {
    if (Looper.myLooper() == Looper.getMainLooper()) return viewport.view.pageAnnotations(pageNumber)
    var snapshot: List<JSONObject>? = null
    val latch = CountDownLatch(1)
    activity.runOnUiThread {
      snapshot = viewport.view.pageAnnotations(pageNumber)
      latch.countDown()
    }
    check(latch.await(30, TimeUnit.SECONDS)) { "انتهت مهلة قراءة تعليقات الصفحة." }
    return snapshot ?: emptyList()
  }

  fun dispose() {
    if (disposed) return
    disposed = true
    pdfExportProgressDialog?.dismiss()
    pdfExportProgressDialog = null
    viewports.values.toList().forEach(::removeViewport)
    viewports.clear()
    journalWorker.shutdown()
    textExtractionWorker.shutdownNow()
    miniWhiteboardWorker.shutdownNow()
    pdfExportWorker.shutdownNow()
  }

  private fun removeViewport(viewport: Viewport) {
    viewport.miniWhiteboards.keys.toList().forEach { removeMiniWhiteboard(viewport, it) }
    removeView(viewport.view)
    viewport.view.release()
    viewport.pdfFile.delete()
    viewport.sourceReferencePdfFile?.delete()
  }

  private fun isOwnedSourceReferencePdf(file: File): Boolean = runCatching {
    val expectedParent = File(activity.cacheDir, "native-pdf-experiment").canonicalFile
    file.canonicalFile.parentFile == expectedParent
      && file.name.endsWith("-source.pdf")
  }.getOrDefault(false)

  private fun reorderViewports() {
    viewports.values.sortedBy { it.zIndex }.forEach { viewport ->
      if (viewport.view.visibility == View.VISIBLE) {
        viewport.view.bringToFront()
        viewport.miniWhiteboards.values.forEach { mini ->
          if (mini.view.visibility == View.VISIBLE) mini.view.bringToFront()
          if (mini.collapsedStrip.visibility == View.VISIBLE) mini.collapsedStrip.bringToFront()
          if (mini.resizeHandle.visibility == View.VISIBLE) mini.resizeHandle.bringToFront()
          if (mini.controls.visibility == View.VISIBLE) mini.controls.bringToFront()
        }
      }
    }
  }

  private fun updateViewportCacheBudgets() {
    val viewportCount = viewports.values.sumOf { 1 + it.miniWhiteboards.size }
    val budget = nativePdfViewportMemoryBudget(viewportCount.coerceAtLeast(1))
    viewports.values.forEach { viewport ->
      viewport.view.setViewportCacheBudget(
        budget.pageBitmapsBytes,
        budget.annotationBitmapsBytes,
      )
      viewport.miniWhiteboards.values.forEach { mini ->
        mini.view.setViewportCacheBudget(
          budget.pageBitmapsBytes,
          budget.annotationBitmapsBytes,
        )
      }
    }
  }

  private fun updateMiniWhiteboardBounds(viewport: Viewport, bounds: List<NativeMiniWhiteboardScreenBounds>) {
    if (disposed || viewports[viewport.id] !== viewport) return
    val parentParams = viewport.view.layoutParams as? LayoutParams ?: return
    val visibleIds = bounds.mapTo(mutableSetOf()) { it.id }
    viewport.miniWhiteboards.filterKeys { it !in visibleIds }.values.forEach { mini ->
      mini.view.visibility = View.GONE
      mini.resizeHandle.visibility = View.GONE
      mini.collapsedStrip.visibility = View.GONE
      mini.controls.visibility = View.GONE
    }
    bounds.forEach { item ->
      val spec = findMiniWhiteboardSpec(viewport, item.id) ?: return@forEach
      val signature = miniWhiteboardAppearanceSignature(spec)
      val existing = viewport.miniWhiteboards[item.id]
      if (existing == null || existing.appearanceSignature != signature) {
        prepareMiniWhiteboard(viewport, spec, signature, item.rotation)
        return@forEach
      }
      if (existing.rotation != item.rotation) {
        existing.rotation = item.rotation
        existing.view.setPageRotations(
          JSONObject().put("default", item.rotation.toDouble())
            .put("byPage", JSONObject().put("1", item.rotation.toDouble())).toString(),
        )
      }
      layoutMiniWhiteboard(viewport, existing, item.rect, parentParams)
    }
  }

  private fun prepareMiniWhiteboard(
    viewport: Viewport,
    spec: JSONObject,
    signature: String,
    rotation: Float,
  ) {
    val id = spec.optString("id")
    if (id.isBlank() || !viewport.pendingMiniWhiteboardIds.add(id)) return
    val pageNumber = spec.optInt("page", 1)
    val pageSize = viewport.view.pageSize(pageNumber) ?: run {
      viewport.pendingMiniWhiteboardIds.remove(id)
      return
    }
    val height = if (spec.optBoolean("collapsed", false)) NativeMiniWhiteboardLayout.COLLAPSED_HEIGHT
      else spec.optDouble("height", 240.0).toFloat().coerceIn(24f, 4096f)
    val copy = JSONObject(spec.toString())
    runCatching {
      miniWhiteboardWorker.execute {
        val generated = runCatching {
          NativeMiniWhiteboardPdfFactory.create(activity, copy, pageSize.first, height)
        }
        activity.runOnUiThread {
          viewport.pendingMiniWhiteboardIds.remove(id)
          val file = generated.getOrNull()
          if (disposed || viewports[viewport.id] !== viewport || findMiniWhiteboardSpec(viewport, id) == null) {
            file?.delete()
            return@runOnUiThread
          }
          if (file == null) {
            showError("تعذر تجهيز السبورة المصغرة: ${generated.exceptionOrNull()?.message ?: "صورة الخلفية أو قالبها غير صالح."}")
            return@runOnUiThread
          }
          val latest = findMiniWhiteboardSpec(viewport, id) ?: run {
            file.delete()
            return@runOnUiThread
          }
          val currentSignature = miniWhiteboardAppearanceSignature(latest)
          if (currentSignature != signature) {
            file.delete()
            prepareMiniWhiteboard(viewport, latest, currentSignature, rotation)
            return@runOnUiThread
          }
          val prior = viewport.miniWhiteboards.remove(id)
          val savedAnnotations = prior?.view?.pageAnnotations(1)
            ?: viewport.pendingMiniWhiteboardAnnotations[id].orEmpty()
          prior?.let(::removeMiniWhiteboardViews)
          val child = createMiniWhiteboardReader(viewport, id, file, savedAnnotations, rotation)
          val handle = createMiniWhiteboardResizeHandle(viewport, id)
          val strip = TextView(activity).apply {
            text = "إظهار السبورة المصغرة"
            textSize = 13f
            gravity = Gravity.CENTER
            setTextColor(Color.rgb(25, 49, 58))
            setBackgroundColor(Color.rgb(241, 244, 244))
            isClickable = true
            setOnClickListener { toggleMiniWhiteboardCollapsed(viewport.id, id) }
          }
          val controls = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.START
          }
          controls.addView(miniControl("طي") { toggleMiniWhiteboardCollapsed(viewport.id, id) })
          controls.addView(miniControl("حذف") { deleteMiniWhiteboard(viewport.id, id) })
          val mini = MiniWhiteboardViewport(
            id = id,
            pdfFile = file,
            view = child,
            resizeHandle = handle,
            collapsedStrip = strip,
            controls = controls,
            appearanceSignature = signature,
            rotation = rotation,
          )
          viewport.miniWhiteboards[id] = mini
          addView(child, LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT))
          addView(strip, LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT))
          addView(handle, LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT))
          addView(controls, LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT))
          updateViewportCacheBudgets()
          updateMiniWhiteboardBounds(viewport, viewport.latestMiniWhiteboardBounds)
        }
      }
    }.onFailure {
      viewport.pendingMiniWhiteboardIds.remove(id)
      showError("تعذر تجهيز السبورة المصغرة: ${it.message ?: "خطأ غير معروف"}")
    }
  }

  private fun createMiniWhiteboardReader(
    viewport: Viewport,
    extensionId: String,
    file: File,
    annotations: List<JSONObject>,
    rotation: Float,
  ): NativePdfReaderView {
    lateinit var reader: NativePdfReaderView
    val childRotation = normalizeNativePdfRotation(rotation)
    val childStyle = JSONObject(viewport.penStyle.toString())
      .put("pageRotation", childRotation.toDouble())
      .put("rotationByPage", JSONObject().put("1", childRotation.toDouble()))
      .put("miniWhiteboards", JSONArray())
    reader = NativePdfReaderView(
      activity,
      file,
      1,
      mapOf(0 to annotations.map { JSONObject(it.toString()) }),
      childStyle.toString(),
      { page, kind, objectId, annotation ->
        journalWorker.execute {
          runCatching {
            NativePdfAnnotationJournal.appendOperation(
              activity,
              viewport.annotationDocId,
              page,
              java.util.UUID.randomUUID().toString(),
              kind,
              objectId,
              annotation?.let { JSONObject(it.toString()) },
              "mini-whiteboard",
              extensionId,
            )
            webView.post {
              webView.evaluateJavascript(
                "window.dispatchEvent(new Event('aew:native-pdf-annotation-journal-updated'));",
                null,
              )
            }
          }.onFailure { error ->
            activity.runOnUiThread {
              Toast.makeText(
                activity,
                "تعذر حفظ كتابة السبورة المصغرة: ${error.message ?: "خطأ في التخزين"}",
                Toast.LENGTH_LONG,
              ).show()
            }
          }
        }
      },
      { page, x, y -> showTextDialog(reader, page, x, y) },
      { page, x, y -> showQuestionDialog(reader, page, x, y) },
      onSelectionChanged = { page, objectId ->
        dispatchMiniWhiteboardSelection(viewport, extensionId, page, objectId?.let(::listOf).orEmpty())
      },
      onSelectionIdsChanged = { page, objectIds ->
        dispatchMiniWhiteboardSelection(viewport, extensionId, page, objectIds)
      },
    ) { _, _ ->
      val activeRotation = normalizeNativePdfRotation(
        viewport.miniWhiteboards[extensionId]?.rotation ?: childRotation,
      )
      reader.setPageRotations(
        JSONObject().put("default", activeRotation.toDouble())
          .put("byPage", JSONObject().put("1", activeRotation.toDouble())).toString(),
      )
    }
    reader.setAnnotationStyle(
      viewport.penStyle.optString("color", "#176d70"),
      viewport.penStyle.optDouble("width", 2.0).toFloat(),
      viewport.penStyle.optDouble("opacity", 1.0).toFloat(),
    )
    applyMiniWhiteboardTool(viewport, reader)
    reader.setFitMode("stretch", 1)
    reader.setPageRotations(JSONObject()
      .put("default", rotation.toDouble())
      .put("byPage", JSONObject().put("1", rotation.toDouble()))
      .toString())
    reader.setMiniWhiteboardTouchMode(true, dp(MINI_WHITEBOARD_RESIZE_HANDLE_DP))
    reader.setOnTouchListener { _, event ->
      if (event.actionMasked == MotionEvent.ACTION_DOWN) viewport.focusedMiniWhiteboardId = extensionId
      false
    }
    return reader
  }

  private fun applyMiniWhiteboardTool(viewport: Viewport, reader: NativePdfReaderView) {
    val style = viewport.penStyle
    reader.setActiveTool(style.optString("tool", "pen"))
    reader.setAnnotationStyle(
      style.optString("color", "#176d70"),
      style.optDouble("width", 2.0).toFloat(),
      style.optDouble("opacity", 1.0).toFloat(),
    )
    reader.setActiveBrush(style.optString("brush", "pen"))
    reader.setEraserMode(style.optString("eraserMode", "stroke"))
    reader.setEraserStyle(
      style.optInt("eraserSensitivity", 50),
      style.optBoolean("eraserOnlyHighlighter", false),
      style.optBoolean("eraserPressureEnabled", false),
    )
    reader.setPressureStyle(
      style.optBoolean("pressureModeEnabled", false),
      style.optInt("pressureSensitivity", 50),
    )
    reader.setBrushStudioProfile(
      style.optString("brushPresetId", ""),
      style.optInt("smoothing", 0),
      style.optString("stabilizer", "medium"),
      style.optString("speedPreset", "balanced"),
      style.optBoolean("lowLatency", true),
      style.optBoolean("handwritingEnhancement", false),
    )
    reader.setSmartShapeRecognitionSettings(
      style.optBoolean("smartShapesEnabled", true),
      style.optInt("smartShapeHoldDelayMs", 500),
      style.optString("smartShapeSensitivity", "balanced"),
    )
    reader.setActiveShapeStyle(style.optJSONObject("shapeStyle")?.toString() ?: "{}")
    reader.setHighlightBehindInk(style.optBoolean("highlightBehindInk", false))
    reader.setZoomEnabled(false)
  }

  private fun createMiniWhiteboardResizeHandle(viewport: Viewport, extensionId: String): View =
    object : View(activity) {
      private val gripPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(25, 104, 106)
        strokeWidth = dp(3).toFloat()
        strokeCap = Paint.Cap.ROUND
      }
      private var pointerId = MotionEvent.INVALID_POINTER_ID
      private var startX = 0f
      private var startY = 0f
      private var startHeight = 0f

      override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val spec = findMiniWhiteboardSpec(viewport, extensionId) ?: return
        val rotation = normalizeNativePdfRotation(viewport.miniWhiteboards[extensionId]?.rotation ?: 0f)
        if (rotation == 90f || rotation == 270f) {
          val x = width / 2f
          canvas.drawLine(x - dp(6), height / 2f, x + dp(6), height / 2f, gripPaint)
        } else {
          val y = height / 2f
          canvas.drawLine(width / 2f - dp(24), y, width / 2f + dp(24), y, gripPaint)
        }
      }

      override fun onTouchEvent(event: MotionEvent): Boolean {
        val mini = viewport.miniWhiteboards[extensionId] ?: return false
        val spec = findMiniWhiteboardSpec(viewport, extensionId) ?: return false
        val rotation = normalizeNativePdfRotation(mini.rotation)
        val isSideHandle = rotation == 90f || rotation == 270f
        when (event.actionMasked) {
          MotionEvent.ACTION_DOWN -> {
            pointerId = event.getPointerId(event.actionIndex)
            startX = event.rawX
            startY = event.rawY
            startHeight = spec.optDouble("height", 240.0).toFloat()
            viewport.focusedMiniWhiteboardId = extensionId
            parent?.requestDisallowInterceptTouchEvent(true)
            return true
          }
          MotionEvent.ACTION_MOVE -> {
            val index = event.findPointerIndex(pointerId)
            if (index < 0) return true
            val dx = event.getRawX(index) - startX
            val dy = event.getRawY(index) - startY
            val radians = Math.toRadians(rotation.toDouble())
            val projected = (-kotlin.math.sin(radians) * dx + kotlin.math.cos(radians) * dy).toFloat()
            val displayedBoardHeight = if (isSideHandle) mini.width.toFloat() else mini.height.toFloat()
            val scale = (displayedBoardHeight / startHeight).coerceAtLeast(0.01f)
            resizeMiniWhiteboard(viewport.id, extensionId, (startHeight + projected / scale).coerceIn(24f, 4096f))
            return true
          }
          MotionEvent.ACTION_UP -> {
            val index = event.findPointerIndex(pointerId).takeIf { it >= 0 } ?: event.actionIndex
            val dx = event.getRawX(index) - startX
            val dy = event.getRawY(index) - startY
            val radians = Math.toRadians(rotation.toDouble())
            val projected = (-kotlin.math.sin(radians) * dx + kotlin.math.cos(radians) * dy).toFloat()
            val displayedBoardHeight = if (isSideHandle) mini.width.toFloat() else mini.height.toFloat()
            val scale = (displayedBoardHeight / startHeight).coerceAtLeast(0.01f)
            val nextHeight = (startHeight + projected / scale).coerceIn(24f, 4096f)
            finishMiniWhiteboardResize(viewport.id, extensionId, nextHeight)
            pointerId = MotionEvent.INVALID_POINTER_ID
            parent?.requestDisallowInterceptTouchEvent(false)
            return true
          }
          MotionEvent.ACTION_CANCEL -> {
            finishMiniWhiteboardResize(viewport.id, extensionId, spec.optDouble("height", startHeight.toDouble()).toFloat())
            pointerId = MotionEvent.INVALID_POINTER_ID
            parent?.requestDisallowInterceptTouchEvent(false)
            return true
          }
        }
        return true
      }
    }.apply {
      setBackgroundColor(Color.TRANSPARENT)
      isClickable = true
      contentDescription = "تغيير ارتفاع السبورة المصغرة"
    }

  private fun miniControl(label: String, onClick: () -> Unit): TextView =
    TextView(activity).apply {
      text = label
      textSize = 11f
      gravity = Gravity.CENTER
      setTextColor(Color.WHITE)
      setBackgroundColor(Color.argb(210, 17, 30, 43))
      isClickable = true
      setPadding(dp(10), dp(4), dp(10), dp(4))
      setOnClickListener { onClick() }
      layoutParams = LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, dp(28)).apply {
        marginEnd = dp(5)
      }
    }

  private fun layoutMiniWhiteboard(
    viewport: Viewport,
    mini: MiniWhiteboardViewport,
    rect: RectF,
    parentParams: LayoutParams,
  ) {
    val collapsed = findMiniWhiteboardSpec(viewport, mini.id)?.optBoolean("collapsed", false) == true
    val left = parentParams.leftMargin + rect.left.roundToInt()
    val top = parentParams.topMargin + rect.top.roundToInt()
    val width = rect.width().roundToInt().coerceAtLeast(1)
    val height = rect.height().roundToInt().coerceAtLeast(1)
    mini.left = left
    mini.top = top
    mini.width = width
    mini.height = height
    mini.view.visibility = if (collapsed) View.GONE else View.VISIBLE
    mini.resizeHandle.visibility = if (collapsed) View.GONE else View.VISIBLE
    mini.controls.visibility = if (collapsed) View.GONE else View.VISIBLE
    mini.collapsedStrip.visibility = if (collapsed) View.VISIBLE else View.GONE
    val viewParams = mini.view.layoutParams as? LayoutParams ?: LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT)
    if (viewParams.width != width || viewParams.height != height
      || viewParams.leftMargin != left || viewParams.topMargin != top
    ) {
      viewParams.width = width
      viewParams.height = height
      viewParams.leftMargin = left
      viewParams.topMargin = top
      mini.view.layoutParams = viewParams
    }
    if (collapsed) {
      (mini.collapsedStrip.layoutParams as? LayoutParams ?: LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT)).apply {
        this.width = width
        this.height = height
        leftMargin = left
        topMargin = top
        mini.collapsedStrip.layoutParams = this
      }
    } else {
      val rotation = normalizeNativePdfRotation(mini.rotation)
      val side = rotation == 90f || rotation == 270f
      val handleParams = mini.resizeHandle.layoutParams as? LayoutParams
        ?: LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT)
      handleParams.width = if (side) dp(MINI_WHITEBOARD_RESIZE_HANDLE_DP) else width
      handleParams.height = if (side) height else dp(MINI_WHITEBOARD_RESIZE_HANDLE_DP)
      handleParams.leftMargin = when (rotation) {
        90f -> left + width - handleParams.width
        270f -> left
        else -> left
      }
      handleParams.topMargin = when (rotation) {
        180f -> top
        else -> if (side) top else top + height - handleParams.height
      }
      mini.resizeHandle.layoutParams = handleParams
      val controlsParams = mini.controls.layoutParams as? LayoutParams
        ?: LayoutParams(LayoutParams.WRAP_CONTENT, dp(28), Gravity.TOP or Gravity.LEFT)
      controlsParams.width = LayoutParams.WRAP_CONTENT
      controlsParams.height = dp(28)
      controlsParams.leftMargin = left + dp(6)
      controlsParams.topMargin = top + dp(6)
      mini.controls.layoutParams = controlsParams
    }
    mini.view.bringToFront()
    mini.collapsedStrip.bringToFront()
    mini.resizeHandle.bringToFront()
    mini.controls.bringToFront()
  }

  private fun miniWhiteboardAppearanceSignature(spec: JSONObject): String {
    val imageData = spec.optString("backgroundImageDataUrl")
    val imageIdentity = if (imageData.isBlank()) "" else "${imageData.length}:${imageData.hashCode()}"
    return listOf(
      spec.optString("backgroundColor"),
      spec.optString("lineColor"),
      spec.optString("template"),
      spec.optDouble("lineSpacing", 28.0),
      spec.optDouble("lineOpacity", 46.0),
      imageIdentity,
      spec.optString("backgroundImageFit"),
      spec.optString("watermarkText"),
    ).joinToString("|")
  }

  private fun findMiniWhiteboardSpec(viewport: Viewport, id: String): JSONObject? {
    for (index in 0 until viewport.miniWhiteboardSpecs.length()) {
      val item = viewport.miniWhiteboardSpecs.optJSONObject(index) ?: continue
      if (item.optString("id") == id) return item
    }
    return null
  }

  private fun findMiniWhiteboardSpecIndex(viewport: Viewport, id: String): Int {
    for (index in 0 until viewport.miniWhiteboardSpecs.length()) {
      if (viewport.miniWhiteboardSpecs.optJSONObject(index)?.optString("id") == id) return index
    }
    return -1
  }

  private fun updateMiniWhiteboardSpec(viewport: Viewport, id: String, update: (JSONObject) -> Unit) {
    val index = findMiniWhiteboardSpecIndex(viewport, id)
    if (index < 0) return
    val specs = JSONArray()
    for (itemIndex in 0 until viewport.miniWhiteboardSpecs.length()) {
      val item = viewport.miniWhiteboardSpecs.optJSONObject(itemIndex)
        ?.let { JSONObject(it.toString()) } ?: continue
      if (itemIndex == index) update(item)
      specs.put(item)
    }
    viewport.miniWhiteboardSpecs = specs
  }

  private fun removeMiniWhiteboard(viewport: Viewport, id: String) {
    viewport.miniWhiteboards.remove(id)?.let(::removeMiniWhiteboardViews)
    viewport.pendingMiniWhiteboardIds.remove(id)
    viewport.pendingMiniWhiteboardAnnotations.remove(id)
    if (viewport.focusedMiniWhiteboardId == id) viewport.focusedMiniWhiteboardId = null
  }

  private fun removeMiniWhiteboardViews(mini: MiniWhiteboardViewport) {
    removeView(mini.view)
    removeView(mini.resizeHandle)
    removeView(mini.collapsedStrip)
    removeView(mini.controls)
    mini.view.release()
    mini.pdfFile.delete()
  }

  private fun dispatchMiniWhiteboardPlacement(
    viewport: Viewport,
    page: Int,
    anchorRatio: Float,
    height: Float,
    pageHeight: Float,
  ) {
    val detail = JSONObject()
      .put("viewportId", viewport.id)
      .put("docId", viewport.docId)
      .put("page", page)
      .put("anchorRatio", anchorRatio.toDouble())
      .put("height", height.toDouble())
      .put("pageHeight", pageHeight.toDouble())
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-mini-whiteboard-place',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchMiniWhiteboardResized(viewport: Viewport, id: String, height: Float) {
    val detail = JSONObject().put("viewportId", viewport.id).put("docId", viewport.docId)
      .put("extensionId", id).put("height", height.toDouble())
    webView.post {
      webView.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('aew:native-pdf-mini-whiteboard-resize',{detail:$detail}));",
        null,
      )
    }
  }

  private fun dispatchMiniWhiteboardCollapsed(viewport: Viewport, id: String, collapsed: Boolean) {
    val detail = JSONObject().put("viewportId", viewport.id).put("docId", viewport.docId)
      .put("extensionId", id).put("collapsed", collapsed)
    webView.post {
      webView.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('aew:native-pdf-mini-whiteboard-collapse',{detail:$detail}));",
        null,
      )
    }
  }

  private fun dispatchMiniWhiteboardDeleted(viewport: Viewport, id: String) {
    val detail = JSONObject().put("viewportId", viewport.id).put("docId", viewport.docId).put("extensionId", id)
    webView.post {
      webView.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('aew:native-pdf-mini-whiteboard-delete',{detail:$detail}));",
        null,
      )
    }
  }

  private fun dispatchMiniWhiteboardSelection(
    viewport: Viewport,
    extensionId: String,
    page: Int,
    objectIds: List<String>,
  ) {
    val detail = JSONObject().put("viewportId", viewport.id).put("docId", viewport.docId)
      .put("layer", "mini-whiteboard").put("extensionId", extensionId).put("page", page)
      .put("objectIds", JSONArray(objectIds))
    webView.post {
      webView.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('aew:native-pdf-selection-change',{detail:$detail}));",
        null,
      )
    }
  }

  private fun readAnnotationSnapshot(path: String?): Map<Int, List<JSONObject>> {
    if (path.isNullOrBlank()) return emptyMap()
    val file = File(path)
    require(file.isFile) { "ملف نقل التعليقات مفقود." }
    require(file.length() <= MAX_ANNOTATION_SNAPSHOT_BYTES) { "ملف التعليقات أكبر من الحد المسموح." }
    val pages = mutableMapOf<Int, MutableList<JSONObject>>()
    file.forEachLine(Charsets.UTF_8) { line ->
      if (line.isBlank()) return@forEachLine
      val row = JSONObject(line)
      val pageNumber = row.optInt("page", 0)
      val objects = row.optJSONArray("objects")
      require(pageNumber > 0 && objects != null) { "بيانات صفحة التعليقات غير صالحة." }
      val page = pages.getOrPut(pageNumber - 1) { mutableListOf() }
      for (index in 0 until objects.length()) {
        val item = objects.optJSONObject(index)
        require(item != null) { "يوجد تعليق محفوظ بصيغة غير صالحة." }
        page.add(JSONObject(item.toString()))
      }
    }
    return pages
  }

  private fun showTextDialog(reader: NativePdfReaderView, page: Int, x: Float, y: Float) {
    val editor = EditText(activity).apply {
      hint = "اكتب النص"
      minLines = 2
      maxLines = 6
      setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG_RTL)
    }
    AlertDialog.Builder(activity)
      .setTitle("إضافة نص")
      .setView(editor)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("إضافة") { _, _ ->
        runCatching { reader.addTextAnnotation(page, x, y, editor.text.toString()) }
          .onFailure { showError(it.message ?: "تعذر حفظ النص.") }
      }
      .show()
  }

  private fun showQuestionDialog(reader: NativePdfReaderView, page: Int, x: Float, y: Float) {
    val layout = android.widget.LinearLayout(activity).apply {
      orientation = android.widget.LinearLayout.VERTICAL
      setPadding(dp(20), dp(4), dp(20), dp(4))
    }
    val question = EditText(activity).apply {
      hint = "السؤال"
      minLines = 2
      maxLines = 4
      setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG_RTL)
    }
    val options = EditText(activity).apply {
      hint = "الاختيارات، اختيار واحد في كل سطر"
      minLines = 3
      maxLines = 6
      setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG_RTL)
    }
    val correctAnswer = EditText(activity).apply {
      hint = "رقم الإجابة الصحيحة (اختياري)"
      inputType = android.text.InputType.TYPE_CLASS_NUMBER
    }
    layout.addView(question)
    layout.addView(options)
    layout.addView(correctAnswer)
    AlertDialog.Builder(activity)
      .setTitle("إضافة سؤال اختياري")
      .setView(layout)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("إضافة") { _, _ ->
        runCatching {
          val correctIndex = correctAnswer.text.toString().toIntOrNull()?.minus(1) ?: -1
          reader.addQuestionAnnotation(page, x, y, question.text.toString(), options.text.toString().lines(), correctIndex)
        }.onFailure { showError(it.message ?: "تعذر حفظ السؤال.") }
      }
      .show()
  }

  private fun dispatchPageChanged(
    viewportId: String,
    docId: String,
    page: Int,
    count: Int,
    anchorPage: Int,
    anchorOffset: Float,
    zoom: Float,
  ) {
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("page", page)
      .put("pageCount", count)
      .put("anchorPage", anchorPage)
      .put("anchorOffset", anchorOffset)
      .put("zoom", zoom)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-page-change',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchPageGeometryChanged(
    viewportId: String,
    docId: String,
    pageSizes: List<Pair<Int, Int>>,
  ) {
    if (pageSizes.isEmpty() || pageSizes.size > MAX_PAGE_COUNT) return
    val chunkCount = (pageSizes.size + PAGE_GEOMETRY_CHUNK_SIZE - 1) / PAGE_GEOMETRY_CHUNK_SIZE
    for (chunkIndex in 0 until chunkCount) {
      val pageStart = chunkIndex * PAGE_GEOMETRY_CHUNK_SIZE
      val chunk = JSONArray()
      val pageEnd = (pageStart + PAGE_GEOMETRY_CHUNK_SIZE).coerceAtMost(pageSizes.size)
      for (pageIndex in pageStart until pageEnd) {
        val (width, height) = pageSizes[pageIndex]
        chunk.put(JSONObject().put("width", width).put("height", height))
      }
      val detail = JSONObject()
        .put("viewportId", viewportId)
        .put("docId", docId)
        .put("totalPageCount", pageSizes.size)
        .put("chunkIndex", chunkIndex)
        .put("chunkCount", chunkCount)
        .put("pageStart", pageStart)
        .put("pageSizes", chunk)
      val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-page-geometry-change',{detail:$detail}));"
      webView.post { webView.evaluateJavascript(script, null) }
    }
  }

  private fun dispatchGeometryGuideChanged(viewportId: String, docId: String, guideJson: String) {
    val guide = runCatching { JSONObject(guideJson) }.getOrNull() ?: return
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("guide", guide)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-geometry-guide-change',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchPageRegionSelection(
    viewportId: String,
    docId: String,
    page: Int,
    mode: String,
    points: List<Float>,
    pageWidth: Int,
    pageHeight: Int,
  ) {
    if (points.size !in 6..2_400 || points.size % 2 != 0 || pageWidth <= 0 || pageHeight <= 0) return
    val pointArray = JSONArray()
    points.forEach { pointArray.put(it.toDouble()) }
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("page", page)
      .put("mode", mode)
      .put("points", pointArray)
      .put("pageWidth", pageWidth)
      .put("pageHeight", pageHeight)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-page-region-selected',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchTextExtractionResult(
    viewportId: String,
    docId: String,
    requestId: Int,
    text: String,
    error: String?,
  ) {
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("requestId", requestId)
      .put("text", text)
      .put("error", error ?: JSONObject.NULL)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-text-extraction-result',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchOcrImageResult(
    viewportId: String,
    docId: String,
    requestId: Int,
    imageBase64: String?,
    error: String?,
  ) {
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("requestId", requestId)
      .put("imageBase64", imageBase64 ?: "")
      .put("error", error ?: JSONObject.NULL)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-ocr-image-result',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchTeacherCropResult(
    viewportId: String,
    docId: String,
    requestId: Int,
    imageBase64: String?,
    error: String?,
  ) {
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("requestId", requestId)
      .put("imageBase64", imageBase64 ?: "")
      .put("error", error ?: JSONObject.NULL)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-teacher-crop-result',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchZoomChanged(viewportId: String, docId: String, zoom: Float, preserveFit: Boolean = false) {
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("zoom", zoom)
      .put("preserveFit", preserveFit)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-zoom-change',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchAnnotationSelection(viewportId: String, docId: String, layer: String, page: Int, objectId: String?) {
    if (page < 1 || objectId != null && (objectId.isBlank() || objectId.length > 240)) return
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("layer", layer)
      .put("page", page)
      .put("objectId", objectId ?: JSONObject.NULL)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-selection-change',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchAnnotationSelections(viewportId: String, docId: String, layer: String, page: Int, objectIds: List<String>) {
    if (page < 1 || objectIds.size < 2 || objectIds.any { it.isBlank() || it.length > 240 }) return
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("layer", layer)
      .put("page", page)
      .put("objectIds", JSONArray(objectIds))
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-selection-change',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun dispatchActiveToolChanged(
    viewportId: String,
    docId: String,
    tool: String,
    returnStyle: NativePdfSmartShapeInkStyle?,
  ) {
    if (tool !in setOf("select", "pen", "pencil", "highlight")) return
    val detail = JSONObject()
      .put("viewportId", viewportId)
      .put("docId", docId)
      .put("tool", tool)
    returnStyle?.let {
      detail.put(
        "returnStyle",
        JSONObject()
          .put("type", it.annotationType)
          .put("color", it.color)
          .put("width", it.width)
          .put("brush", it.brush)
          .put("brushPresetId", it.brushPresetId)
          .put("opacity", it.opacity)
          .put("pressureSensitivity", it.pressureSensitivity),
      )
    }
    val script = "window.dispatchEvent(new CustomEvent('aew:native-pdf-tool-change',{detail:$detail}));"
    webView.post { webView.evaluateJavascript(script, null) }
  }

  private fun showError(message: String) {
    activity.runOnUiThread {
      Toast.makeText(activity, message, Toast.LENGTH_LONG).show()
    }
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

  private companion object {
    const val MAX_VIEWPORT_ID_LENGTH = 240
    const val MAX_DOCUMENT_PAGES = 100_000
    const val MAX_ANNOTATION_DOC_ID_LENGTH = 240
    const val MAX_VIEWPORT_CSS_SIZE = 12_000f
    const val MAX_PAGE_COUNT = 100_000
    const val MIN_DEVICE_PIXEL_RATIO = 0.5f
    const val MAX_DEVICE_PIXEL_RATIO = 6f
    const val MAX_ANNOTATION_SNAPSHOT_BYTES = 128L * 1024L * 1024L
    const val MAX_PAGE_ANNOTATIONS_BYTES = 8L * 1024L * 1024L
    const val PAGE_GEOMETRY_CHUNK_SIZE = 500
    const val MAX_PAGE_DIMENSION = 20_000
    const val MAX_SELECTION_POINTS_JSON_LENGTH = 40_000
    const val MAX_MINI_WHITEBOARDS = 128
    const val MAX_MINI_WHITEBOARD_ID_LENGTH = 120
    const val MAX_MINI_WHITEBOARD_JSON_CHARS = 8 * 1024 * 1024
    const val MINI_WHITEBOARD_RESIZE_HANDLE_DP = 44
  }
}
