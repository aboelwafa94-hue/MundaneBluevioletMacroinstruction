package com.abuelwafa.studio

import android.app.Activity
import android.content.Intent
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Streams one local IndexedDB PDF into private cache before opening the native reader. */
class NativePdfTransferBridge(private val activity: Activity) {
  private data class HandwritingModelTransfer(
    val language: String,
    val file: File,
    val expectedBytes: Long,
    val output: FileOutputStream,
    var writtenBytes: Long = 0,
  )

  private val handwritingModelTransfers = mutableMapOf<String, HandwritingModelTransfer>()
  private val handwritingExecutor: ExecutorService = Executors.newSingleThreadExecutor()
  private val cancelledHandwritingRequests = ConcurrentHashMap.newKeySet<String>()

  @JavascriptInterface
  fun setWorkspaceFullscreen(fullscreen: Boolean) {
    val mainActivity = activity as? MainActivity ?: return
    activity.runOnUiThread { mainActivity.setNativeWorkspaceFullscreen(fullscreen) }
  }

  @JavascriptInterface
  fun isHandwritingModelInstalled(language: String): Boolean =
    NativeHandwritingModelStore(activity.filesDir).isInstalled(language)

  @JavascriptInterface
  @Synchronized
  fun beginHandwritingModelTransfer(language: String, byteCount: Long): String {
    if (language != "ara" && language != "eng") return "ERROR:لغة التعرف غير مدعومة."
    if (byteCount !in 1..MAX_HANDWRITING_MODEL_COMPRESSED_BYTES) return "ERROR:حجم نموذج الخط غير صالح."
    if (handwritingModelTransfers.size >= MAX_HANDWRITING_MODEL_TRANSFERS) return "ERROR:اكتمل عدد عمليات نقل النماذج."
    val directory = File(activity.cacheDir, NATIVE_HANDWRITING_MODEL_CACHE_DIR)
    if (!directory.exists() && !directory.mkdirs()) return "ERROR:تعذر تجهيز نموذج التعرف المحلي."
    if (directory.usableSpace < byteCount + MIN_FREE_BYTES) return "ERROR:المساحة المؤقتة لا تكفي لنموذج التعرف."
    val transferId = UUID.randomUUID().toString()
    val file = File(directory, "$transferId.gz")
    return try {
      handwritingModelTransfers[transferId] =
        HandwritingModelTransfer(language, file, byteCount, FileOutputStream(file, false))
      transferId
    } catch (_: Exception) {
      file.delete()
      "ERROR:تعذر إنشاء نسخة محلية من نموذج التعرف."
    }
  }

  @JavascriptInterface
  @Synchronized
  fun appendHandwritingModelTransferChunk(transferId: String, base64Chunk: String): Boolean {
    val transfer = handwritingModelTransfers[transferId] ?: return false
    return try {
      val bytes = Base64.decode(base64Chunk, Base64.DEFAULT)
      if (bytes.isEmpty() || transfer.writtenBytes + bytes.size > transfer.expectedBytes) {
        cancelHandwritingModelTransferInternal(transferId)
        return false
      }
      transfer.output.write(bytes)
      transfer.writtenBytes += bytes.size
      true
    } catch (_: Exception) {
      cancelHandwritingModelTransferInternal(transferId)
      false
    }
  }

  @JavascriptInterface
  @Synchronized
  fun finishHandwritingModelTransfer(transferId: String): Boolean {
    val transfer = handwritingModelTransfers.remove(transferId) ?: return false
    return try {
      transfer.output.close()
      if (transfer.writtenBytes != transfer.expectedBytes) return false
      transfer.file.inputStream().use {
        NativeHandwritingModelStore(activity.filesDir).installCompressed(transfer.language, it)
      }
    } catch (_: Exception) {
      false
    } finally {
      runCatching { transfer.output.close() }
      transfer.file.delete()
    }
  }

  @JavascriptInterface
  @Synchronized
  fun cancelHandwritingModelTransfer(transferId: String) {
    cancelHandwritingModelTransferInternal(transferId)
  }

  @JavascriptInterface
  fun recognizeHandwriting(requestId: String, base64Jpeg: String): Boolean {
    if (requestId.isBlank() || requestId.length > MAX_HANDWRITING_REQUEST_ID_LENGTH
      || base64Jpeg.length !in 1..MAX_HANDWRITING_IMAGE_BASE64_CHARS) return false
    val imageBytes = try {
      Base64.decode(base64Jpeg, Base64.DEFAULT)
    } catch (_: IllegalArgumentException) {
      return false
    }
    if (imageBytes.size > MAX_HANDWRITING_IMAGE_BYTES) return false
    cancelledHandwritingRequests.remove(requestId)
    return try {
      handwritingExecutor.execute {
        try {
          val result = NativeHandwritingRecognizer(activity.filesDir).recognizeJpeg(imageBytes)
          if (!cancelledHandwritingRequests.remove(requestId)) {
            (activity as? MainActivity)?.dispatchNativeHandwritingResult(
              requestId,
              result.text,
              result.confidence,
              null,
            )
          }
        } catch (error: Exception) {
          if (!cancelledHandwritingRequests.remove(requestId)) {
            (activity as? MainActivity)?.dispatchNativeHandwritingResult(
              requestId,
              "",
              null,
              error.message ?: "تعذر تشغيل التعرف المحلي.",
            )
          }
        }
      }
      true
    } catch (_: Exception) {
      false
    }
  }

  @JavascriptInterface
  fun cancelHandwritingRecognition(requestId: String) {
    if (requestId.isNotBlank() && requestId.length <= MAX_HANDWRITING_REQUEST_ID_LENGTH) {
      cancelledHandwritingRequests.add(requestId)
    }
  }

