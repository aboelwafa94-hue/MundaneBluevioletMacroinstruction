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
import java.io.File
import kotlin.math.roundToInt

/** Isolated stage-one viewer. The existing WebView reader remains underneath and unchanged. */
class NativePdfReaderActivity : Activity() {
  private var reader: NativePdfReaderView? = null
  private lateinit var pageLabel: TextView
  private lateinit var titleLabel: TextView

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
    val closeButton = nativeButton("رجوع") { finish() }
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

    val surface = NativePdfReaderView(this, file, initialPage) { page, count ->
      pageLabel.text = "$page / $count"
    }
    surface.setErrorListener { message ->
      runOnUiThread {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
      }
    }
    reader = surface
    root.addView(toolbar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56)))
    root.addView(surface, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    val note = TextView(this).apply {
      text = "المرحلة الأولى: عرض وسحب وتكبير فقط. التعليقات محفوظة في العارض المعتاد."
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

  override fun onDestroy() {
    reader?.release()
    reader = null
    val path = intent.getStringExtra(EXTRA_PDF_PATH)
    if (!path.isNullOrBlank()) File(path).delete()
    super.onDestroy()
  }

  companion object {
    const val EXTRA_PDF_PATH = "native_pdf_path"
    const val EXTRA_FILE_NAME = "native_pdf_file_name"
    const val EXTRA_PAGE_NUMBER = "native_pdf_page_number"
  }
}
