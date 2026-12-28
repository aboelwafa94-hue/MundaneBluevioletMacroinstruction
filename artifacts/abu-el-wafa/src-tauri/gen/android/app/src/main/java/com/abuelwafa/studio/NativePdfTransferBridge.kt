package com.abuelwafa.studio

import android.app.Activity
import android.content.Intent
import android.util.Base64
import android.webkit.JavascriptInterface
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
  )

  private val transfers = mutableMapOf<String, Transfer>()

  @JavascriptInterface
  @Synchronized
  fun beginTransfer(fileName: String, pageNumber: Int, byteCount: Long): String {
    if (pageNumber < 1) return "ERROR:رقم الصفحة غير صالح."
    if (byteCount !in 1..MAX_PDF_BYTES) return "ERROR:حجم الملف خارج حد تجربة العارض الأصلي."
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
  fun finishTransfer(transferId: String): String {
    val transfer = transfers.remove(transferId) ?: return "ERROR:انتهت جلسة نقل PDF."
    val fileName = transferNames.remove(transferId).orEmpty()
    val pageNumber = transferPages.remove(transferId) ?: 1
    return try {
      transfer.output.close()
      if (transfer.writtenBytes != transfer.expectedBytes) {
        transfer.file.delete()
        return "ERROR:لم يكتمل نسخ ملف PDF."
      }
      val header = ByteArray(minOf(1024L, transfer.file.length()).toInt())
      transfer.file.inputStream().use { it.read(header) }
      if (!String(header, Charsets.ISO_8859_1).contains("%PDF-")) {
        transfer.file.delete()
        return "ERROR:الملف المختار ليس PDF صالحًا."
      }
      activity.runOnUiThread {
        activity.startActivity(
          Intent(activity, NativePdfReaderActivity::class.java)
            .putExtra(NativePdfReaderActivity.EXTRA_PDF_PATH, transfer.file.absolutePath)
            .putExtra(NativePdfReaderActivity.EXTRA_FILE_NAME, fileName)
            .putExtra(NativePdfReaderActivity.EXTRA_PAGE_NUMBER, pageNumber),
        )
      }
      "OK"
    } catch (_: Exception) {
      transfer.file.delete()
      "ERROR:تعذر فتح الملف في العارض الأصلي."
    }
  }

  @JavascriptInterface
  @Synchronized
  fun cancelTransfer(transferId: String) {
    cancelInternal(transferId)
  }

  private fun cancelInternal(transferId: String) {
    val transfer = transfers.remove(transferId) ?: return
    transferNames.remove(transferId)
    transferPages.remove(transferId)
    runCatching { transfer.output.close() }
    transfer.file.delete()
  }

  private val transferNames = mutableMapOf<String, String>()
  private val transferPages = mutableMapOf<String, Int>()

  private companion object {
    const val NATIVE_PDF_CACHE_DIR = "native-pdf-experiment"
    const val MAX_PDF_BYTES = 1024L * 1024L * 1024L
    const val MIN_FREE_BYTES = 32L * 1024L * 1024L
    const val MAX_FILE_NAME_LENGTH = 160
  }
}
