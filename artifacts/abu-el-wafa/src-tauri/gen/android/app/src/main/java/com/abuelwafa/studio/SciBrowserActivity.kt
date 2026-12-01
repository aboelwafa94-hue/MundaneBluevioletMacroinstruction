package com.abuelwafa.studio

import android.app.AlertDialog
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Scientific Browser for Android: its own Activity, separate from the Tauri activity and the PDF reader.
 * Plain WebView with no JavaScript bridge, so a visited site cannot reach app files, databases or commands.
 * Nothing is remembered: cookies, storage, cache and history are wiped when the screen closes.
 * Downloads: only direct .glb/.gltf files, only after the user taps "download", https only, max 100 MB,
 * saved to a private staging folder. Importing into the library is a second, separate approval in the app.
 */
class SciBrowserActivity : AppCompatActivity() {
  private lateinit var web: WebView
  private lateinit var urlField: EditText
  private lateinit var progress: ProgressBar
  private lateinit var backButton: Button
  private lateinit var forwardButton: Button

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.decorView.layoutDirection = View.LAYOUT_DIRECTION_RTL

    val bar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setBackgroundColor(Color.parseColor("#111827"))
      setPadding(8, 8, 8, 8)
    }
    fun barButton(label: String, description: String, action: () -> Unit) = Button(this).apply {
      text = label
      contentDescription = description
      minWidth = 0
      minimumWidth = 96
      setOnClickListener { action() }
    }
    backButton = barButton("›", "رجوع") { if (web.canGoBack()) web.goBack() }
    forwardButton = barButton("‹", "للأمام") { if (web.canGoForward()) web.goForward() }
    val reload = barButton("↻", "تحديث") { web.reload() }
    val home = barButton("⌂", "الرئيسية") { web.loadUrl(HOME_URL) }
    val close = barButton("✕", "رجوع للتطبيق") { finish() }
    urlField = EditText(this).apply {
      setSingleLine()
      inputType = InputType.TYPE_TEXT_VARIATION_URI
      imeOptions = EditorInfo.IME_ACTION_GO
      hint = "اكتب كلمة بحث أو رابط"
      setTextColor(Color.WHITE)
      setHintTextColor(Color.GRAY)
      setOnEditorActionListener { _, actionId, event ->
        val enter = event?.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN
        if (actionId == EditorInfo.IME_ACTION_GO || enter) {
          go(text.toString())
          true
        } else false
      }
    }
    bar.addView(close)
    bar.addView(backButton)
    bar.addView(forwardButton)
    bar.addView(reload)
    bar.addView(home)
    bar.addView(urlField, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))

    progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; visibility = View.GONE }
    web = WebView(this)
    configure(web)

    val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    root.addView(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    root.addView(progress, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 8))
    root.addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    setContentView(root)

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        if (web.canGoBack()) web.goBack() else finish()
      }
    })

    val start = intent?.getStringExtra(EXTRA_URL)
    if (savedInstanceState != null) web.restoreState(savedInstanceState) else go(start ?: HOME_URL)
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    web.saveState(outState)
  }

  private fun configure(view: WebView) {
    view.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      allowFileAccess = false
      allowContentAccess = false
      @Suppress("DEPRECATION") allowFileAccessFromFileURLs = false
      @Suppress("DEPRECATION") allowUniversalAccessFromFileURLs = false
      @Suppress("DEPRECATION") savePassword = false
      @Suppress("DEPRECATION") saveFormData = false
      setGeolocationEnabled(false)
      javaScriptCanOpenWindowsAutomatically = false
      setSupportMultipleWindows(false)
      mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
      builtInZoomControls = true
      displayZoomControls = false
      useWideViewPort = true
      loadWithOverviewMode = true
    }
    CookieManager.getInstance().setAcceptThirdPartyCookies(view, false)
    view.webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean = !allowed(request.url)
      override fun onPageFinished(v: WebView, url: String?) {
        if (url != null && !urlField.hasFocus()) urlField.setText(url)
        backButton.isEnabled = v.canGoBack()
        forwardButton.isEnabled = v.canGoForward()
      }
    }
    view.webChromeClient = object : WebChromeClient() {
      override fun onProgressChanged(v: WebView, newProgress: Int) {
        progress.progress = newProgress
        progress.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
      }
    }
    view.setDownloadListener { url, _, _, mimeType, contentLength -> offerDownload(url, mimeType, contentLength) }
  }

  private fun go(input: String) {
    val text = input.trim()
    if (text.isEmpty()) return
    val looksLikeUrl = !text.contains(' ') && (text.contains('.') || text.startsWith("http://") || text.startsWith("https://"))
    val target = if (looksLikeUrl) (if (text.startsWith("http://") || text.startsWith("https://")) text else "https://$text")
    else SEARCH_URL + Uri.encode(text)
    val uri = Uri.parse(target)
    if (!allowed(uri)) {
      Toast.makeText(this, "الرابط ده مش مسموح في المتصفح العلمي", Toast.LENGTH_SHORT).show()
      return
    }
    urlField.clearFocus()
    web.loadUrl(target)
  }

  private fun allowed(uri: Uri): Boolean {
    val scheme = uri.scheme?.lowercase()
    if (scheme != "http" && scheme != "https") return false
    return !blockedHost(uri.host)
  }

  private fun offerDownload(url: String, mimeType: String?, contentLength: Long) {
    val uri = Uri.parse(url)
    val name = uri.lastPathSegment?.substringBefore('?').orEmpty()
    val lower = name.lowercase()
    val modelLike = lower.endsWith(".glb") || lower.endsWith(".gltf") ||
      mimeType == "model/gltf-binary" || mimeType == "model/gltf+json"
    if (!modelLike || uri.scheme != "https" || blockedHost(uri.host)) {
      Toast.makeText(this, "المتصفح العلمي بينزّل ملفات GLB أو glTF بس من روابط https", Toast.LENGTH_LONG).show()
      return
    }
    if (contentLength > MAX_DOWNLOAD_BYTES) {
      Toast.makeText(this, "الملف أكبر من 100 ميجا", Toast.LENGTH_LONG).show()
      return
    }
    val safeName = sanitize(if (lower.endsWith(".glb") || lower.endsWith(".gltf")) name else "model.glb")
    AlertDialog.Builder(this)
      .setTitle("تنزيل مجسم؟")
      .setMessage("الملف: $safeName\nالموقع: ${uri.host}\nمش هيتضاف للمكتبة إلا لما توافق على الاستيراد من شاشة المجسمات.")
      .setPositiveButton("تنزيل") { _, _ -> download(url, safeName) }
      .setNegativeButton("إلغاء", null)
      .show()
  }

  private fun download(url: String, safeName: String) {
    val dir = SciBrowserBridge.stagingDir(this)
    thread(name = "sci-download") {
      var message = "تم التنزيل. افتح المجسمات ثلاثية الأبعاد في التطبيق عشان تستورده."
      try {
        dir.mkdirs()
        val target = File(dir, safeName)
        val partial = File(dir, "$safeName.part")
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 15000
        connection.readTimeout = 30000
        connection.instanceFollowRedirects = true
        connection.inputStream.use { input ->
          if (connection.url.protocol != "https") throw IllegalStateException("redirect to non-https")
          partial.outputStream().use { output ->
            val buffer = ByteArray(64 * 1024)
            var total = 0L
            while (true) {
              val read = input.read(buffer)
              if (read < 0) break
              total += read
              if (total > MAX_DOWNLOAD_BYTES) throw IllegalStateException("too large")
              output.write(buffer, 0, read)
            }
          }
        }
        if (target.exists()) target.delete()
        if (!partial.renameTo(target)) throw IllegalStateException("rename failed")
      } catch (failure: Exception) {
        File(dir, "$safeName.part").delete()
        message = "فشل التنزيل"
      }
      runOnUiThread { Toast.makeText(this, message, Toast.LENGTH_LONG).show() }
    }
  }

  override fun onDestroy() {
    CookieManager.getInstance().removeAllCookies(null)
    CookieManager.getInstance().flush()
    WebStorage.getInstance().deleteAllData()
    web.clearHistory()
    web.clearCache(true)
    @Suppress("DEPRECATION") web.clearFormData()
    (web.parent as? ViewGroup)?.removeView(web)
    web.destroy()
    super.onDestroy()
  }

  companion object {
    const val EXTRA_URL = "url"
    const val HOME_URL = "https://www.google.com/"
    const val SEARCH_URL = "https://www.google.com/search?q="
    const val MAX_DOWNLOAD_BYTES = 100L * 1024 * 1024

    fun sanitize(name: String): String {
      val cleaned = name.replace(Regex("[^A-Za-z0-9._-]"), "_").trimStart('.').take(80)
      return if (cleaned.isEmpty()) "model.glb" else cleaned
    }

    fun blockedHost(host: String?): Boolean {
      val h = host?.lowercase()?.trim('[', ']') ?: return true
      if (h == "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || !h.contains('.') && !h.contains(':')) return true
      if (h == "::1" || h.startsWith("fe80:") || h.startsWith("fc") && h.contains(':') || h.startsWith("fd") && h.contains(':')) return true
      val parts = h.split('.')
      if (parts.size == 4 && parts.all { it.toIntOrNull() != null }) {
        val a = parts[0].toInt()
        val b = parts[1].toInt()
        return a == 0 || a == 10 || a == 127 || (a == 169 && b == 254) || (a == 172 && b in 16..31) || (a == 192 && b == 168) || (a == 100 && b in 64..127)
      }
      return false
    }
  }
}
