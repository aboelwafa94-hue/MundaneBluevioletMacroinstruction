package com.abuelwafa.studio

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.hardware.input.InputManager
import android.provider.Settings
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import org.json.JSONObject
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.InputDevice
import android.view.MotionEvent
import android.view.WindowManager
import android.text.InputType
import android.widget.FrameLayout
import android.widget.EditText
import android.widget.Toast
import android.webkit.JavascriptInterface
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.File
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

private const val NATIVE_PDF_EXPORT_REQUEST_CODE = 4_827

open class MainActivity : TauriActivity() {
  private data class PendingNativePdfExport(val file: File)

  private var eventSequence = 0L
  private val lastSampleUptimeByStream = mutableMapOf<String, Long>()
  private val loggedCapabilityKeys = mutableSetOf<String>()
  private var lastFingerEvent: EventStamp? = null
  private var lastStylusEvent: EventStamp? = null
  private var lastPenButtonState = 0
  private var penReceiver: BroadcastReceiver? = null
  private var lastBodyDoubleTapAt = 0L
  private var penDeviceListener: InputManager.InputDeviceListener? = null
  private var sitePanelReceiver: BroadcastReceiver? = null
  private val pendingSitePanelScripts = mutableListOf<String>()
  private var mainActivityResumed = false
  private var mainActivityStarted = false
  private var nativePdfWorkspaceOverlay: NativePdfWorkspaceOverlay? = null
  private var nativePdfTransferBridge: NativePdfTransferBridge? = null
  private var nativeWorkspaceFullscreen = false
  private var pendingNativePdfExport: PendingNativePdfExport? = null
  private val nativePdfExportCopyWorker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfExportCopy").apply { isDaemon = true }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    requestPeakRefreshRate()
    restoreKeepScreenOnPreference()
    registerSitePanelReceiver()
    applySystemBarsVisibility()
    window.decorView.post { applySystemBarsVisibility() }
    startPenDebug()
    if (isDebugBuild()) {
      Log.i(
        PALM_DIAGNOSTICS_TAG,
        "started sdk=${Build.VERSION.SDK_INT} manufacturer=${Build.MANUFACTURER} model=${Build.MODEL}"
      )
    }
  }

  /** Keep externally shared PDFs in the main app task on older Android package managers. */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    if (intent.action == Intent.ACTION_VIEW) bringTaskToFront()
  }

  @Deprecated("Use the system document picker result for this Android export flow.")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode != NATIVE_PDF_EXPORT_REQUEST_CODE) return
    val pending = pendingNativePdfExport ?: return
    pendingNativePdfExport = null
    val destination = if (resultCode == RESULT_OK) data?.data else null
    if (destination == null) {
      pending.file.delete()
      return
    }
    nativePdfExportCopyWorker.execute {
      val result = runCatching {
        contentResolver.openOutputStream(destination, "wt")
          ?.buffered()
          ?.use { output -> pending.file.inputStream().buffered().use { input -> input.copyTo(output) } }
          ?: error("تعذر فتح الملف الذي اخترته للحفظ.")
      }
      pending.file.delete()
      runOnUiThread {
        val message = result.fold(
          onSuccess = { "تم حفظ نسخة PDF بالتعليقات." },
          onFailure = { error -> error.message ?: "تعذر حفظ نسخة PDF." },
        )
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
      }
    }
  }

  private fun bringTaskToFront() {
    runCatching {
      val manager = getSystemService(Context.ACTIVITY_SERVICE) as? android.app.ActivityManager
      manager?.appTasks?.firstOrNull()?.moveToFront()
    }.onFailure { Log.w("AEW_INTENT", "could not bring task to front: ${it.javaClass.simpleName}") }
  }

  /** Scientific Browser bridge: attached to the app's own local pages only. */
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(SciBrowserBridge(this, webView), "AewSciBrowser")
    webView.addJavascriptInterface(KeepScreenOnBridge(), "AewKeepScreenOn")
    nativePdfTransferBridge?.close()
    val transferBridge = NativePdfTransferBridge(this)
    nativePdfTransferBridge = transferBridge
    webView.addJavascriptInterface(transferBridge, "AewNativePdfReader")
    window.decorView.post {
      val content = findViewById<ViewGroup>(android.R.id.content) ?: return@post
      nativePdfWorkspaceOverlay?.dispose()
      nativePdfWorkspaceOverlay?.let(content::removeView)
      val overlay = NativePdfWorkspaceOverlay(this, webView)
      content.addView(
        overlay,
        FrameLayout.LayoutParams(
          ViewGroup.LayoutParams.MATCH_PARENT,
          ViewGroup.LayoutParams.MATCH_PARENT,
          android.view.Gravity.TOP or android.view.Gravity.LEFT,
        ),
      )
      nativePdfWorkspaceOverlay = overlay
      overlay.bringToFront()
    }
  }

  internal fun attachNativePdfWorkspaceViewport(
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
  ): Boolean = nativePdfWorkspaceOverlay?.attachViewport(
    viewportId,
    docId,
    pdfPath,
    annotationsPath,
    pageNumber,
    penStyleJson,
    zIndex,
    leftCssPx,
    topCssPx,
    widthCssPx,
    heightCssPx,
    devicePixelRatio,
    sourceReferencePdfPath,
  ) ?: false

  internal fun updateNativePdfWorkspaceBounds(
    viewportId: String,
    leftCssPx: Float,
    topCssPx: Float,
    widthCssPx: Float,
    heightCssPx: Float,
    devicePixelRatio: Float,
    visible: Boolean,
    zIndex: Int,
  ): Boolean = nativePdfWorkspaceOverlay?.updateBounds(
    viewportId,
    leftCssPx,
    topCssPx,
    widthCssPx,
    heightCssPx,
    devicePixelRatio,
    visible,
    zIndex,
  ) ?: false

  internal fun setNativePdfWorkspaceTool(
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
  ): Boolean = nativePdfWorkspaceOverlay?.setTool(
    viewportId,
    tool,
    temporarySelection,
    color,
    width,
    brush,
    eraserMode,
    eraserSensitivity,
    eraserOnlyHighlighter,
    eraserPressureEnabled,
    opacity,
    pressureModeEnabled,
    pressureSensitivity,
    shapeStyleJson,
    highlightBehindInk,
    zoomEnabled,
    brushPresetId,
    smoothing,
    stabilizer,
    speedPreset,
    lowLatency,
    handwritingEnhancement,
    smartShapesEnabled,
    smartShapeHoldDelayMs,
    smartShapeSensitivity,
  ) ?: false

  internal fun goToNativePdfWorkspacePage(viewportId: String, pageNumber: Int): Boolean =
    nativePdfWorkspaceOverlay?.goToPage(viewportId, pageNumber) ?: false

  internal fun zoomNativePdfWorkspace(viewportId: String, factor: Float): Boolean =
    nativePdfWorkspaceOverlay?.zoom(viewportId, factor) ?: false

  internal fun setNativePdfWorkspaceFitMode(viewportId: String, mode: String, referencePage: Int): Boolean =
    nativePdfWorkspaceOverlay?.setFitMode(viewportId, mode, referencePage) ?: false

  internal fun setNativePdfWorkspaceBookMode(viewportId: String, enabled: Boolean): Boolean =
    nativePdfWorkspaceOverlay?.setBookMode(viewportId, enabled) ?: false

  internal fun setNativePdfWorkspacePageRotations(viewportId: String, rotationJson: String): Boolean =
    nativePdfWorkspaceOverlay?.setPageRotations(viewportId, rotationJson) ?: false

  internal fun setNativePdfWorkspaceGeometryGuide(
    viewportId: String,
    guideJson: String,
    inputMode: String,
    allowTouch: Boolean,
  ): Boolean = nativePdfWorkspaceOverlay?.setGeometryGuide(viewportId, guideJson, inputMode, allowTouch) ?: false

  internal fun setNativePdfWorkspacePageSelection(
    viewportId: String,
    mode: String,
    shape: String,
    allowTouch: Boolean,
  ): Boolean = nativePdfWorkspaceOverlay?.setPageSelection(viewportId, mode, shape, allowTouch) ?: false

  internal fun extractNativePdfWorkspaceTextRegion(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean = nativePdfWorkspaceOverlay?.extractTextRegion(
    viewportId,
    requestId,
    pageNumber,
    pointsJson,
    pageWidth,
    pageHeight,
  ) ?: false

  internal fun renderNativePdfWorkspaceTextRegionForOcr(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean = nativePdfWorkspaceOverlay?.renderTextRegionForOcr(
    viewportId,
    requestId,
    pageNumber,
    pointsJson,
    pageWidth,
    pageHeight,
  ) ?: false

  internal fun renderNativePdfWorkspaceTeacherCrop(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean = nativePdfWorkspaceOverlay?.renderTeacherCrop(
    viewportId,
    requestId,
    pageNumber,
    pointsJson,
    pageWidth,
    pageHeight,
  ) ?: false

  internal fun scrollNativePdfWorkspaceToAnchor(viewportId: String, pageNumber: Int, offset: Float): Boolean =
    nativePdfWorkspaceOverlay?.scrollToAnchor(viewportId, pageNumber, offset) ?: false

  internal fun undoNativePdfWorkspace(viewportId: String): Boolean =
    nativePdfWorkspaceOverlay?.undo(viewportId) ?: false

  internal fun redoNativePdfWorkspace(viewportId: String): Boolean =
    nativePdfWorkspaceOverlay?.redo(viewportId) ?: false

  internal fun replaceNativePdfWorkspacePageAnnotations(
    viewportId: String,
    pageNumber: Int,
    annotationsJson: String,
  ): Boolean = nativePdfWorkspaceOverlay?.replacePageAnnotations(viewportId, pageNumber, annotationsJson) ?: false

  internal fun setNativePdfWorkspaceMiniWhiteboards(viewportId: String, serialized: String): Boolean =
    nativePdfWorkspaceOverlay?.setMiniWhiteboards(viewportId, serialized) ?: false

  internal fun setNativePdfWorkspaceMiniWhiteboardPlacementMode(viewportId: String, active: Boolean): Boolean =
    nativePdfWorkspaceOverlay?.setMiniWhiteboardPlacementMode(viewportId, active) ?: false

  internal fun replaceNativePdfWorkspaceMiniWhiteboardAnnotations(
    viewportId: String,
    extensionId: String,
    annotationsJson: String,
  ): Boolean = nativePdfWorkspaceOverlay?.replaceMiniWhiteboardAnnotations(
    viewportId,
    extensionId,
    annotationsJson,
  ) ?: false

  internal fun cacheNativePdfWorkspaceAnnotationImage(
    viewportId: String,
    assetId: String,
    filePath: String,
  ): Boolean = nativePdfWorkspaceOverlay?.cacheAnnotationImage(viewportId, assetId, filePath) ?: false

  internal fun closeNativePdfWorkspaceViewport(viewportId: String) {
    nativePdfWorkspaceOverlay?.closeViewport(viewportId)
  }

  internal fun showNativePdfWorkspaceExportDialog(
    viewportId: String,
    currentPage: Int,
    pageCount: Int,
    title: String,
    highlightBehindInk: Boolean,
  ): Boolean = nativePdfWorkspaceOverlay?.showPdfExportDialog(
    viewportId,
    currentPage,
    pageCount,
    title,
    highlightBehindInk,
  ) ?: false

  internal fun requestNativePdfExportSave(file: File, title: String): Boolean {
    if (isFinishing || isDestroyed || pendingNativePdfExport != null) return false
    val safeTitle = title
      .replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001F]"), "_")
      .trim()
      .take(120)
      .ifEmpty { "annotated.pdf" }
      .let { if (it.endsWith(".pdf", ignoreCase = true)) it else "$it.pdf" }
    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "application/pdf"
      putExtra(Intent.EXTRA_TITLE, safeTitle)
    }
    pendingNativePdfExport = PendingNativePdfExport(file)
    return try {
      startActivityForResult(intent, NATIVE_PDF_EXPORT_REQUEST_CODE)
      true
    } catch (_: Exception) {
      pendingNativePdfExport = null
      file.delete()
      false
    }
  }

  override fun onStart() {
    super.onStart()
    mainActivityStarted = true
    restoreKeepScreenOnPreference()
  }

  override fun onStop() {
    mainActivityStarted = false
    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    super.onStop()
  }

  override fun onResume() {
    super.onResume()
    mainActivityResumed = true
    requestPeakRefreshRate()
    applySystemBarsVisibility()
    flushPendingSitePanelScripts()
  }

  internal fun setNativeWorkspaceFullscreen(fullscreen: Boolean) {
    runOnUiThread {
      nativeWorkspaceFullscreen = fullscreen
      applySystemBarsVisibility()
    }
  }

  /**
   * Ask Android for the highest display mode available up to 144Hz. The OS can
   * still choose a lower rate for battery, thermal, or user-setting reasons.
   */
  private fun requestPeakRefreshRate() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
    val activeDisplay = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      display
    } else {
      @Suppress("DEPRECATION")
      windowManager.defaultDisplay
    } ?: return
    val preferredMode = activeDisplay.supportedModes
      .filter { it.refreshRate <= MAX_REQUESTED_REFRESH_RATE }
      .maxByOrNull { it.refreshRate } ?: return
    val attributes = window.attributes
    if (kotlin.math.abs(attributes.preferredRefreshRate - preferredMode.refreshRate) < 0.5f) return
    attributes.preferredRefreshRate = preferredMode.refreshRate
    window.attributes = attributes
    if (isDebugBuild()) {
      Log.i(
        DISPLAY_PERFORMANCE_TAG,
        "refresh requested=${preferredMode.refreshRate}Hz active=${activeDisplay.refreshRate}Hz"
      )
    }
  }

  private fun restoreKeepScreenOnPreference() {
    val enabled = getSharedPreferences(KEEP_SCREEN_ON_PREFERENCES, MODE_PRIVATE)
      .getBoolean(KEEP_SCREEN_ON_ENABLED, false)
    applyKeepScreenOn(enabled, persist = false)
  }

  private fun applyKeepScreenOn(enabled: Boolean, persist: Boolean) {
    if (persist) {
      val preferences = getSharedPreferences(KEEP_SCREEN_ON_PREFERENCES, MODE_PRIVATE)
      if (preferences.getBoolean(KEEP_SCREEN_ON_ENABLED, false) != enabled) {
        preferences.edit().putBoolean(KEEP_SCREEN_ON_ENABLED, enabled).apply()
      }
    }
    if (persist && !mainActivityStarted) return
    val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
    if (enabled) window.addFlags(flag) else window.clearFlags(flag)
  }

  private inner class KeepScreenOnBridge {
    @JavascriptInterface
    fun setEnabled(enabled: Boolean) {
      runOnUiThread { applyKeepScreenOn(enabled, persist = true) }
    }
  }

  override fun onPause() {
    mainActivityResumed = false
    super.onPause()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) {
      applySystemBarsVisibility()
      registerPenReceiver()
    } else {
      unregisterPenReceiver()
    }
  }

  override fun onDestroy() {
    nativePdfWorkspaceOverlay?.dispose()
    nativePdfWorkspaceOverlay = null
    nativePdfTransferBridge?.close()
    nativePdfTransferBridge = null
    unregisterPenReceiver()
    sitePanelReceiver?.let { runCatching { unregisterReceiver(it) } }
    sitePanelReceiver = null
    penDeviceListener?.let {
      (getSystemService(Context.INPUT_SERVICE) as? InputManager)?.unregisterInputDeviceListener(it)
    }
    penDeviceListener = null
    super.onDestroy()
  }

  private fun registerSitePanelReceiver() {
    if (sitePanelReceiver != null) return
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        intent ?: return
        val eventName = when (intent.action) {
          SciBrowserActivity.ACTION_ASSISTANT_MINIMIZED -> "aew:assistant-panel-minimized"
          SciBrowserActivity.ACTION_ASSISTANT_CLOSED -> "aew:assistant-panel-closed"
          SciBrowserActivity.ACTION_BROWSER_MINIMIZED -> "aew:browser-panel-minimized"
          SciBrowserActivity.ACTION_BROWSER_CLOSED -> "aew:browser-panel-closed"
          else -> return
        }
        val detail = JSONObject()
          .put("url", intent.getStringExtra(SciBrowserActivity.EXTRA_PANEL_URL))
          .put("width", intent.getIntExtra(SciBrowserActivity.EXTRA_PANEL_WIDTH, -1))
          .put("height", intent.getIntExtra(SciBrowserActivity.EXTRA_PANEL_HEIGHT, -1))
          .put("x", intent.getIntExtra(SciBrowserActivity.EXTRA_PANEL_X, -1))
          .put("y", intent.getIntExtra(SciBrowserActivity.EXTRA_PANEL_Y, -1))
        val script = "window.dispatchEvent(new CustomEvent(${JSONObject.quote(eventName)}, { detail: $detail }));"
        deliverSitePanelScript(script)
      }
    }
    val filter = IntentFilter().apply {
      addAction(SciBrowserActivity.ACTION_ASSISTANT_MINIMIZED)
      addAction(SciBrowserActivity.ACTION_ASSISTANT_CLOSED)
      addAction(SciBrowserActivity.ACTION_BROWSER_MINIMIZED)
      addAction(SciBrowserActivity.ACTION_BROWSER_CLOSED)
    }
    runCatching {
      if (Build.VERSION.SDK_INT >= 33) {
        registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
      } else {
        @Suppress("DEPRECATION")
        registerReceiver(receiver, filter)
      }
      sitePanelReceiver = receiver
    }.onFailure { Log.w("AEW_BROWSER", "could not register panel receiver: ${it.javaClass.simpleName}") }
  }

  private fun deliverSitePanelScript(script: String) {
    if (!mainActivityResumed) {
      pendingSitePanelScripts.add(script)
      return
    }
    window.decorView.post { findWebView(window.decorView)?.evaluateJavascript(script, null) }
  }

  private fun flushPendingSitePanelScripts() {
    if (pendingSitePanelScripts.isEmpty()) return
    val scripts = pendingSitePanelScripts.toList()
    pendingSitePanelScripts.clear()
    scripts.forEach(::deliverSitePanelScript)
  }

  internal fun dispatchNativeHandwritingResult(
    requestId: String,
    text: String,
    confidence: Int?,
    error: String?,
  ) {
    val detail = JSONObject()
      .put("requestId", requestId)
      .put("text", text)
      .put("confidence", confidence ?: JSONObject.NULL)
      .put("error", error ?: JSONObject.NULL)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-handwriting-result',{detail:$detail}));"
    window.decorView.post { deliverSitePanelScript(script) }
  }

  internal fun showNativeHandwritingReview(
    requestId: String,
    annotationKey: String,
    objectIdsJson: String,
    recognizedText: String,
  ) {
    val input = EditText(this).apply {
      setText(recognizedText)
      setSelection(text.length)
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
      minLines = 4
      maxLines = 10
      setSingleLine(false)
      textDirection = View.TEXT_DIRECTION_FIRST_STRONG
      textAlignment = View.TEXT_ALIGNMENT_VIEW_START
      setPadding(32, 24, 32, 24)
    }
    val dialog = android.app.AlertDialog.Builder(this)
      .setTitle("راجع النص المستخرج")
      .setView(input)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("استبدال الحبر بنص", null)
      .create()
    dialog.setOnShowListener {
      dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener {
        val text = input.text.toString().trim()
        if (text.isBlank()) {
          Toast.makeText(this, "أدخل النص أو ألغِ التحويل.", Toast.LENGTH_SHORT).show()
          return@setOnClickListener
        }
        dispatchNativeHandwritingConfirmed(requestId, annotationKey, objectIdsJson, text)
        dialog.dismiss()
      }
    }
    dialog.show()
  }

  private fun dispatchNativeHandwritingConfirmed(
    requestId: String,
    annotationKey: String,
    objectIdsJson: String,
    text: String,
  ) {
    val objectIds = runCatching { org.json.JSONArray(objectIdsJson) }.getOrElse { return }
    val detail = JSONObject()
      .put("requestId", requestId)
      .put("annotationKey", annotationKey)
      .put("objectIds", objectIds)
      .put("text", text)
    val script = "window.dispatchEvent(new CustomEvent('aew:native-handwriting-confirmed',{detail:$detail}));"
    window.decorView.post { deliverSitePanelScript(script) }
  }

  // ---- Pen debug logger (read-only; never consumes or changes any event) ----

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    val device = InputDevice.getDevice(event.deviceId)
    val unknown = KeyEvent.keyCodeToString(event.keyCode).startsWith("KEYCODE_UNKNOWN") ||
      event.keyCode >= 700
    penLog(
      "KEY",
      "code=${event.keyCode} name=${KeyEvent.keyCodeToString(event.keyCode)} " +
        "action=${if (event.action == KeyEvent.ACTION_DOWN) "DOWN" else if (event.action == KeyEvent.ACTION_UP) "UP" else event.action} " +
        "repeat=${event.repeatCount} scan=${event.scanCode} flags=0x${event.flags.toString(16)} " +
        "source=0x${event.source.toString(16)} deviceId=${event.deviceId} device=${device?.name ?: "?"}" +
        (if (unknown) " UNKNOWN_OR_VENDOR_KEY" else "")
    )
    // Pen body double-tap (key 718 on Huawei M-Pencil). Consume only this key.
    if (event.keyCode == 718) {
      if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) notifyPenBodyDoubleTap("key718")
      return true
    }
    return super.dispatchKeyEvent(event)
  }

  /** Debounced (400 ms) so the key event and the Huawei broadcast never fire twice for one tap. */
  private fun notifyPenBodyDoubleTap(source: String) {
    val now = SystemClock.uptimeMillis()
    if (now - lastBodyDoubleTapAt < 400) return
    lastBodyDoubleTapAt = now
    penLog("ACTION", "pen body double-tap via $source")
    window.decorView.post {
      val webView = findWebView(window.decorView) ?: return@post
      webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('aew:pen-body-double-tap'));", null)
    }
  }

  private fun logPenMotion(event: MotionEvent) {
    val stylus = hasToolType(event, MotionEvent.TOOL_TYPE_STYLUS) ||
      hasToolType(event, MotionEvent.TOOL_TYPE_ERASER) ||
      event.isFromSource(InputDevice.SOURCE_STYLUS)
    if (!stylus) return
    val buttons = event.buttonState
    val action = event.actionMasked
    val isButtonAction = action == MotionEvent.ACTION_BUTTON_PRESS ||
      action == MotionEvent.ACTION_BUTTON_RELEASE
    val keyAction = action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_UP ||
      action == MotionEvent.ACTION_HOVER_ENTER || action == MotionEvent.ACTION_HOVER_EXIT
    if (!isButtonAction && buttons == lastPenButtonState && !keyAction) return
    lastPenButtonState = buttons
    val device = InputDevice.getDevice(event.deviceId)
    penLog(
      "MOTION",
      "action=${MotionEvent.actionToString(action)} actionButton=${event.actionButton} " +
        "buttonState=$buttons tool=${toolName(event.getToolType(0))} " +
        "source=0x${event.source.toString(16)} deviceId=${event.deviceId} device=${device?.name ?: "?"}"
    )
  }

  private fun describeInputDevice(id: Int): String {
    val d = InputDevice.getDevice(id) ?: return "id=$id unavailable"
    return "id=$id name=${d.name} vendor=${d.vendorId} product=${d.productId} " +
      "sources=0x${d.sources.toString(16)} stylus=${d.supportsSource(InputDevice.SOURCE_STYLUS)} " +
      "keyboardType=${d.keyboardType} external=${if (Build.VERSION.SDK_INT >= 29) d.isExternal.toString() else "n/a"}"
  }

  private fun startPenDebug() {
    penLog(
      "INFO",
      "device manufacturer=${Build.MANUFACTURER} model=${Build.MODEL} display=${Build.DISPLAY} " +
        "sdk=${Build.VERSION.SDK_INT} harmonyos=${systemProperty("hw_sc.build.platform.version")} " +
        "emui=${systemProperty("ro.build.version.emui")}"
    )
    runCatching {
      penLog(
        "INFO",
        "double_click_switch_mode=${Settings.Global.getInt(contentResolver, "double_click_switch_mode", -1)}"
      )
    }
    InputDevice.getDeviceIds().forEach { penLog("DEVICE", "present ${describeInputDevice(it)}") }
    val manager = getSystemService(Context.INPUT_SERVICE) as? InputManager ?: return
    val listener = object : InputManager.InputDeviceListener {
      override fun onInputDeviceAdded(deviceId: Int) = penLog("DEVICE", "added ${describeInputDevice(deviceId)}")
      override fun onInputDeviceRemoved(deviceId: Int) = penLog("DEVICE", "removed id=$deviceId")
      override fun onInputDeviceChanged(deviceId: Int) = penLog("DEVICE", "changed ${describeInputDevice(deviceId)}")
    }
    penDeviceListener = listener
    manager.registerInputDeviceListener(listener, null)
  }

  private fun registerPenReceiver() {
    if (penReceiver != null) return
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        val bundle = intent?.extras
        @Suppress("DEPRECATION")
        val extras = bundle?.keySet()?.joinToString(",") { key -> "$key=${bundle.get(key)}" }
        penLog("BROADCAST", "action=${intent?.action} extras=[${extras ?: ""}]")
        if (intent?.action == "com.huawei.stylus.action.BUTTON_DOUBLE_PRESSED") notifyPenBodyDoubleTap("broadcast")
      }
    }
    val filter = IntentFilter().apply {
      addAction("com.huawei.stylus.action.BUTTON_DOUBLE_PRESSED")
    }
    runCatching {
      if (Build.VERSION.SDK_INT >= 33) {
        registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
      } else {
        registerReceiver(receiver, filter)
      }
      penReceiver = receiver
      penLog("INFO", "listening for com.huawei.stylus.action.BUTTON_DOUBLE_PRESSED")
    }.onFailure { penLog("INFO", "broadcast register failed: ${it.javaClass.simpleName}") }
  }

  private fun unregisterPenReceiver() {
    penReceiver?.let { runCatching { unregisterReceiver(it) } }
    penReceiver = null
  }

  private fun systemProperty(name: String): String = runCatching {
    val cls = Class.forName("android.os.SystemProperties")
    cls.getMethod("get", String::class.java, String::class.java).invoke(null, name, "") as String
  }.getOrDefault("").ifEmpty { "unavailable" }

  private fun findWebView(view: View): WebView? {
    if (view is WebView) return view
    if (view is ViewGroup) {
      for (i in 0 until view.childCount) findWebView(view.getChildAt(i))?.let { return it }
    }
    return null
  }

  /** Keeps a global ring buffer in the page (window.__aewPenLog) and notifies the Pen debug page. */
  private fun penLog(tag: String, message: String) {
    val line = "${String.format(Locale.US, "%tT", System.currentTimeMillis())} $tag $message"
    Log.i("AEW_PEN_DEBUG", line)
    val quoted = JSONObject.quote(line)
    window.decorView.post {
      val webView = findWebView(window.decorView) ?: return@post
      webView.evaluateJavascript(
        "(function(){var l=window.__aewPenLog=window.__aewPenLog||[];l.push($quoted);" +
          "if(l.length>300)l.shift();window.dispatchEvent(new CustomEvent('aew:pen-native',{detail:$quoted}));})();",
        null
      )
    }
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    logPenMotion(event)
    if (isDebugBuild() && isTouchAction(event.actionMasked)) {
      val route = when {
        event.actionMasked != MotionEvent.ACTION_MOVE -> "touch"
        hasToolType(event, MotionEvent.TOOL_TYPE_STYLUS) -> "stylus-move"
        event.pointerCount > 1 -> "multi-touch-move"
        else -> "touch-move"
      }
      logMotionEvent(route, event)
    }
    return super.dispatchTouchEvent(event)
  }

  override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
    logPenMotion(event)
    if (isDebugBuild() && event.isFromSource(InputDevice.SOURCE_STYLUS)) {
      when (event.actionMasked) {
        MotionEvent.ACTION_HOVER_ENTER,
        MotionEvent.ACTION_HOVER_EXIT -> logMotionEvent("stylus-hover", event)
        MotionEvent.ACTION_HOVER_MOVE -> logMotionEvent("stylus-hover-move", event)
      }
    }
    return super.dispatchGenericMotionEvent(event)
  }

  private fun logMotionEvent(route: String, event: MotionEvent) {
    val sequence = ++eventSequence
    val receivedUptime = SystemClock.uptimeMillis()
    val inputDevice = InputDevice.getDevice(event.deviceId)
    logInputCapabilitiesOnce(sequence, event, inputDevice)

    val eventTypes = (0 until event.pointerCount)
      .map { event.getToolType(it) }
      .toSet()
    val correlation = correlateEvent(sequence, event, receivedUptime, eventTypes)
    if (!shouldLogEvent(route, event, receivedUptime)) return

    val canceledFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ((event.flags and MotionEvent.FLAG_CANCELED) != 0).toString()
    } else {
      "unavailable_api_${Build.VERSION.SDK_INT}"
    }
    val classification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      event.classification
    } else {
      null
    }
    val pointers = (0 until event.pointerCount).joinToString(separator = ";") { index ->
      pointerDetails(event, index, inputDevice)
    }
    val maskedAction = MotionEvent.actionToString(event.actionMasked)

    val diagnostic = "seq=$sequence receivedUptimeMs=$receivedUptime eventTimeMs=${event.eventTime} " +
      "downTimeMs=${event.downTime} sdk=${Build.VERSION.SDK_INT} route=$route " +
      "action=${MotionEvent.actionToString(event.action)} actionMasked=$maskedAction " +
      "actionIndex=${event.actionIndex} source=0x${event.source.toString(16)} " +
      "deviceId=${event.deviceId} pointerCount=${event.pointerCount} " +
      "flags=0x${event.flags.toString(16)} " +
      "canceledFlag=$canceledFlag classification=${classification ?: "unavailable"} " +
      "buttonState=${event.buttonState} metaState=${event.metaState} " +
      "historySize=${event.historySize} $correlation pointers=[$pointers]"
    Log.i(PALM_DIAGNOSTICS_TAG, diagnostic)
    // Keep this low-rate, read-only trace available in the existing copyable debug page.
    penLog("PALM_DIAG", diagnostic)
  }

  private fun shouldLogEvent(route: String, event: MotionEvent, now: Long): Boolean {
    return when (event.actionMasked) {
      MotionEvent.ACTION_DOWN,
      MotionEvent.ACTION_POINTER_DOWN,
      MotionEvent.ACTION_POINTER_UP,
      MotionEvent.ACTION_UP,
      MotionEvent.ACTION_CANCEL,
      MotionEvent.ACTION_HOVER_ENTER,
      MotionEvent.ACTION_HOVER_EXIT -> true
      MotionEvent.ACTION_MOVE,
      MotionEvent.ACTION_HOVER_MOVE -> {
        val streamKey = "${event.deviceId}:${event.source}:$route"
        val previous = lastSampleUptimeByStream[streamKey]
        if (previous != null && now - previous < SAMPLE_INTERVAL_MS) {
          false
        } else {
          lastSampleUptimeByStream[streamKey] = now
          true
        }
      }
      else -> false
    }
  }

  private fun correlateEvent(
    sequence: Long,
    event: MotionEvent,
    receivedUptime: Long,
    eventTypes: Set<Int>
  ): String {
    val hasFinger = MotionEvent.TOOL_TYPE_FINGER in eventTypes
    val hasStylus = MotionEvent.TOOL_TYPE_STYLUS in eventTypes ||
      MotionEvent.TOOL_TYPE_ERASER in eventTypes
    val eventTime = event.eventTime

    if (hasFinger && hasStylus) {
      val stamp = EventStamp(sequence, eventTime, receivedUptime)
      lastFingerEvent = stamp
      lastStylusEvent = stamp
      return "nearPeer=mixed-pointers"
    }

    val previousPeer = when {
      hasFinger -> lastStylusEvent
      hasStylus -> lastFingerEvent
      else -> null
    }
    val peerName = when {
      hasFinger -> "stylus"
      hasStylus -> "finger"
      else -> "other"
    }
    val eventDelta = previousPeer?.let { kotlin.math.abs(eventTime - it.eventTimeMs) }
    val receiveDelta = previousPeer?.let {
      kotlin.math.abs(receivedUptime - it.receivedUptimeMs)
    }
    val correlation = if (
      previousPeer != null &&
      eventDelta != null &&
      eventDelta <= CORRELATION_WINDOW_MS
    ) {
      "nearPeer=$peerName#${previousPeer.sequence}" +
        "(eventDeltaMs=$eventDelta,receiveDeltaMs=$receiveDelta)"
    } else {
      "nearPeer=none"
    }

    val currentStamp = EventStamp(sequence, eventTime, receivedUptime)
    if (hasFinger) lastFingerEvent = currentStamp
    if (hasStylus) lastStylusEvent = currentStamp
    return correlation
  }

  private fun logInputCapabilitiesOnce(
    sequence: Long,
    event: MotionEvent,
    inputDevice: InputDevice?
  ) {
    val key = "${event.deviceId}:0x${event.source.toString(16)}"
    if (!loggedCapabilityKeys.add(key)) return

    if (inputDevice == null) {
      Log.i(
        PALM_DIAGNOSTICS_TAG,
        "capabilities seq=$sequence deviceId=${event.deviceId} " +
          "source=0x${event.source.toString(16)} inputDevice=unavailable"
      )
      return
    }

    val ranges = MOTION_AXES.joinToString(separator = ";") { axis ->
      val range = inputDevice.getMotionRange(axis.value, event.source)
      if (range == null) {
        "${axis.name}=unavailable"
      } else {
        "${axis.name}=${format(range.min)}..${format(range.max)}" +
          "(flat=${format(range.flat)},fuzz=${format(range.fuzz)}," +
          "resolution=${format(range.resolution)})"
      }
    }
    Log.i(
      PALM_DIAGNOSTICS_TAG,
      "capabilities seq=$sequence deviceId=${event.deviceId} " +
        "inputSources=0x${inputDevice.sources.toString(16)} " +
        "supportsStylus=${inputDevice.supportsSource(InputDevice.SOURCE_STYLUS)} " +
        "supportsTouchscreen=${inputDevice.supportsSource(InputDevice.SOURCE_TOUCHSCREEN)} " +
        "virtual=${inputDevice.isVirtual} source=0x${event.source.toString(16)} ranges=[$ranges] " +
        "tiltX=unavailable_standard_api tiltY=unavailable_standard_api"
    )
  }

  private fun pointerDetails(event: MotionEvent, index: Int, inputDevice: InputDevice?): String {
    val source = event.source
    fun axis(name: String, axis: Int, readValue: () -> Float): String {
      val range = inputDevice?.getMotionRange(axis, source) ?: return "$name=unavailable"
      val value = runCatching(readValue).getOrNull() ?: return "$name=unavailable"
      return "$name=${format(value)}[${format(range.min)}..${format(range.max)}]"
    }

    return "id=${event.getPointerId(index)}:${toolName(event.getToolType(index))}" +
      ",pressure=${axis("pressure", MotionEvent.AXIS_PRESSURE) { event.getPressure(index) }}" +
      ",size=${axis("size", MotionEvent.AXIS_SIZE) { event.getSize(index) }}" +
      ",touchMajor=${axis("touchMajor", MotionEvent.AXIS_TOUCH_MAJOR) { event.getTouchMajor(index) }}" +
      ",touchMinor=${axis("touchMinor", MotionEvent.AXIS_TOUCH_MINOR) { event.getTouchMinor(index) }}" +
      ",toolMajor=${axis("toolMajor", MotionEvent.AXIS_TOOL_MAJOR) { event.getToolMajor(index) }}" +
      ",toolMinor=${axis("toolMinor", MotionEvent.AXIS_TOOL_MINOR) { event.getToolMinor(index) }}" +
      ",orientation=${axis("orientation", MotionEvent.AXIS_ORIENTATION) { event.getOrientation(index) }}" +
      ",tilt=${axis("tilt", MotionEvent.AXIS_TILT) { event.getAxisValue(MotionEvent.AXIS_TILT, index) }}" +
      ",distance=${axis("distance", MotionEvent.AXIS_DISTANCE) { event.getAxisValue(MotionEvent.AXIS_DISTANCE, index) }}" +
      ",tiltX=unavailable_standard_api,tiltY=unavailable_standard_api"
  }

  private fun isTouchAction(action: Int): Boolean = when (action) {
    MotionEvent.ACTION_DOWN,
    MotionEvent.ACTION_POINTER_DOWN,
    MotionEvent.ACTION_POINTER_UP,
    MotionEvent.ACTION_UP,
    MotionEvent.ACTION_CANCEL,
    MotionEvent.ACTION_MOVE -> true
    else -> false
  }

  private fun hasToolType(event: MotionEvent, type: Int): Boolean =
    (0 until event.pointerCount).any { event.getToolType(it) == type }

  private fun format(value: Float): String =
    String.format(Locale.US, "%.3f", value)

  private fun toolName(type: Int): String = when (type) {
    MotionEvent.TOOL_TYPE_FINGER -> "finger"
    MotionEvent.TOOL_TYPE_STYLUS -> "stylus"
    MotionEvent.TOOL_TYPE_ERASER -> "eraser"
    MotionEvent.TOOL_TYPE_MOUSE -> "mouse"
    else -> "unknown:$type"
  }

  private data class EventStamp(
    val sequence: Long,
    val eventTimeMs: Long,
    val receivedUptimeMs: Long
  )

  private fun isDebugBuild(): Boolean =
    applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0

  private fun applySystemBarsVisibility() {
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.apply {
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      if (nativeWorkspaceFullscreen) {
        hide(WindowInsetsCompat.Type.systemBars())
      } else {
        hide(WindowInsetsCompat.Type.statusBars())
        show(WindowInsetsCompat.Type.navigationBars())
      }
    }
  }

  companion object {
    private const val PALM_DIAGNOSTICS_TAG = "AEW_PALM_DIAG"
    private const val DISPLAY_PERFORMANCE_TAG = "AEW_DISPLAY"
    private const val MAX_REQUESTED_REFRESH_RATE = 144f
    private const val KEEP_SCREEN_ON_PREFERENCES = "aew_display_preferences"
    private const val KEEP_SCREEN_ON_ENABLED = "keep_screen_on"
    private const val SAMPLE_INTERVAL_MS = 100L
    private const val CORRELATION_WINDOW_MS = 1000L
    private val MOTION_AXES = listOf(
      MotionAxis(MotionEvent.AXIS_PRESSURE, "pressure"),
      MotionAxis(MotionEvent.AXIS_SIZE, "size"),
      MotionAxis(MotionEvent.AXIS_TOUCH_MAJOR, "touchMajor"),
      MotionAxis(MotionEvent.AXIS_TOUCH_MINOR, "touchMinor"),
      MotionAxis(MotionEvent.AXIS_TOOL_MAJOR, "toolMajor"),
      MotionAxis(MotionEvent.AXIS_TOOL_MINOR, "toolMinor"),
      MotionAxis(MotionEvent.AXIS_ORIENTATION, "orientation"),
      MotionAxis(MotionEvent.AXIS_TILT, "tilt"),
      MotionAxis(MotionEvent.AXIS_DISTANCE, "distance")
    )
  }

  private data class MotionAxis(val value: Int, val name: String)
}
