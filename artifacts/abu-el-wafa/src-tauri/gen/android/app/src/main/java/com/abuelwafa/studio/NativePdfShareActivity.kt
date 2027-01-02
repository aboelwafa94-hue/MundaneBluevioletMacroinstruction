package com.abuelwafa.studio

import android.app.Activity
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/** Copies a shared content URI into app-private storage, then opens it in the native reader. */
class NativePdfShareActivity : Activity() {
  private val worker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfShareImport").apply { isDaemon = true }
  }
  @Volatile private var destroyed = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.statusBarColor = android.graphics.Color.rgb(11, 18, 31)
    window.navigationBarColor = android.graphics.Color.rgb(11, 18, 31)
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(24), dp(18), dp(24), dp(18))
      setBackgroundColor(android.graphics.Color.rgb(11, 18, 31))
    }
    root.addView(ProgressBar(this))
    val statusLabel = TextView(this).apply {
      text = "جارٍ فتح PDF في العارض الأصلي…"
      setTextColor(android.graphics.Color.WHITE)
      textSize = 16f
      gravity = Gravity.CENTER
      setPadding(0, dp(16), 0, 0)
    }
    root.addView(statusLabel, LinearLayout.LayoutParams(-1, ViewGroup.LayoutParams.WRAP_CONTENT))
    setContentView(root)

    val uri = sharedPdfUri(intent)
    if (!supportsOpenAction(intent.action) || uri == null) {
      fail("لم يصل ملف PDF صالح من التطبيق.")
      return
    }
    worker.execute {
      val result = runCatching { prepareSession(uri) }
      runOnUiThread {
        if (destroyed || isFinishing) return@runOnUiThread
        result.fold(
          onSuccess = { session ->
            startActivity(
              Intent(this, NativePdfReaderActivity::class.java)
                .putExtra(NativePdfReaderActivity.EXTRA_PDF_PATH, session.pdf.absolutePath)
                .putExtra(NativePdfReaderActivity.EXTRA_FILE_NAME, session.displayName)
                .putExtra(NativePdfReaderActivity.EXTRA_PAGE_NUMBER, 1)
                .putExtra(NativePdfReaderActivity.EXTRA_DOC_ID, "android-share-${session.id}")
                .putExtra(NativePdfReaderActivity.EXTRA_ANNOTATIONS_PATH, session.snapshot.absolutePath)
                .putExtra(NativePdfReaderActivity.EXTRA_SHARED_SESSION, true)
                .putExtra(NativePdfReaderActivity.EXTRA_SHARED_JOURNAL_PATH, session.journal.absolutePath),
            )
            finish()
          },
          onFailure = { error ->
            fail(error.message ?: "تعذر فتح ملف PDF.")
          },
        )
      }
    }
  }

  private data class PreparedSession(
    val id: String,
    val pdf: File,
    val snapshot: File,
    val journal: File,
    val displayName: String,
  )

  private fun prepareSession(uri: Uri): PreparedSession {
    val sessionsRoot = File(filesDir, "native-shared-pdf")
    check(sessionsRoot.exists() || sessionsRoot.mkdirs()) { "تعذر تجهيز مساحة ملف المشاركة." }
    val temporary = File(sessionsRoot, "incoming-${UUID.randomUUID()}.part")
    var success = false
    try {
      val digest = MessageDigest.getInstance("SHA-256")
      var totalBytes = 0L
      val availableBeforeCopy = sessionsRoot.usableSpace
      val storedPdfBytesBeforeCopy = sessionsRoot.listFiles()
        ?.filter { it.isDirectory }
        ?.sumOf { File(it, "document.pdf").takeIf { pdf -> pdf.isFile }?.length() ?: 0L }
        ?: 0L
      contentResolver.openInputStream(uri)?.use { input ->
        FileOutputStream(temporary, false).use { output ->
          val buffer = ByteArray(COPY_BUFFER_BYTES)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            if (count == 0) continue
            totalBytes += count
            require(totalBytes <= MAX_SHARED_PDF_BYTES) { "ملف PDF أكبر من الحد المسموح للمشاركة." }
            require(temporary.length() + count <= availableBeforeCopy) {
              "المساحة المتاحة لا تكفي لنسخ ملف PDF."
            }
            digest.update(buffer, 0, count)
            output.write(buffer, 0, count)
          }
          output.fd.sync()
        }
      } ?: error("تعذر قراءة ملف PDF الذي تمت مشاركته.")

      require(totalBytes >= PDF_HEADER.size) { "الملف الذي تمت مشاركته فارغ أو غير مكتمل." }
      val header = ByteArray(minOf(1024L, totalBytes).toInt())
      FileInputStream(temporary).use { input ->
        val read = input.read(header)
        require(read > 0 && containsPdfHeader(header, read)) { "الملف المشارك ليس PDF صالحًا." }
      }

      val sourceDigest = digest.digest().joinToString("") { "%02x".format(it) }
      val sessionId = NativePdfExternalSessionStore.sessionId(uri.toString(), sourceDigest)
      val directory = File(sessionsRoot, sessionId)
      check(directory.exists() || directory.mkdirs()) { "تعذر إنشاء جلسة PDF المحلية." }
      val pdf = File(directory, "document.pdf")
      if (pdf.isFile) {
        temporary.delete()
      } else {
        require(storedPdfBytesBeforeCopy + totalBytes <= MAX_SHARED_SESSION_STORAGE_BYTES) {
          "وصل تخزين ملفات المشاركة إلى الحد المحلي. احذف بعض بيانات التطبيق ثم أعد المحاولة."
        }
        check(temporary.renameTo(pdf)) { "تعذر حفظ نسخة PDF المحلية." }
      }
      val snapshot = File(directory, "annotations.jsonl")
      val journal = File(directory, "annotation-operations.jsonl")
      if (!snapshot.exists()) snapshot.createNewFile()
      if (!journal.exists()) journal.createNewFile()
      NativePdfExternalSessionStore.compact(snapshot, journal)
      success = true
      return PreparedSession(sessionId, pdf, snapshot, journal, displayName(uri))
    } finally {
      if (!success) temporary.delete()
    }
  }

  private fun sharedPdfUri(source: Intent): Uri? {
    val streamUri = if (Build.VERSION.SDK_INT >= 33) {
      source.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      @Suppress("DEPRECATION")
      source.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
    }
    return streamUri
      ?: source.clipData?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.uri
      ?: source.data
  }

  private fun displayName(uri: Uri): String {
    var cursor: Cursor? = null
    return try {
      cursor = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
      val queriedName = if (cursor?.moveToFirst() == true) {
        val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        if (index >= 0) cursor.getString(index).orEmpty() else ""
      } else {
        ""
      }
      queriedName.ifBlank { uri.lastPathSegment.orEmpty() }
        .replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001F]"), "_")
        .take(120)
        .ifBlank { "shared-document.pdf" }
    } catch (_: Exception) {
      uri.lastPathSegment?.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001F]"), "_")
        ?.take(120)
        ?.ifBlank { "shared-document.pdf" } ?: "shared-document.pdf"
    } finally {
      cursor?.close()
    }
  }

  private fun containsPdfHeader(bytes: ByteArray, length: Int): Boolean {
    if (length < PDF_HEADER.size) return false
    for (offset in 0..length - PDF_HEADER.size) {
      var matches = true
      for (index in PDF_HEADER.indices) {
        if (bytes[offset + index] != PDF_HEADER[index]) {
          matches = false
          break
        }
      }
      if (matches) return true
    }
    return false
  }

  private fun fail(message: String) {
    if (destroyed || isFinishing) return
    Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    finish()
  }

  private fun dp(value: Int): Int =
    (value * resources.displayMetrics.density).toInt()

  override fun onDestroy() {
    destroyed = true
    worker.shutdownNow()
    super.onDestroy()
  }

  companion object {
    internal fun supportsOpenAction(action: String?): Boolean =
      action == Intent.ACTION_SEND || action == Intent.ACTION_VIEW

    private const val COPY_BUFFER_BYTES = 64 * 1024
    private const val MAX_SHARED_PDF_BYTES = 2L * 1024L * 1024L * 1024L
    private const val MAX_SHARED_SESSION_STORAGE_BYTES = 4L * 1024L * 1024L * 1024L
    private val PDF_HEADER = "%PDF-".toByteArray(Charsets.US_ASCII)
  }
}
