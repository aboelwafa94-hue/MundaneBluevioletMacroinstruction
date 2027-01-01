package com.abuelwafa.studio

import android.app.AlertDialog
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.webkit.WebView
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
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
    val view: NativePdfReaderView,
    val annotationLayer: String,
    var zIndex: Int,
    val miniWhiteboards: MutableMap<String, MiniWhiteboardViewport> = linkedMapOf(),
    val pendingMiniWhiteboardIds: MutableSet<String> = mutableSetOf(),
    var miniWhiteboardSpecs: JSONArray = JSONArray(),
    var focusedMiniWhiteboardId: String? = null,
    var penStyle: JSONObject = JSONObject(),
  )

  private data class MiniWhiteboardViewport(
    val id: String,
    val pdfFile: File,
    val view: NativePdfReaderView,
    val resizeHandle: View,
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
  ): Boolean {
    if (disposed || viewportId.isBlank() || viewportId.length > MAX_VIEWPORT_ID_LENGTH || docId.isBlank()) return false
    val pdfFile = File(pdfPath)
    if (!pdfFile.isFile || !pdfFile.canRead()) return false

    val previous = viewports[viewportId]
    val safeStyle = runCatching { JSONObject(penStyleJson) }.getOrDefault(JSONObject())
    val annotationLayer = safeStyle.optString("annotationLayer", "page")
      .takeIf { it == "page" || it == "board" } ?: return false
    val annotationDocId = safeStyle.optString("annotationDocId", docId)
      .takeIf { it.isNotBlank() && it.length <= MAX_ANNOTATION_DOC_ID_LENGTH } ?: return false
    if (previous?.docId == docId && previous.pdfFile.absolutePath == pdfFile.absolutePath
      && previous.annotationLayer == annotationLayer && previous.annotationDocId == annotationDocId) {
      File(annotationsPath.orEmpty()).delete()
      previous.zIndex = zIndex
      previous.penStyle = JSONObject(safeStyle.toString())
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
    ) { page, count ->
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
    }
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

    val viewport = Viewport(viewportId, docId, annotationDocId, pdfFile, reader, annotationLayer, zIndex)
    viewport.penStyle = JSONObject(safeStyle.toString())
    viewports[viewportId] = viewport
    reader.setMiniWhiteboardLayoutListener { bounds ->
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
    val reader = viewports[viewportId]?.view ?: return false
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
    return true
  }

  fun goToPage(viewportId: String, pageNumber: Int): Boolean {
    if (pageNumber < 1) return false
    val reader = viewports[viewportId]?.view ?: return false
    reader.goToPage(pageNumber)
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

  fun undo(viewportId: String): Boolean = viewports[viewportId]?.view?.undoLastEdit() ?: false

  fun redo(viewportId: String): Boolean = viewports[viewportId]?.view?.redoLastEdit() ?: false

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

  fun cacheAnnotationImage(viewportId: String, assetId: String, filePath: String): Boolean =
    viewports[viewportId]?.view?.cacheAnnotationAsset(assetId, filePath) ?: false

  fun closeViewport(viewportId: String) {
    viewports.remove(viewportId)?.let { viewport ->
      viewport.view.flushViewportState()
      removeViewport(viewport)
      updateViewportCacheBudgets()
    }
  }

  fun dispose() {
    if (disposed) return
    disposed = true
    viewports.values.toList().forEach(::removeViewport)
    viewports.clear()
    journalWorker.shutdown()
    textExtractionWorker.shutdownNow()
  }

  private fun removeViewport(viewport: Viewport) {
    removeView(viewport.view)
    viewport.view.release()
    viewport.pdfFile.delete()
  }

  private fun reorderViewports() {
    viewports.values.sortedBy { it.zIndex }.forEach { viewport ->
      if (viewport.view.visibility == View.VISIBLE) viewport.view.bringToFront()
    }
  }

  private fun updateViewportCacheBudgets() {
    val budget = nativePdfViewportMemoryBudget(viewports.size)
    viewports.values.forEach { viewport ->
      viewport.view.setViewportCacheBudget(
        budget.pageBitmapsBytes,
        budget.annotationBitmapsBytes,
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
  }
}
