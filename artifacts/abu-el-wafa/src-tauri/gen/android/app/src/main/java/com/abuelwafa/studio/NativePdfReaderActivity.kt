package com.abuelwafa.studio

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.LinkedHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/** Isolated stage-one viewer. The existing WebView reader remains underneath and unchanged. */
class NativePdfReaderActivity : Activity() {
  private var reader: NativePdfReaderView? = null
  private lateinit var pageLabel: TextView
  private lateinit var titleLabel: TextView
  private val journalWorker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfAnnotations").apply { isDaemon = true }
  }
  private val pendingJournalLock = Any()
  private val pendingJournalStrokes = LinkedHashMap<String, Pair<Int, JSONObject>>()

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.statusBarColor = Color.rgb(11, 18, 31)
    window.navigationBarColor = Color.rgb(11, 18, 31)
    window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING)

    val file = File(intent.getStringExtra(EXTRA_PDF_PATH).orEmpty())
    if (!file.isFile || !file.canRead()) {
      Toast.makeText(this, "تعذر الوصول إلى نسخة PDF المؤقتة.", Toast.LENGTH_LONG).show()
      finish()
      return
    }
    val initialPage = intent.getIntExtra(EXTRA_PAGE_NUMBER, 1).coerceAtLeast(1)
    val docId = intent.getStringExtra(EXTRA_DOC_ID).orEmpty()
    val initialAnnotations = try {
      readAnnotationSnapshot(intent.getStringExtra(EXTRA_ANNOTATIONS_PATH))
    } catch (error: Exception) {
      Toast.makeText(
        this,
        "تعذر تحميل التعليقات المحفوظة: ${error.message ?: "بيانات غير صالحة"}",
        Toast.LENGTH_LONG,
      ).show()
      finish()
      return
    }
    val penStyleJson = intent.getStringExtra(EXTRA_PEN_STYLE_JSON).orEmpty()

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(Color.rgb(11, 18, 31))
      layoutDirection = View.LAYOUT_DIRECTION_RTL
    }
    val toolbar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(8), dp(6), dp(8), dp(6))
      setBackgroundColor(Color.rgb(17, 27, 43))
    }
    val closeButton = nativeButton("رجوع") { finishAfterJournalWrites() }
    titleLabel = TextView(this).apply {
      text = intent.getStringExtra(EXTRA_FILE_NAME).orEmpty().ifBlank { "PDF" }
      setTextColor(Color.WHITE)
      textSize = 14f
      maxLines = 1
      ellipsize = android.text.TextUtils.TruncateAt.MIDDLE
      gravity = Gravity.CENTER
    }
    pageLabel = TextView(this).apply {
      text = "$initialPage / …"
      setTextColor(Color.rgb(226, 232, 240))
      textSize = 13f
      gravity = Gravity.CENTER
      setPadding(dp(8), 0, dp(8), 0)
    }
    val zoomOut = nativeButton("−") { reader?.zoomBy(1f / 1.2f) }
    val zoomIn = nativeButton("+") { reader?.zoomBy(1.2f) }
    toolbar.addView(closeButton)
    toolbar.addView(titleLabel, LinearLayout.LayoutParams(0, dp(44), 1f))
    toolbar.addView(pageLabel)
    toolbar.addView(zoomOut)
    toolbar.addView(zoomIn)

    val surface = NativePdfReaderView(
      this,
      file,
      initialPage,
      initialAnnotations,
      penStyleJson,
      { pageNumber, stroke -> journalStroke(docId, pageNumber, stroke) },
    ) { page, count -> pageLabel.text = "$page / $count" }
    surface.setErrorListener { message ->
      runOnUiThread {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
      }
    }
    reader = surface
    root.addView(toolbar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56)))
    root.addView(surface, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    val note = TextView(this).apply {
      text = "القلم يكتب، والإصبع يسحب، والتعليقات تُحفظ بالصيغة المعتادة."
      setTextColor(Color.rgb(232, 195, 91))
      textSize = 12f
      gravity = Gravity.CENTER
      setPadding(dp(12), dp(8), dp(12), dp(8))
      setBackgroundColor(Color.rgb(17, 27, 43))
    }
    root.addView(note, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    setContentView(root)
  }

  private fun nativeButton(label: String, action: () -> Unit) = Button(this).apply {
    text = label
    isAllCaps = false
    minWidth = dp(44)
    minimumWidth = dp(44)
    minHeight = dp(44)
    setPadding(dp(8), 0, dp(8), 0)
    setTextColor(Color.WHITE)
    setOnClickListener { action() }
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

  private fun readAnnotationSnapshot(path: String?): Map<Int, List<JSONObject>> {
    require(!path.isNullOrBlank()) { "ملف نقل التعليقات غير موجود." }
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

  private fun journalStroke(docId: String, pageNumber: Int, stroke: JSONObject) {
    if (docId.isBlank()) {
      runOnUiThread {
        Toast.makeText(this, "تعذر ربط الكتابة بالمستند.", Toast.LENGTH_LONG).show()
      }
      return
    }
    val strokeCopy = JSONObject(stroke.toString())
    val strokeId = strokeCopy.optString("id")
    synchronized(pendingJournalLock) {
      pendingJournalStrokes[strokeId] = pageNumber to strokeCopy
    }
    journalWorker.execute {
      persistPendingStroke(docId, strokeId)
    }
  }

  private fun persistPendingStroke(docId: String, strokeId: String) {
    val entry = synchronized(pendingJournalLock) { pendingJournalStrokes[strokeId] } ?: return
    try {
      NativePdfAnnotationJournal.append(this, docId, entry.first, JSONObject(entry.second.toString()))
      synchronized(pendingJournalLock) { pendingJournalStrokes.remove(strokeId) }
    } catch (error: Exception) {
      runOnUiThread {
        Toast.makeText(
          this,
          "تعذر حفظ القلم مؤقتًا: ${error.message ?: "خطأ في التخزين"}",
          Toast.LENGTH_LONG,
        ).show()
      }
    }
  }

  private fun finishAfterJournalWrites() {
    val docId = intent.getStringExtra(EXTRA_DOC_ID).orEmpty()
    val pendingIds = synchronized(pendingJournalLock) { pendingJournalStrokes.keys.toList() }
    runCatching {
      journalWorker.submit {
        pendingIds.forEach { strokeId -> persistPendingStroke(docId, strokeId) }
      }.get()
    }
    if (synchronized(pendingJournalLock) { pendingJournalStrokes.isNotEmpty() }) {
      Toast.makeText(this, "لم يكتمل حفظ الكتابة؛ حرّر مساحة التخزين ثم جرّب الرجوع.", Toast.LENGTH_LONG).show()
      return
    }
    finish()
  }

  @Deprecated("Deprecated in Android API 33, still used by the platform back dispatcher.")
  override fun onBackPressed() {
    finishAfterJournalWrites()
  }

  override fun onDestroy() {
    journalWorker.shutdown()
    runCatching { journalWorker.awaitTermination(5, TimeUnit.SECONDS) }
    reader?.release()
    reader = null
    val path = intent.getStringExtra(EXTRA_PDF_PATH)
    if (!path.isNullOrBlank()) File(path).delete()
    val annotationsPath = intent.getStringExtra(EXTRA_ANNOTATIONS_PATH)
    if (!annotationsPath.isNullOrBlank()) File(annotationsPath).delete()
    super.onDestroy()
  }

  companion object {
    const val EXTRA_PDF_PATH = "native_pdf_path"
    const val EXTRA_FILE_NAME = "native_pdf_file_name"
    const val EXTRA_PAGE_NUMBER = "native_pdf_page_number"
    const val EXTRA_DOC_ID = "native_pdf_doc_id"
    const val EXTRA_PEN_STYLE_JSON = "native_pdf_pen_style_json"
    const val EXTRA_ANNOTATIONS_PATH = "native_pdf_annotations_path"
    private const val MAX_ANNOTATION_SNAPSHOT_BYTES = 128L * 1024L * 1024L
  }
}
