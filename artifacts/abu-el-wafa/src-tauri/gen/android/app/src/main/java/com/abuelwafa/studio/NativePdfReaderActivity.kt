package com.abuelwafa.studio

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.LinkedHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

/** Isolated stage-one viewer. The existing WebView reader remains underneath and unchanged. */
class NativePdfReaderActivity : Activity() {
  private data class PendingAnnotationOperation(
    val pageNumber: Int,
    val kind: String,
    val objectId: String,
    val annotation: JSONObject?,
  )

  private var reader: NativePdfReaderView? = null
  private lateinit var pageLabel: TextView
  private lateinit var titleLabel: TextView
  private var currentPage = 1
  private var chooseLegacyOnClose = false
  private var activeColor = "#176d70"
  private var activeWidth = 2f
  private var activeBrush = "pen"
  private var eraserMode = "stroke"
  private val journalWorker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfAnnotations").apply { isDaemon = true }
  }
  private val pendingJournalLock = Any()
  private val pendingJournalOperations = LinkedHashMap<String, PendingAnnotationOperation>()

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
    currentPage = initialPage
    val initialPenStyle = runCatching { JSONObject(intent.getStringExtra(EXTRA_PEN_STYLE_JSON).orEmpty()) }.getOrDefault(JSONObject())
    activeColor = initialPenStyle.optString("color", activeColor)
    activeWidth = initialPenStyle.optDouble("width", activeWidth.toDouble()).toFloat()
    activeBrush = initialPenStyle.optString("brush", activeBrush)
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
    val previousPage = nativeButton("‹") { reader?.goToPage(currentPage - 1) }
    val nextPage = nativeButton("›") { reader?.goToPage(currentPage + 1) }
    val zoomOut = nativeButton("−") { reader?.zoomBy(1f / 1.2f) }
    val zoomIn = nativeButton("+") { reader?.zoomBy(1.2f) }
    toolbar.addView(closeButton)
    toolbar.addView(titleLabel, LinearLayout.LayoutParams(0, dp(44), 1f))
    toolbar.addView(previousPage)
    toolbar.addView(pageLabel)
    toolbar.addView(nextPage)
    toolbar.addView(zoomOut)
    toolbar.addView(zoomIn)

    val toolButtons = mutableMapOf<String, Button>()
    var selectedTool = initialPenStyle.optString("tool", "pen")
    val toolStrip = HorizontalScrollView(this).apply {
      isHorizontalScrollBarEnabled = false
      setBackgroundColor(Color.rgb(20, 33, 51))
    }
    val toolRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      layoutDirection = View.LAYOUT_DIRECTION_RTL
      setPadding(dp(6), dp(2), dp(6), dp(2))
    }
    toolStrip.addView(toolRow)
    fun selectTool(id: String) {
      selectedTool = id
      reader?.setActiveTool(id)
      toolButtons.forEach { (toolId, button) ->
        button.setBackgroundColor(if (toolId == id) Color.rgb(41, 74, 84) else Color.TRANSPARENT)
      }
    }
    fun addTool(id: String, label: String) {
      val button = nativeButton(label) {
        when (id) {
          "image" -> pickImage()
          "delete" -> confirmDeleteSelected()
          "eraser-mode" -> {
            eraserMode = when (eraserMode) { "stroke" -> "area"; "area" -> "object"; else -> "stroke" }
            reader?.setEraserMode(eraserMode)
            toolButtons[id]?.text = eraserModeLabel()
          }
          else -> selectTool(id)
        }
      }.apply {
        tag = id
        textSize = 11f
        minWidth = dp(48)
      }
      toolButtons[id] = button
      toolRow.addView(button, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44)))
    }
    listOf(
      "pen" to "قلم", "pencil" to "رصاص", "highlight" to "تمييز",
      "select" to "تحديد", "eraser" to "ممحاة", "eraser-mode" to eraserModeLabel(),
      "text" to "نص", "exam-question" to "سؤال", "exam-answer" to "اختيار إجابة",
      "exam-reveal" to "كشف الإجابة", "solution-cover" to "غطاء حل", "cover-reveal" to "كشف الحل", "image" to "صورة",
      "line" to "خط", "arrow" to "سهم", "curved-arrow" to "سهم منحني", "curve" to "منحنى",
      "rect" to "مستطيل", "ellipse" to "بيضاوي", "circle" to "دائرة", "angle" to "زاوية",
      "triangle" to "مثلث", "polygon" to "مضلع", "square" to "مربع", "pentagon" to "خماسي",
      "hexagon" to "سداسي", "octagon" to "ثماني", "diamond" to "معين", "star" to "نجمة",
      "trapezoid" to "شبه منحرف", "parallelogram" to "متوازي", "cube" to "مكعب",
      "cuboid" to "متوازي مستطيلات", "triangular-prism" to "منشور", "pyramid" to "هرم",
      "tetrahedron" to "رباعي الوجوه", "sphere" to "كرة", "cylinder" to "أسطوانة", "cone" to "مخروط",
      "cubic-cell" to "مكعب بلوري", "tetragonal-cell" to "رباعي", "orthorhombic-cell" to "معيني قائم",
      "monoclinic-cell" to "أحادي الميل", "triclinic-cell" to "ثلاثي الميل",
      "hexagonal-cell" to "سداسي البلورة", "trigonal-cell" to "ثلاثي البلورة", "delete" to "حذف المحدد",
    ).forEach { (id, label) -> addTool(id, label) }

    val styleStrip = HorizontalScrollView(this).apply {
      isHorizontalScrollBarEnabled = false
      setBackgroundColor(Color.rgb(17, 27, 43))
    }
    val styleRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      layoutDirection = View.LAYOUT_DIRECTION_RTL
      setPadding(dp(6), dp(2), dp(6), dp(2))
    }
    styleStrip.addView(styleRow)
    listOf("pen", "pencil", "pencil-2b", "marker", "fountain", "felt-tip", "brush").forEach { brush ->
      styleRow.addView(nativeButton(when (brush) {
        "pencil-2b" -> "2B"
        "felt-tip" -> "لباد"
        else -> brush
      }) {
        activeBrush = brush
        reader?.setActiveBrush(brush)
      }.apply { textSize = 10f }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)))
    }
    listOf("#13213a", "#0f6e73", "#b5462e", "#8a5b00", "#2a5aa8", "#3f7d3a", "#7a3f8f",
      "#f87171", "#fb923c", "#facc15", "#4ade80", "#60a5fa", "#c084fc", "#ffffff",
      "#f2d43b", "#7fd6c2", "#f5a3b8", "#9cc4ff", "#f7b267").forEach { color ->
      styleRow.addView(nativeButton("●") {
        activeColor = color
        reader?.setAnnotationStyle(color = color)
      }.apply {
        setTextColor(Color.parseColor(color))
        textSize = 18f
        minWidth = dp(40)
      }, LinearLayout.LayoutParams(dp(40), dp(40)))
    }
    styleRow.addView(nativeButton("−") {
      activeWidth = max(0.5f, activeWidth - 0.5f)
      reader?.setAnnotationStyle(width = activeWidth)
    }, LinearLayout.LayoutParams(dp(44), dp(40)))
    styleRow.addView(nativeButton("الحجم +") {
      activeWidth = minOf(48f, activeWidth + 0.5f)
      reader?.setAnnotationStyle(width = activeWidth)
    }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)))

    val historyStrip = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      layoutDirection = View.LAYOUT_DIRECTION_RTL
      setPadding(dp(6), dp(2), dp(6), dp(2))
      setBackgroundColor(Color.rgb(17, 27, 43))
    }
    historyStrip.addView(nativeButton("تراجع") {
      if (reader?.undoLastEdit() != true) Toast.makeText(this, "لا توجد خطوة للتراجع.", Toast.LENGTH_SHORT).show()
    }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(38)))
    historyStrip.addView(nativeButton("إعادة") {
      if (reader?.redoLastEdit() != true) Toast.makeText(this, "لا توجد خطوة للإعادة.", Toast.LENGTH_SHORT).show()
    }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(38)))
    val restoreSmartShapeButton = nativeButton("استعادة الخط") {
      if (reader?.restoreLastRecognizedShape() != true) {
        Toast.makeText(this, "انتهت مهلة استعادة الخط أو تغيّر الشكل.", Toast.LENGTH_SHORT).show()
      }
    }.apply {
      visibility = View.GONE
      textSize = 11f
      contentDescription = "استعادة الخط الأصلي قبل التعرف على الشكل"
    }
    historyStrip.addView(
      restoreSmartShapeButton,
      LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(38)),
    )
    val legacyReaderButton = nativeButton("القارئ المعتاد") {
      chooseLegacyReader()
    }.apply {
      textSize = 11f
      if (isSharedSession()) visibility = View.GONE
    }
    historyStrip.addView(
      legacyReaderButton,
      LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(38)),
    )

    val surface = NativePdfReaderView(
      this,
      file,
      initialPage,
      initialAnnotations,
      penStyleJson,
      { pageNumber, kind, objectId, annotation ->
        journalAnnotationOperation(docId, pageNumber, kind, objectId, annotation)
      },
      { pageNumber, x, y -> showTextDialog(pageNumber, x, y) },
      { pageNumber, x, y -> showQuestionDialog(pageNumber, x, y) },
    ) { page, count ->
      currentPage = page
      pageLabel.text = "$page / $count"
    }
    surface.onSmartShapeRestoreAvailabilityChanged = { available ->
      restoreSmartShapeButton.visibility = if (available) View.VISIBLE else View.GONE
    }
    surface.onActiveToolChanged = { tool, _ ->
      if (tool == "select") {
        selectedTool = tool
        toolButtons.forEach { (toolId, button) ->
          button.setBackgroundColor(if (toolId == tool) Color.rgb(41, 74, 84) else Color.TRANSPARENT)
        }
      }
    }
    surface.setErrorListener { message ->
      runOnUiThread {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
      }
    }
    reader = surface
    surface.setAnnotationStyle(activeColor, activeWidth)
    surface.setActiveBrush(activeBrush)
    surface.setEraserMode(eraserMode)
    toolButtons[selectedTool]?.setBackgroundColor(Color.rgb(41, 74, 84))
    root.addView(toolbar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56)))
    root.addView(toolStrip, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(48)))
    root.addView(styleStrip, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(44)))
    root.addView(historyStrip, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(40)))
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

  private fun eraserModeLabel(): String = when (eraserMode) {
    "area" -> "ممحاة: مساحة"
    "object" -> "ممحاة: عنصر"
    else -> "ممحاة: خط"
  }

  private fun confirmDeleteSelected() {
    AlertDialog.Builder(this)
      .setTitle("حذف التعليق المحدد")
      .setMessage("سيُحذف العنصر من سجل التعليقات المحلي.")
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("حذف") { _, _ -> reader?.deleteSelectedAnnotation() }
      .show()
  }

  private fun showTextDialog(pageNumber: Int, x: Float, y: Float) {
    val editor = EditText(this).apply {
      hint = "اكتب النص"
      minLines = 2
      maxLines = 6
      setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG_RTL)
    }
    AlertDialog.Builder(this)
      .setTitle("إضافة نص")
      .setView(editor)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("إضافة") { _, _ ->
        runCatching { reader?.addTextAnnotation(pageNumber, x, y, editor.text.toString()) }
          .onFailure { Toast.makeText(this, it.message ?: "تعذر حفظ النص.", Toast.LENGTH_LONG).show() }
      }
      .show()
  }

  private fun showQuestionDialog(pageNumber: Int, x: Float, y: Float) {
    val layout = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(20), dp(4), dp(20), dp(4))
    }
    val question = EditText(this).apply {
      hint = "السؤال"
      minLines = 2
      maxLines = 4
      setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG_RTL)
    }
    val options = EditText(this).apply {
      hint = "الاختيارات، اختيار واحد في كل سطر"
      minLines = 3
      maxLines = 6
      setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG_RTL)
    }
    val correctAnswer = EditText(this).apply {
      hint = "رقم الإجابة الصحيحة (اختياري)"
      inputType = android.text.InputType.TYPE_CLASS_NUMBER
    }
    layout.addView(question)
    layout.addView(options)
    layout.addView(correctAnswer)
    AlertDialog.Builder(this)
      .setTitle("إضافة سؤال اختياري")
      .setView(layout)
      .setNegativeButton("إلغاء", null)
      .setPositiveButton("إضافة") { _, _ ->
        runCatching {
          val correctIndex = correctAnswer.text.toString().toIntOrNull()?.minus(1) ?: -1
          reader?.addQuestionAnnotation(pageNumber, x, y, question.text.toString(), options.text.toString().lines(), correctIndex)
        }.onFailure { Toast.makeText(this, it.message ?: "تعذر حفظ السؤال.", Toast.LENGTH_LONG).show() }
      }
      .show()
  }

  private fun pickImage() {
    runCatching {
      startActivityForResult(
        Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
          addCategory(Intent.CATEGORY_OPENABLE)
          type = "image/*"
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        },
        REQUEST_IMAGE,
      )
    }.onFailure { Toast.makeText(this, "تعذر فتح اختيار الصور.", Toast.LENGTH_LONG).show() }
  }

  @Deprecated("Deprecated by Android in favor of Activity Result APIs")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode != REQUEST_IMAGE || resultCode != RESULT_OK) return
    val uri: Uri = data?.data ?: return
    try {
      val bytes = ByteArrayOutputStream()
      val input = contentResolver.openInputStream(uri) ?: error("تعذر قراءة الصورة المختارة.")
      input.use { stream ->
        val buffer = ByteArray(16 * 1024)
        var total = 0
        while (true) {
          val count = stream.read(buffer)
          if (count <= 0) break
          total += count
          require(total <= MAX_NATIVE_IMAGE_BYTES) { "حجم الصورة أكبر من الحد المسموح (5 ميجابايت)." }
          bytes.write(buffer, 0, count)
        }
      }
      val mime = contentResolver.getType(uri)?.takeIf { it.startsWith("image/") } ?: "image/jpeg"
      val dataUrl = "data:$mime;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
      reader?.addImageAnnotation(dataUrl)
    } catch (error: Exception) {
      Toast.makeText(this, error.message ?: "تعذر إدراج الصورة.", Toast.LENGTH_LONG).show()
    }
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

  private fun journalAnnotationOperation(
    docId: String,
    pageNumber: Int,
    kind: String,
    objectId: String,
    annotation: JSONObject?,
  ) {
    if (docId.isBlank()) {
      runOnUiThread {
        Toast.makeText(this, "تعذر ربط التعديل بالمستند.", Toast.LENGTH_LONG).show()
      }
      return
    }
    val operationId = UUID.randomUUID().toString()
    val annotationCopy = annotation?.let { JSONObject(it.toString()) }
    synchronized(pendingJournalLock) {
      pendingJournalOperations[operationId] =
        PendingAnnotationOperation(pageNumber, kind, objectId, annotationCopy)
    }
    journalWorker.execute {
      persistPendingOperation(docId, operationId)
    }
  }

  private fun persistPendingOperation(docId: String, operationId: String) {
    val entry = synchronized(pendingJournalLock) { pendingJournalOperations[operationId] } ?: return
    try {
      if (isSharedSession()) {
        val journalPath = intent.getStringExtra(EXTRA_SHARED_JOURNAL_PATH).orEmpty()
        require(journalPath.isNotBlank()) { "Shared PDF annotation journal is missing." }
        NativePdfExternalSessionStore.appendOperation(
          File(journalPath),
          entry.pageNumber,
          operationId,
          entry.kind,
          entry.objectId,
          entry.annotation?.let { JSONObject(it.toString()) },
        )
      } else {
        NativePdfAnnotationJournal.appendOperation(
          this,
          docId,
          entry.pageNumber,
          operationId,
          entry.kind,
          entry.objectId,
          entry.annotation?.let { JSONObject(it.toString()) },
        )
      }
      synchronized(pendingJournalLock) { pendingJournalOperations.remove(operationId) }
    } catch (error: Exception) {
      runOnUiThread {
        Toast.makeText(
          this,
          "تعذر حفظ تعديل التعليق مؤقتًا: ${error.message ?: "خطأ في التخزين"}",
          Toast.LENGTH_LONG,
        ).show()
      }
    }
  }

  private fun finishAfterJournalWrites() {
    val docId = intent.getStringExtra(EXTRA_DOC_ID).orEmpty()
    val pendingIds = synchronized(pendingJournalLock) { pendingJournalOperations.keys.toList() }
    val pendingWrites = runCatching {
      journalWorker.submit {
        pendingIds.forEach { operationId -> persistPendingOperation(docId, operationId) }
      }.get()
    }
    if (pendingWrites.isFailure) {
      Toast.makeText(this, "تعذر حفظ تعديلات التعليقات؛ حاول الرجوع مرة أخرى.", Toast.LENGTH_LONG).show()
      return
    }
    if (synchronized(pendingJournalLock) { pendingJournalOperations.isNotEmpty() }) {
      Toast.makeText(this, "لم يكتمل حفظ التعديلات؛ حرّر مساحة التخزين ثم جرّب الرجوع.", Toast.LENGTH_LONG).show()
      return
    }
    if (isSharedSession()) {
      val snapshotPath = intent.getStringExtra(EXTRA_ANNOTATIONS_PATH).orEmpty()
      val journalPath = intent.getStringExtra(EXTRA_SHARED_JOURNAL_PATH).orEmpty()
      val compacted = runCatching {
        journalWorker.submit {
          NativePdfExternalSessionStore.compact(File(snapshotPath), File(journalPath))
        }.get()
      }
      if (compacted.isFailure) {
        Toast.makeText(
          this,
          "تعذر تثبيت تعديلات ملف المشاركة: ${compacted.exceptionOrNull()?.message ?: "خطأ في التخزين"}",
          Toast.LENGTH_LONG,
        ).show()
        return
      }
    }
    if (chooseLegacyOnClose) {
      getSharedPreferences(READER_PREFERENCES, MODE_PRIVATE).edit()
        .putString(READER_PREFERENCE_KEY, "legacy")
        .apply()
    }
    finish()
  }

  private fun chooseLegacyReader() {
    chooseLegacyOnClose = true
    finishAfterJournalWrites()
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
    if (!isSharedSession()) {
      val path = intent.getStringExtra(EXTRA_PDF_PATH)
      if (!path.isNullOrBlank()) File(path).delete()
      val annotationsPath = intent.getStringExtra(EXTRA_ANNOTATIONS_PATH)
      if (!annotationsPath.isNullOrBlank()) File(annotationsPath).delete()
    }
    super.onDestroy()
  }

  private fun isSharedSession(): Boolean =
    intent.getBooleanExtra(EXTRA_SHARED_SESSION, false)

  companion object {
    const val EXTRA_PDF_PATH = "native_pdf_path"
    const val EXTRA_FILE_NAME = "native_pdf_file_name"
    const val EXTRA_PAGE_NUMBER = "native_pdf_page_number"
    const val EXTRA_DOC_ID = "native_pdf_doc_id"
    const val EXTRA_PEN_STYLE_JSON = "native_pdf_pen_style_json"
    const val EXTRA_ANNOTATIONS_PATH = "native_pdf_annotations_path"
    const val EXTRA_SHARED_SESSION = "native_pdf_shared_session"
    const val EXTRA_SHARED_JOURNAL_PATH = "native_pdf_shared_journal_path"
    const val READER_PREFERENCES = "aew_native_pdf_reader"
    const val READER_PREFERENCE_KEY = "default_reader"
    private const val MAX_ANNOTATION_SNAPSHOT_BYTES = 128L * 1024L * 1024L
    private const val MAX_NATIVE_IMAGE_BYTES = 5 * 1024 * 1024
    private const val REQUEST_IMAGE = 9214
  }
}