  @JavascriptInterface
  fun showNativeHandwritingReview(
    requestId: String,
    annotationKey: String,
    objectIdsJson: String,
    recognizedText: String,
  ): Boolean {
    if (requestId.isBlank() || requestId.length > MAX_HANDWRITING_REQUEST_ID_LENGTH
      || annotationKey.isBlank() || annotationKey.length > MAX_HANDWRITING_ANNOTATION_KEY_LENGTH
      || objectIdsJson.length !in 2..MAX_HANDWRITING_OBJECT_IDS_JSON_CHARS
      || recognizedText.length > MAX_HANDWRITING_TEXT_LENGTH
    ) return false
    val objectIds = try {
      JSONArray(objectIdsJson)
    } catch (_: Exception) {
      return false
    }
    if (objectIds.length() !in 1..MAX_HANDWRITING_OBJECT_IDS) return false
    val normalizedIds = JSONArray()
    val seenIds = mutableSetOf<String>()
    for (index in 0 until objectIds.length()) {
      val objectId = objectIds.optString(index)
      if (objectId.isBlank() || objectId.length > MAX_HANDWRITING_OBJECT_ID_LENGTH || !seenIds.add(objectId)) {
        return false
      }
      normalizedIds.put(objectId)
    }
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread {
      mainActivity.showNativeHandwritingReview(
        requestId,
        annotationKey,
        normalizedIds.toString(),
        recognizedText,
      )
    }
    return true
  }

  fun close() {
    synchronized(this) {
      handwritingModelTransfers.keys.toList().forEach(::cancelHandwritingModelTransferInternal)
      workspaceReferencePdfTransfers.keys.toList().forEach(::cancelWorkspaceReferencePdfTransferInternal)
      completedWorkspaceReferencePdfs.keys.toList().forEach(::deleteCompletedWorkspaceReferencePdfInternal)
    }
    handwritingExecutor.shutdownNow()
  }

  private data class WorkspaceDestination(
    val viewportId: String,
    val zIndex: Int,
    val leftCssPx: Float,
    val topCssPx: Float,
    val widthCssPx: Float,
    val heightCssPx: Float,
    val devicePixelRatio: Float,
    val sourceReferencePdfFile: File?,
  )

  private data class WorkspaceReferencePdfTransfer(
    val viewportId: String,
    val file: File,
    val expectedBytes: Long,
    val output: FileOutputStream,
    var writtenBytes: Long = 0,
  )

  private data class CompletedWorkspaceReferencePdf(
    val viewportId: String,
    val file: File,
  )

  private data class Transfer(
    val file: File,
    val expectedBytes: Long,
    val output: FileOutputStream,
    var writtenBytes: Long = 0,
    var annotationsFile: File? = null,
    var annotationsOutput: FileOutputStream? = null,
    var annotationsBytes: Long = 0,
  )

  private data class WorkspaceImageTransfer(
    val viewportId: String,
    val assetId: String,
    val file: File,
    val expectedBytes: Long,
    val output: FileOutputStream,
    var writtenBytes: Long = 0,
  )

  private val transfers = mutableMapOf<String, Transfer>()
  private val workspaceImageTransfers = mutableMapOf<String, WorkspaceImageTransfer>()
  private val workspaceReferencePdfTransfers = mutableMapOf<String, WorkspaceReferencePdfTransfer>()
  private val completedWorkspaceReferencePdfs = mutableMapOf<String, CompletedWorkspaceReferencePdf>()

  @JavascriptInterface
  @Synchronized
  fun beginWorkspaceReferencePdfTransfer(viewportId: String, byteCount: Long): String {
    if (viewportId.isBlank() || viewportId.length > 240 || viewportId.any(Char::isISOControl)) {
      return "ERROR:معرّف مساحة PDF غير صالح."
    }
    if (byteCount !in 1..MAX_PDF_BYTES) return "ERROR:حجم ملف المصدر أكبر من الحد المسموح."
    if (workspaceReferencePdfTransfers.size + completedWorkspaceReferencePdfs.size >= MAX_REFERENCE_PDF_TRANSFERS) {
      return "ERROR:يوجد عدد كبير من عمليات نقل ملفات المصدر."
    }
    val directory = File(activity.cacheDir, NATIVE_PDF_CACHE_DIR)
    if (!directory.exists() && !directory.mkdirs()) return "ERROR:تعذر تجهيز مساحة ملف المصدر."
    val reservedBytes = workspaceReferencePdfTransfers.values.sumOf { it.expectedBytes }
    if (directory.usableSpace < byteCount + reservedBytes + MIN_FREE_BYTES) {
      return "ERROR:المساحة المؤقتة المتاحة لا تكفي لنسخ ملف المصدر."
    }
    val transferId = UUID.randomUUID().toString()
    val file = File(directory, "$transferId-source.pdf")
    return try {
      workspaceReferencePdfTransfers[transferId] = WorkspaceReferencePdfTransfer(
        viewportId,
        file,
        byteCount,
        FileOutputStream(file, false),
      )
      transferId
    } catch (_: Exception) {
      file.delete()
      "ERROR:تعذر إنشاء نسخة مؤقتة من ملف المصدر."
    }
  }

