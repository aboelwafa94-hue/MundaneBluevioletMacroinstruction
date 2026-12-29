package com.abuelwafa.studio

import android.app.Activity
import android.content.Intent
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

/** Streams one local IndexedDB PDF into private cache before opening the isolated native experiment. */
class NativePdfTransferBridge(private val activity: Activity) {
  private data class Transfer(
    val file: File,
    val expectedBytes: Long,
    val output: FileOutputStream,
    var writtenBytes: Long = 0,
    var annotationsFile: File? = null,
    var annotationsOutput: FileOutputStream? = null,
    var annotationsBytes: Long = 0,
  )

  private val transfers = mutableMapOf<String, Transfer>()

  @JavascriptInterface
  @Synchronized
  fun beginTransfer(fileName: String, pageNumber: Int, byteCount: Long, docId: String, penStyleJson: String): String {
    if (pageNumber < 1) return "ERROR:رقم الصفحة غير صالح."
    if (docId.isBlank()) return "ERROR:معرّف الملف غير متاح لحفظ التعليقات."
    if (byteCount !in 1..MAX_PDF_BYTES) return "ERROR:حجم الملف خارج حد تجربة العارض الأصلي."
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
  fun finishTransfer(transferId: String): String {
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
      "OK"
    } catch (_: Exception) {
      transfer.file.delete()
      transfer.annotationsFile?.delete()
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

  private val transferNames = mutableMapOf<String, String>()
  private val transferPages = mutableMapOf<String, Int>()
  private val transferDocIds = mutableMapOf<String, String>()
  private val transferPenStyles = mutableMapOf<String, String>()

  private companion object {
    const val NATIVE_PDF_CACHE_DIR = "native-pdf-experiment"
    const val MAX_PDF_BYTES = 1024L * 1024L * 1024L
    const val MAX_ANNOTATION_SNAPSHOT_BYTES = 128L * 1024L * 1024L
    const val MIN_FREE_BYTES = 32L * 1024L * 1024L
    const val MAX_FILE_NAME_LENGTH = 160
    const val MAX_DOC_ID_LENGTH = 512
    const val MAX_PEN_STYLE_LENGTH = 8 * 1024
  }
}