  @JavascriptInterface
  @Synchronized
  fun appendWorkspaceReferencePdfChunk(transferId: String, base64Chunk: String): Boolean {
    val transfer = workspaceReferencePdfTransfers[transferId] ?: return false
    return try {
      val bytes = Base64.decode(base64Chunk, Base64.DEFAULT)
      if (bytes.isEmpty() || transfer.writtenBytes + bytes.size > transfer.expectedBytes) {
        cancelWorkspaceReferencePdfTransferInternal(transferId)
        return false
      }
      transfer.output.write(bytes)
      transfer.writtenBytes += bytes.size
      true
    } catch (_: Exception) {
      cancelWorkspaceReferencePdfTransferInternal(transferId)
      false
    }
  }

  /** Returns a one-use token consumed when its PDF viewport attaches. */
  @JavascriptInterface
  @Synchronized
  fun finishWorkspaceReferencePdfTransfer(transferId: String): String {
    val transfer = workspaceReferencePdfTransfers.remove(transferId)
      ?: return "ERROR:انتهت جلسة نقل ملف المصدر."
    return try {
      transfer.output.fd.sync()
      transfer.output.close()
      if (transfer.writtenBytes != transfer.expectedBytes || !hasPdfHeader(transfer.file)) {
        transfer.file.delete()
        return "ERROR:لم يكتمل نسخ ملف المصدر أو أنه ليس PDF صالحًا."
      }
      completedWorkspaceReferencePdfs[transferId] =
        CompletedWorkspaceReferencePdf(transfer.viewportId, transfer.file)
      transferId
    } catch (_: Exception) {
      runCatching { transfer.output.close() }
      transfer.file.delete()
      "ERROR:تعذر تجهيز ملف المصدر."
    }
  }

  @JavascriptInterface
  @Synchronized
  fun cancelWorkspaceReferencePdfTransfer(transferId: String) {
    cancelWorkspaceReferencePdfTransferInternal(transferId)
  }

  @JavascriptInterface
  @Synchronized
  fun deleteWorkspaceReferencePdf(transferId: String) {
    deleteCompletedWorkspaceReferencePdfInternal(transferId)
  }

  @JavascriptInterface
  @Synchronized
  fun beginTransfer(fileName: String, pageNumber: Int, byteCount: Long, docId: String, penStyleJson: String): String {
    if (pageNumber < 1) return "ERROR:رقم الصفحة غير صالح."
    if (docId.isBlank()) return "ERROR:معرّف الملف غير متاح لحفظ التعليقات."
    if (byteCount !in 1..MAX_PDF_BYTES) return "ERROR:حجم الملف أكبر من الحد المسموح للعارض الأصلي."
    if (runCatching { JSONObject(penStyleJson) }.isFailure) return "ERROR:إعداد القلم غير صالح."
    val directory = File(activity.cacheDir, NATIVE_PDF_CACHE_DIR)
    if (!directory.exists() && !directory.mkdirs()) return "ERROR:تعذر تجهيز مساحة العارض الأصلي."
    if (directory.usableSpace < byteCount + MIN_FREE_BYTES) {
      return "ERROR:المساحة المؤقتة المتاحة لا تكفي لنسخ ملف PDF."
    }

    val transferId = UUID.randomUUID().toString()
    val file = File(directory, "$transferId.pdf")
    return try {
      val output = FileOutputStream(file, false)
      transfers[transferId] = Transfer(file, byteCount, output)
      transferNames[transferId] = fileName.take(MAX_FILE_NAME_LENGTH)
      transferPages[transferId] = pageNumber
      transferDocIds[transferId] = docId.take(MAX_DOC_ID_LENGTH)
      transferPenStyles[transferId] = penStyleJson.take(MAX_PEN_STYLE_LENGTH)
      transferId
    } catch (_: Exception) {
      file.delete()
      "ERROR:تعذر إنشاء نسخة مؤقتة من PDF."
    }
  }

  @JavascriptInterface
  @Synchronized
  fun appendTransferChunk(transferId: String, base64Chunk: String): Boolean {
    val transfer = transfers[transferId] ?: return false
    return try {
      val bytes = Base64.decode(base64Chunk, Base64.DEFAULT)
      if (bytes.isEmpty() || transfer.writtenBytes + bytes.size > transfer.expectedBytes) {
        cancelInternal(transferId)
        return false
      }
      transfer.output.write(bytes)
      transfer.writtenBytes += bytes.size
      true
    } catch (_: Exception) {
      cancelInternal(transferId)
      false
    }
  }

  @JavascriptInterface
  @Synchronized
  fun beginAnnotationSnapshot(transferId: String): Boolean {
    val transfer = transfers[transferId] ?: return false
    if (transfer.annotationsOutput != null || transfer.annotationsFile != null) return false
    return try {
      val file = File(transfer.file.parentFile, "$transferId.annotations.jsonl")
      transfer.annotationsFile = file
      transfer.annotationsOutput = FileOutputStream(file, false)
      true
    } catch (_: Exception) {
      transfer.annotationsFile?.delete()
      transfer.annotationsFile = null
      false
    }
  }

  @JavascriptInterface
  @Synchronized
  fun appendAnnotationSnapshotChunk(transferId: String, base64Chunk: String): Boolean {
    val transfer = transfers[transferId] ?: return false
    val output = transfer.annotationsOutput ?: return false
    return try {
      val bytes = Base64.decode(base64Chunk, Base64.DEFAULT)
      if (bytes.isEmpty() || transfer.annotationsBytes + bytes.size > MAX_ANNOTATION_SNAPSHOT_BYTES ||
        (transfer.file.parentFile?.usableSpace ?: 0L) < bytes.size.toLong() + MIN_FREE_BYTES
      ) {
        cancelInternal(transferId)
        return false
      }
      output.write(bytes)
      transfer.annotationsBytes += bytes.size
      true
    } catch (_: Exception) {
      cancelInternal(transferId)
      false
    }
  }

  @JavascriptInterface
  @Synchronized
  fun finishAnnotationSnapshot(transferId: String): Boolean {
    val transfer = transfers[transferId] ?: return false
    val output = transfer.annotationsOutput ?: return false
    return try {
      output.fd.sync()
      output.close()
      transfer.annotationsOutput = null
      true
    } catch (_: Exception) {
      cancelInternal(transferId)
      false
    }
  }

  @JavascriptInterface
  @Synchronized
  fun finishTransfer(transferId: String): String = finishTransferInternal(transferId, null)

  @JavascriptInterface
  @Synchronized
  fun finishWorkspaceTransfer(
    transferId: String,
    viewportId: String,
    zIndex: Int,
    leftCssPx: Float,
    topCssPx: Float,
    widthCssPx: Float,
    heightCssPx: Float,
    devicePixelRatio: Float,
    sourceReferencePdfTransferId: String,
  ): String {
    if (viewportId.isBlank() || viewportId.length > 240 || zIndex !in -1_000..1_000
      || !leftCssPx.isFinite() || !topCssPx.isFinite()
      || !widthCssPx.isFinite() || !heightCssPx.isFinite()
      || !devicePixelRatio.isFinite()
    ) return "ERROR:موضع عارض PDF غير صالح."
    val sourceReference = if (sourceReferencePdfTransferId.isBlank()) {
      null
    } else {
      val transfer = completedWorkspaceReferencePdfs[sourceReferencePdfTransferId]
        ?: return "ERROR:انتهت جلسة نقل مرجع الصفحة."
      if (transfer.viewportId != viewportId) return "ERROR:مرجع الصفحة لا يطابق مساحة PDF."
      completedWorkspaceReferencePdfs.remove(sourceReferencePdfTransferId)
      transfer
    }
    val result = finishTransferInternal(
      transferId,
      WorkspaceDestination(
        viewportId,
        zIndex,
        leftCssPx,
        topCssPx,
        widthCssPx,
        heightCssPx,
        devicePixelRatio,
        sourceReference?.file,
      ),
    )
    if (result.startsWith("ERROR:")) sourceReference?.file?.delete()
    return result
  }

  private fun finishTransferInternal(transferId: String, destination: WorkspaceDestination?): String {
    val transfer = transfers.remove(transferId) ?: return "ERROR:انتهت جلسة نقل PDF."
    val fileName = transferNames.remove(transferId).orEmpty()
    val pageNumber = transferPages.remove(transferId) ?: 1
    val docId = transferDocIds.remove(transferId).orEmpty()
    val penStyleJson = transferPenStyles.remove(transferId).orEmpty()
    return try {
      transfer.output.close()
      val unfinishedAnnotationSnapshot = transfer.annotationsOutput != null
      transfer.annotationsOutput?.close()
      transfer.annotationsOutput = null
      if (unfinishedAnnotationSnapshot) {
        transfer.file.delete()
        transfer.annotationsFile?.delete()
        return "ERROR:لم يكتمل نقل التعليقات إلى العارض الأصلي."
      }
      if (transfer.writtenBytes != transfer.expectedBytes) {
        transfer.file.delete()
        transfer.annotationsFile?.delete()
        return "ERROR:لم يكتمل نسخ ملف PDF."
      }
      val header = ByteArray(minOf(1024L, transfer.file.length()).toInt())
      transfer.file.inputStream().use { it.read(header) }
      if (!String(header, Charsets.ISO_8859_1).contains("%PDF-")) {
        transfer.file.delete()
        transfer.annotationsFile?.delete()
        return "ERROR:الملف المختار ليس PDF صالحًا."
      }
      if (destination == null) {
        activity.runOnUiThread {
          val intent = Intent(activity, NativePdfReaderActivity::class.java)
              .putExtra(NativePdfReaderActivity.EXTRA_PDF_PATH, transfer.file.absolutePath)
              .putExtra(NativePdfReaderActivity.EXTRA_FILE_NAME, fileName)
              .putExtra(NativePdfReaderActivity.EXTRA_PAGE_NUMBER, pageNumber)
              .putExtra(NativePdfReaderActivity.EXTRA_DOC_ID, docId)
              .putExtra(NativePdfReaderActivity.EXTRA_PEN_STYLE_JSON, penStyleJson)
          transfer.annotationsFile?.let {
            intent.putExtra(NativePdfReaderActivity.EXTRA_ANNOTATIONS_PATH, it.absolutePath)
          }
          activity.startActivity(intent)
        }
      } else {
        val mainActivity = activity as? MainActivity
          ?: throw IllegalStateException("Native workspace overlay is available only in the main activity.")
        val latch = CountDownLatch(1)
        var attached = false
        activity.runOnUiThread {
          attached = mainActivity.attachNativePdfWorkspaceViewport(
            destination.viewportId,
            docId,
            transfer.file.absolutePath,
            transfer.annotationsFile?.absolutePath,
            pageNumber,
            penStyleJson,
            destination.zIndex,
            destination.leftCssPx,
            destination.topCssPx,
            destination.widthCssPx,
            destination.heightCssPx,
            destination.devicePixelRatio,
            destination.sourceReferencePdfFile?.absolutePath,
          )
          latch.countDown()
        }
        if (!latch.await(WORKSPACE_ATTACH_TIMEOUT_SECONDS, TimeUnit.SECONDS) || !attached) {
          transfer.file.delete()
          transfer.annotationsFile?.delete()
          destination.sourceReferencePdfFile?.delete()
          return "ERROR:تعذر تجهيز مساحة PDF داخل القارئ."
        }
      }
      "OK"
    } catch (_: Exception) {
      transfer.file.delete()
      transfer.annotationsFile?.delete()
      destination?.sourceReferencePdfFile?.delete()
      "ERROR:تعذر فتح الملف في العارض الأصلي."
    }
  }

  @JavascriptInterface
  @Synchronized
  fun cancelTransfer(transferId: String) {
    cancelInternal(transferId)
  }

  @JavascriptInterface
  @Synchronized
  fun getPendingAnnotationJournal(): String = runCatching {
    NativePdfAnnotationJournal.readPendingJson(activity)
  }.getOrElse { "ERROR:${it.message ?: "تعذر قراءة سجل التعليقات."}" }

  @JavascriptInterface
  @Synchronized
  fun acknowledgeAnnotationJournal(idsJson: String): Boolean = runCatching {
    NativePdfAnnotationJournal.acknowledge(activity, idsJson)
  }.getOrDefault(false)

  @JavascriptInterface
  fun updateWorkspaceBounds(
    viewportId: String,
    leftCssPx: Float,
    topCssPx: Float,
    widthCssPx: Float,
    heightCssPx: Float,
    devicePixelRatio: Float,
    visible: Boolean,
    zIndex: Int,
  ): Boolean {
    if (zIndex !in -1_000..1_000) return false
    if (!leftCssPx.isFinite() || !topCssPx.isFinite()
      || !widthCssPx.isFinite() || !heightCssPx.isFinite()
      || !devicePixelRatio.isFinite()
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread {
      mainActivity.updateNativePdfWorkspaceBounds(
        viewportId,
        leftCssPx,
        topCssPx,
        widthCssPx,
        heightCssPx,
        devicePixelRatio,
        visible,
        zIndex,
      )
    }
    return true
  }

  @JavascriptInterface
  fun setWorkspaceTool(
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
    if (!width.isFinite() || !opacity.isFinite() || opacity !in 0f..1f
      || eraserSensitivity !in 0..200 || pressureSensitivity !in 0..200 || shapeStyleJson.length > 4_096
      || brushPresetId.length > 100 || smoothing !in 0..100
      || stabilizer !in setOf("low", "medium", "high")
      || speedPreset !in setOf("fast", "balanced", "precise")
      || smartShapeHoldDelayMs !in 0..2000
      || smartShapeSensitivity !in setOf("conservative", "balanced", "sensitive")
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread {
      mainActivity.setNativePdfWorkspaceTool(
        viewportId, tool, temporarySelection, color, width, brush, eraserMode, eraserSensitivity,
        eraserOnlyHighlighter, eraserPressureEnabled, opacity, pressureModeEnabled,
        pressureSensitivity, shapeStyleJson, highlightBehindInk, zoomEnabled,
        brushPresetId, smoothing, stabilizer, speedPreset, lowLatency, handwritingEnhancement,
        smartShapesEnabled, smartShapeHoldDelayMs, smartShapeSensitivity,
      )
    }
    return true
  }

  @JavascriptInterface
  fun goToWorkspacePage(viewportId: String, pageNumber: Int): Boolean {
    if (pageNumber < 1) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread { mainActivity.goToNativePdfWorkspacePage(viewportId, pageNumber) }
    return true
  }

  @JavascriptInterface
  fun zoomWorkspace(viewportId: String, factor: Float): Boolean {
    if (!factor.isFinite()) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread { mainActivity.zoomNativePdfWorkspace(viewportId, factor) }
    return true
  }

  @JavascriptInterface
  fun setWorkspaceFitMode(viewportId: String, mode: String, referencePage: Int): Boolean {
    if (mode !in setOf("width", "page", "fill", "stretch", "custom") || referencePage < 1) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread { mainActivity.setNativePdfWorkspaceFitMode(viewportId, mode, referencePage) }
    return true
  }

  @JavascriptInterface
  fun setWorkspaceBookMode(viewportId: String, enabled: Boolean): Boolean {
    if (viewportId.isBlank() || viewportId.length > 240) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread { mainActivity.setNativePdfWorkspaceBookMode(viewportId, enabled) }
    return true
  }

  @JavascriptInterface
  fun setWorkspacePageRotations(viewportId: String, rotationJson: String): Boolean {
    if (viewportId.isBlank() || viewportId.length > 240 || rotationJson.length > 32_768) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread { mainActivity.setNativePdfWorkspacePageRotations(viewportId, rotationJson) }
    return true
  }

  @JavascriptInterface
  fun setWorkspaceGeometryGuide(
    viewportId: String,
    guideJson: String,
    inputMode: String,
    allowTouch: Boolean,
  ): Boolean {
    if (viewportId.isBlank() || viewportId.length > 240 || guideJson.length > 8_192
      || inputMode !in setOf("write", "scroll")
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread {
      mainActivity.setNativePdfWorkspaceGeometryGuide(viewportId, guideJson, inputMode, allowTouch)
    }
    return true
  }

  @JavascriptInterface
  fun setWorkspacePageSelection(
    viewportId: String,
    mode: String,
    shape: String,
    allowTouch: Boolean,
  ): Boolean {
    if (viewportId.isBlank() || viewportId.length > 240
      || mode !in setOf("none", "teacher-crop", "teacher-cover", "translator-text", "translator-ocr")
      || shape !in setOf("rectangle", "freehand")
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread {
      mainActivity.setNativePdfWorkspacePageSelection(viewportId, mode, shape, allowTouch)
    }
    return true
  }

  @JavascriptInterface
  fun extractWorkspaceTextRegion(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean {
    if (viewportId.isBlank() || viewportId.length > 240 || requestId <= 0 || pageNumber < 1
      || pointsJson.length > 40_000 || pageWidth !in 1..20_000 || pageHeight !in 1..20_000
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    val latch = CountDownLatch(1)
    var accepted = false
    activity.runOnUiThread {
      accepted = mainActivity.extractNativePdfWorkspaceTextRegion(
        viewportId,
        requestId,
        pageNumber,
        pointsJson,
        pageWidth,
        pageHeight,
      )
      latch.countDown()
    }
    return runCatching { latch.await(WORKSPACE_ATTACH_TIMEOUT_SECONDS, TimeUnit.SECONDS) && accepted }
      .getOrDefault(false)
  }

  @JavascriptInterface
  fun renderWorkspaceTextRegionForOcr(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean {
    if (viewportId.isBlank() || viewportId.length > 240 || requestId <= 0 || pageNumber < 1
      || pointsJson.length > 40_000 || pageWidth !in 1..20_000 || pageHeight !in 1..20_000
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    val latch = CountDownLatch(1)
    var accepted = false
    activity.runOnUiThread {
      accepted = mainActivity.renderNativePdfWorkspaceTextRegionForOcr(
        viewportId,
        requestId,
        pageNumber,
        pointsJson,
        pageWidth,
        pageHeight,
      )
      latch.countDown()
    }
    return runCatching { latch.await(WORKSPACE_ATTACH_TIMEOUT_SECONDS, TimeUnit.SECONDS) && accepted }
      .getOrDefault(false)
  }

  @JavascriptInterface
  fun renderWorkspaceTeacherCrop(
    viewportId: String,
    requestId: Int,
    pageNumber: Int,
    pointsJson: String,
    pageWidth: Int,
    pageHeight: Int,
  ): Boolean {
    if (viewportId.isBlank() || viewportId.length > 240 || requestId <= 0 || pageNumber < 1
      || pointsJson.length > 40_000 || pageWidth !in 1..20_000 || pageHeight !in 1..20_000
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    val latch = CountDownLatch(1)
    var accepted = false
    activity.runOnUiThread {
      accepted = mainActivity.renderNativePdfWorkspaceTeacherCrop(
        viewportId,
        requestId,
        pageNumber,
        pointsJson,
        pageWidth,
        pageHeight,
      )
      latch.countDown()
    }
    return runCatching { latch.await(WORKSPACE_ATTACH_TIMEOUT_SECONDS, TimeUnit.SECONDS) && accepted }
      .getOrDefault(false)
  }

  @JavascriptInterface
  fun scrollWorkspaceToAnchor(viewportId: String, pageNumber: Int, offset: Float): Boolean {
    if (pageNumber < 1 || !offset.isFinite() || offset !in 0f..1f) return false
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread { mainActivity.scrollNativePdfWorkspaceToAnchor(viewportId, pageNumber, offset) }
    return true
  }

  @JavascriptInterface
  fun undoWorkspace(viewportId: String): Boolean {
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread { mainActivity.undoNativePdfWorkspace(viewportId) }
    return true
  }

  @JavascriptInterface
  fun redoWorkspace(viewportId: String): Boolean {
    val mainActivity = activity as? MainActivity ?: return false
    activity.runOnUiThread { mainActivity.redoNativePdfWorkspace(viewportId) }
    return true
  }

  @JavascriptInterface
  fun updateWorkspacePageAnnotations(viewportId: String, pageNumber: Int, annotationsJson: String): Boolean {
    if (pageNumber < 1 || annotationsJson.length > MAX_PAGE_ANNOTATIONS_CHARS) return false
    val mainActivity = activity as? MainActivity ?: return false
    val latch = CountDownLatch(1)
    var updated = false
    activity.runOnUiThread {
      updated = mainActivity.replaceNativePdfWorkspacePageAnnotations(viewportId, pageNumber, annotationsJson)
      latch.countDown()
    }
    return try {
      latch.await(WORKSPACE_ANNOTATION_UPDATE_TIMEOUT_SECONDS, TimeUnit.SECONDS) && updated
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
      false
    }
  }

  @JavascriptInterface
  fun setWorkspaceMiniWhiteboards(viewportId: String, serialized: String): Boolean {
    if (serialized.length > MAX_MINI_WHITEBOARD_JSON_CHARS) return false
    val mainActivity = activity as? MainActivity ?: return false
    val latch = CountDownLatch(1)
    var accepted = false
    activity.runOnUiThread {
      accepted = mainActivity.setNativePdfWorkspaceMiniWhiteboards(viewportId, serialized)
      latch.countDown()
    }
    return try {
      latch.await(WORKSPACE_ANNOTATION_UPDATE_TIMEOUT_SECONDS, TimeUnit.SECONDS) && accepted
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
      false
    }
  }

  @JavascriptInterface
  fun setWorkspaceMiniWhiteboardPlacementMode(viewportId: String, active: Boolean): Boolean {
    val mainActivity = activity as? MainActivity ?: return false
    val latch = CountDownLatch(1)
    var accepted = false
    activity.runOnUiThread {
      accepted = mainActivity.setNativePdfWorkspaceMiniWhiteboardPlacementMode(viewportId, active)
      latch.countDown()
    }
    return try {
      latch.await(WORKSPACE_ANNOTATION_UPDATE_TIMEOUT_SECONDS, TimeUnit.SECONDS) && accepted
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
      false
    }
  }

  @JavascriptInterface
  fun updateWorkspaceMiniWhiteboardAnnotations(
    viewportId: String,
    extensionId: String,
    annotationsJson: String,
  ): Boolean {
    if (extensionId.isBlank() || extensionId.length > MAX_MINI_WHITEBOARD_ID_LENGTH
      || annotationsJson.length > MAX_PAGE_ANNOTATIONS_CHARS
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    val latch = CountDownLatch(1)
    var accepted = false
    activity.runOnUiThread {
      accepted = mainActivity.replaceNativePdfWorkspaceMiniWhiteboardAnnotations(
        viewportId,
        extensionId,
        annotationsJson,
      )
      latch.countDown()
    }
    return try {
      latch.await(WORKSPACE_ANNOTATION_UPDATE_TIMEOUT_SECONDS, TimeUnit.SECONDS) && accepted
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
      false
    }
  }

  @JavascriptInterface
  @Synchronized
  fun beginWorkspaceImageTransfer(viewportId: String, assetId: String, byteCount: Long): String {
    if (viewportId.isBlank() || viewportId.length > 240 || assetId.isBlank() || assetId.length > 240 ||
      viewportId.any(Char::isISOControl) || assetId.any(Char::isISOControl)
    ) return "ERROR:معرف الصورة أو مساحة العمل غير صالح."
    if (byteCount !in 1..MAX_WORKSPACE_IMAGE_BYTES) return "ERROR:حجم صورة التعليق يتجاوز الحد المسموح."
    if (workspaceImageTransfers.size >= MAX_PENDING_WORKSPACE_IMAGE_TRANSFERS) return "ERROR:هناك نقل صورة آخر قيد التنفيذ."
    val directory = File(activity.cacheDir, NATIVE_PDF_CACHE_DIR)
    if (!directory.exists() && !directory.mkdirs()) return "ERROR:تعذر تجهيز مساحة صورة التعليق."
    val reservedBytes = workspaceImageTransfers.values.sumOf { it.expectedBytes }
    if (directory.usableSpace < byteCount + reservedBytes + MIN_FREE_BYTES) {
      return "ERROR:المساحة المؤقتة لا تكفي لصورة التعليق."
    }
    val transferId = UUID.randomUUID().toString()
    val file = File(directory, "$transferId.image")
    return try {
      workspaceImageTransfers[transferId] = WorkspaceImageTransfer(
        viewportId, assetId, file, byteCount, FileOutputStream(file, false),
      )
      transferId
    } catch (_: Exception) {
      file.delete()
      "ERROR:تعذر إنشاء ملف صورة مؤقت."
    }
  }

  @JavascriptInterface
  @Synchronized
  fun appendWorkspaceImageChunk(transferId: String, base64Chunk: String): Boolean {
    val transfer = workspaceImageTransfers[transferId] ?: return false
    return try {
      if (base64Chunk.length > MAX_WORKSPACE_IMAGE_CHUNK_CHARS) {
        cancelWorkspaceImageTransferInternal(transferId)
        return false
      }
      val bytes = Base64.decode(base64Chunk, Base64.DEFAULT)
      if (bytes.isEmpty() || transfer.writtenBytes + bytes.size > transfer.expectedBytes) {
        cancelWorkspaceImageTransferInternal(transferId)
        return false
      }
      transfer.output.write(bytes)
      transfer.writtenBytes += bytes.size
      true
    } catch (_: Exception) {
      cancelWorkspaceImageTransferInternal(transferId)
      false
    }
  }

  @JavascriptInterface
  @Synchronized
  fun finishWorkspaceImageTransfer(transferId: String, viewportId: String, assetId: String): Boolean {
    val transfer = workspaceImageTransfers.remove(transferId) ?: return false
    if (transfer.viewportId != viewportId || transfer.assetId != assetId ||
      transfer.writtenBytes != transfer.expectedBytes
    ) {
      runCatching { transfer.output.close() }
      transfer.file.delete()
      return false
    }
    try {
      transfer.output.fd.sync()
      transfer.output.close()
    } catch (_: Exception) {
      transfer.file.delete()
      return false
    }
    val mainActivity = activity as? MainActivity
    if (mainActivity == null) {
      transfer.file.delete()
      return false
    }
    val latch = CountDownLatch(1)
    var cached = false
    activity.runOnUiThread {
      cached = mainActivity.cacheNativePdfWorkspaceAnnotationImage(viewportId, assetId, transfer.file.absolutePath)
      latch.countDown()
    }
    val completed = try {
      latch.await(WORKSPACE_IMAGE_CACHE_TIMEOUT_SECONDS, TimeUnit.SECONDS) && cached
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
      false
    }
    if (!completed) transfer.file.delete()
    return completed
  }

  @JavascriptInterface
  @Synchronized
  fun cancelWorkspaceImageTransfer(transferId: String) {
    cancelWorkspaceImageTransferInternal(transferId)
  }

  @JavascriptInterface
  fun closeWorkspaceViewport(viewportId: String) {
    val mainActivity = activity as? MainActivity ?: return
    activity.runOnUiThread { mainActivity.closeNativePdfWorkspaceViewport(viewportId) }
  }

  @JavascriptInterface
  fun showWorkspacePdfExportDialog(
    viewportId: String,
    currentPage: Int,
    pageCount: Int,
    title: String,
    highlightBehindInk: Boolean,
  ): Boolean {
    if (viewportId.isBlank() || viewportId.length > MAX_VIEWPORT_ID_LENGTH
      || currentPage <= 0 || pageCount !in 1..MAX_DOCUMENT_PAGES || currentPage > pageCount
      || title.length > MAX_EXPORT_TITLE_LENGTH
    ) return false
    val mainActivity = activity as? MainActivity ?: return false
    val latch = CountDownLatch(1)
    var shown = false
    activity.runOnUiThread {
      shown = mainActivity.showNativePdfWorkspaceExportDialog(
        viewportId,
        currentPage,
        pageCount,
        title,
        highlightBehindInk,
      )
      latch.countDown()
    }
    return try {
      latch.await(3, TimeUnit.SECONDS) && shown
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
      false
    }
  }

  @JavascriptInterface
  fun getNativeReaderPreference(): String = activity
    .getSharedPreferences(NativePdfReaderActivity.READER_PREFERENCES, Activity.MODE_PRIVATE)
    .getString(NativePdfReaderActivity.READER_PREFERENCE_KEY, "native")
    ?.takeIf { it == "native" || it == "legacy" } ?: "native"

  @JavascriptInterface
  fun setNativeReaderPreference(preference: String): Boolean {
    if (preference != "native" && preference != "legacy") return false
    return activity.getSharedPreferences(NativePdfReaderActivity.READER_PREFERENCES, Activity.MODE_PRIVATE)
      .edit()
      .putString(NativePdfReaderActivity.READER_PREFERENCE_KEY, preference)
      .commit()
  }

  private fun cancelInternal(transferId: String) {
    val transfer = transfers.remove(transferId) ?: return
    transferNames.remove(transferId)
    transferPages.remove(transferId)
    transferDocIds.remove(transferId)
    transferPenStyles.remove(transferId)
    runCatching { transfer.output.close() }
    runCatching { transfer.annotationsOutput?.close() }
    transfer.file.delete()
    transfer.annotationsFile?.delete()
  }

  private fun cancelWorkspaceImageTransferInternal(transferId: String) {
    val transfer = workspaceImageTransfers.remove(transferId) ?: return
    runCatching { transfer.output.close() }
    transfer.file.delete()
  }

  private fun cancelHandwritingModelTransferInternal(transferId: String) {
    val transfer = handwritingModelTransfers.remove(transferId) ?: return
    runCatching { transfer.output.close() }
    transfer.file.delete()
  }

  private fun cancelWorkspaceReferencePdfTransferInternal(transferId: String) {
    val transfer = workspaceReferencePdfTransfers.remove(transferId) ?: return
    runCatching { transfer.output.close() }
    transfer.file.delete()
  }

  private fun deleteCompletedWorkspaceReferencePdfInternal(transferId: String) {
    val transfer = completedWorkspaceReferencePdfs.remove(transferId) ?: return
    transfer.file.delete()
  }

  private fun hasPdfHeader(file: File): Boolean = runCatching {
    val header = ByteArray(minOf(1024L, file.length()).toInt())
    file.inputStream().use { it.read(header) }
    String(header, Charsets.ISO_8859_1).contains("%PDF-")
  }.getOrDefault(false)

  private val transferNames = mutableMapOf<String, String>()
  private val transferPages = mutableMapOf<String, Int>()
  private val transferDocIds = mutableMapOf<String, String>()
  private val transferPenStyles = mutableMapOf<String, String>()

  private companion object {
    const val MAX_EXPORT_TITLE_LENGTH = 160
    const val MAX_DOCUMENT_PAGES = 100_000
    const val MAX_VIEWPORT_ID_LENGTH = 240
    const val NATIVE_PDF_CACHE_DIR = "native-pdf-experiment"
    const val NATIVE_HANDWRITING_MODEL_CACHE_DIR = "native-handwriting-models"
    const val WORKSPACE_ATTACH_TIMEOUT_SECONDS = 5L
    const val WORKSPACE_ANNOTATION_UPDATE_TIMEOUT_SECONDS = 3L
    const val WORKSPACE_IMAGE_CACHE_TIMEOUT_SECONDS = 3L
    const val MAX_PDF_BYTES = 1024L * 1024L * 1024L
    const val MAX_REFERENCE_PDF_TRANSFERS = 2
    const val MAX_ANNOTATION_SNAPSHOT_BYTES = 128L * 1024L * 1024L
    const val MAX_WORKSPACE_IMAGE_BYTES = 30L * 1024L * 1024L
    const val MAX_PENDING_WORKSPACE_IMAGE_TRANSFERS = 4
    const val MAX_WORKSPACE_IMAGE_CHUNK_CHARS = 360_000
    const val MIN_FREE_BYTES = 32L * 1024L * 1024L
    const val MAX_FILE_NAME_LENGTH = 160
    const val MAX_DOC_ID_LENGTH = 512
    const val MAX_PEN_STYLE_LENGTH = 3 * 1024 * 1024
    const val MAX_PAGE_ANNOTATIONS_CHARS = 8 * 1024 * 1024
    const val MAX_MINI_WHITEBOARD_JSON_CHARS = 8 * 1024 * 1024
    const val MAX_MINI_WHITEBOARD_ID_LENGTH = 120
    const val MAX_HANDWRITING_MODEL_COMPRESSED_BYTES = 10L * 1024L * 1024L
    const val MAX_HANDWRITING_MODEL_TRANSFERS = 2
    const val MAX_HANDWRITING_REQUEST_ID_LENGTH = 128
    const val MAX_HANDWRITING_IMAGE_BASE64_CHARS = 12 * 1024 * 1024
    const val MAX_HANDWRITING_IMAGE_BYTES = 8 * 1024 * 1024
    const val MAX_HANDWRITING_ANNOTATION_KEY_LENGTH = 512
    const val MAX_HANDWRITING_OBJECT_IDS_JSON_CHARS = 120 * 1024
    const val MAX_HANDWRITING_OBJECT_IDS = 500
    const val MAX_HANDWRITING_OBJECT_ID_LENGTH = 240
    const val MAX_HANDWRITING_TEXT_LENGTH = 20_000
  }
}
