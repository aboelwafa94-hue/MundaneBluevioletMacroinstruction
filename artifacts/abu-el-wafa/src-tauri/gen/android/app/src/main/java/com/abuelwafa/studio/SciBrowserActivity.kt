package com.abuelwafa.studio

import android.app.AlertDialog
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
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
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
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
 * The general browser is ephemeral; its separate process wipes cookies, storage and cache on close.
 * AssistantBrowserActivity uses a different process/profile and preserves its website sessions.
 * Downloads: only direct .glb/.gltf files, only after the user taps "download", https only, max 100 MB,
 * saved to a private staging folder. Importing into the library is a second, separate approval in the app.
 */
open class SciBrowserActivity : AppCompatActivity() {
  private lateinit var web: WebView
  private lateinit var urlField: EditText
  private lateinit var progress: ProgressBar
  private lateinit var backButton: Button
  private lateinit var forwardButton: Button
  private var focusedPanel = false
  private var assistantPanel = false
  private var panelRoot: LinearLayout? = null
  private var panelWidth = 0
  private var panelHeight = 0
  private var panelPositioned = false
  private var panelX = 0
  private var panelY = 0

  private fun configureWebViewProfile() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return
    val suffix = if (this is AssistantBrowserActivity) "assistant-sites" else "scientific-browser"
    synchronized(SciBrowserActivity::class.java) {
      if (configuredDataDirectorySuffix == suffix) return
      WebView.setDataDirectorySuffix(suffix)
      configuredDataDirectorySuffix = suffix
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    if (this is AssistantBrowserActivity && Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
      super.onCreate(savedInstanceState)
      Toast.makeText(this, "حفظ جلسات المواقع يحتاج Android 9 أو أحدث.", Toast.LENGTH_LONG).show()
      finish()
      return
    }
    configureWebViewProfile()
    if (intent?.getBooleanExtra(EXTRA_CLEAR_ASSISTANT_DATA, false) == true) {
      super.onCreate(savedInstanceState)
      clearAssistantWebsiteDataAndFinish()
      return
    }
    focusedPanel = intent?.getBooleanExtra(EXTRA_FOCUSED_PANEL, false) == true
    assistantPanel = intent?.getBooleanExtra(EXTRA_ASSISTANT_PANEL, false) == true
    panelWidth = intent?.getIntExtra(EXTRA_PANEL_WIDTH, -1) ?: -1
    panelHeight = intent?.getIntExtra(EXTRA_PANEL_HEIGHT, -1) ?: -1
    panelX = intent?.getIntExtra(EXTRA_PANEL_X, -1) ?: -1
    panelY = intent?.getIntExtra(EXTRA_PANEL_Y, -1) ?: -1
    panelPositioned = panelX >= 0 && panelY >= 0
    if (focusedPanel) setTheme(R.style.FloatingWebPanelTheme)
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
    val close = barButton("✕", "رجوع للتطبيق") { closePanelAndFinish() }
    val minimize = barButton("—", if (assistantPanel) "تصغير المساعد إلى فقاعة فوق الملف" else "تصغير المتصفح إلى فقاعة فوق الملف") { minimizePanel() }.apply {
      minimumWidth = dp(48)
    }
    if (focusedPanel) {
      listOf(close, minimize, backButton, reload).forEach { it.minimumWidth = dp(44) }
    }
    val moveHandle = TextView(this).apply {
      text = "⠿"
      textSize = 20f
      gravity = Gravity.CENTER
      setTextColor(Color.LTGRAY)
      contentDescription = "حرّك النافذة العائمة"
      visibility = if (focusedPanel) View.VISIBLE else View.GONE
      setOnTouchListener(panelMoveTouchListener())
    }
    val panelTitle = TextView(this).apply {
      text = if (assistantPanel) "مساعد الذكاء الاصطناعي" else "موقع الترجمة"
      textSize = 13f
      maxLines = 1
      ellipsize = android.text.TextUtils.TruncateAt.END
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(8), 0, dp(8), 0)
      setTextColor(Color.WHITE)
      contentDescription = text
      visibility = if (focusedPanel) View.VISIBLE else View.GONE
    }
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
    if (focusedPanel) bar.addView(minimize)
    if (focusedPanel) bar.addView(moveHandle, LinearLayout.LayoutParams(dp(36), ViewGroup.LayoutParams.MATCH_PARENT))
    if (focusedPanel) bar.addView(panelTitle, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f))
    bar.addView(backButton)
    if (!focusedPanel) bar.addView(forwardButton)
    bar.addView(reload)
    if (!focusedPanel) {
      bar.addView(home)
      bar.addView(urlField, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    } else {
      urlField.visibility = View.GONE
    }

    progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; visibility = View.GONE }
    web = WebView(this)
    configure(web)

    val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    val content = FrameLayout(this)
    content.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    val resizeRight = TextView(this).apply {
      text = "◢"
      textSize = 18f
      gravity = Gravity.CENTER
      setTextColor(Color.LTGRAY)
      contentDescription = "غيّر عرض وارتفاع النافذة من اليمين"
      visibility = if (focusedPanel) View.VISIBLE else View.GONE
      setOnTouchListener(panelResizeTouchListener(anchorRight = true))
    }
    val resizeLeft = TextView(this).apply {
      text = "◣"
      textSize = 18f
      gravity = Gravity.CENTER
      setTextColor(Color.LTGRAY)
      contentDescription = "غيّر عرض وارتفاع النافذة من اليسار"
      visibility = if (focusedPanel) View.VISIBLE else View.GONE
      setOnTouchListener(panelResizeTouchListener(anchorRight = false))
    }
    content.addView(resizeRight, FrameLayout.LayoutParams(dp(40), dp(40), Gravity.BOTTOM or Gravity.RIGHT))
    content.addView(resizeLeft, FrameLayout.LayoutParams(dp(40), dp(40), Gravity.BOTTOM or Gravity.LEFT))
    root.addView(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    root.addView(progress, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 8))
    root.addView(content, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    setContentView(root)
    panelRoot = root
    if (focusedPanel) configureFocusedPanelWindow()

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        if (web.canGoBack()) web.goBack() else closePanelAndFinish()
      }
    })

    val start = intent?.getStringExtra(EXTRA_URL)
    if (savedInstanceState != null) web.restoreState(savedInstanceState) else go(start ?: HOME_URL)
  }

  private fun configureFocusedPanelWindow() {
    val metrics = resources.displayMetrics
    val maxWidth = metrics.widthPixels.coerceAtLeast(1)
    val maxHeight = metrics.heightPixels.coerceAtLeast(1)
    panelWidth = (if (panelWidth > 0) panelWidth else (metrics.widthPixels * 0.9f).toInt())
      .coerceIn(minOf(dp(320), maxWidth), maxWidth)
    panelHeight = (if (panelHeight > 0) panelHeight else (metrics.heightPixels * 0.82f).toInt())
      .coerceIn(minOf(dp(380), maxHeight), maxHeight)
    panelX = panelX.coerceIn(0, (maxWidth - panelWidth).coerceAtLeast(0))
    panelY = panelY.coerceIn(0, (maxHeight - panelHeight).coerceAtLeast(0))
    panelRoot?.background = GradientDrawable().apply {
      setColor(Color.rgb(17, 24, 39))
      cornerRadius = dp(18).toFloat()
      setStroke(dp(1), Color.rgb(63, 82, 98))
    }
    panelRoot?.clipToOutline = true
    window.setBackgroundDrawableResource(android.R.color.transparent)
    setFinishOnTouchOutside(false)
    window.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH)
    window.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
    window.setDimAmount(0f)
    val params = window.attributes
    params.width = panelWidth
    params.height = panelHeight
    params.gravity = if (panelPositioned) Gravity.TOP or Gravity.LEFT else Gravity.CENTER
    params.x = if (panelPositioned) panelX else 0
    params.y = if (panelPositioned) panelY else 0
    window.attributes = params
  }

  private fun minimizePanel() {
    if (!focusedPanel) return
    dispatchPanelState("minimized")
    finish()
  }

  private fun closePanelAndFinish() {
    if (focusedPanel) dispatchPanelState("closed")
    finish()
  }

  private fun dispatchPanelState(state: String) {
    val metrics = resources.displayMetrics
    val actualX = if (panelPositioned) panelX else ((metrics.widthPixels - panelWidth) / 2).coerceAtLeast(0)
    val actualY = if (panelPositioned) panelY else ((metrics.heightPixels - panelHeight) / 2).coerceAtLeast(0)
    val action = when {
      assistantPanel && state == "minimized" -> ACTION_ASSISTANT_MINIMIZED
      assistantPanel -> ACTION_ASSISTANT_CLOSED
      state == "minimized" -> ACTION_BROWSER_MINIMIZED
      else -> ACTION_BROWSER_CLOSED
    }
    sendBroadcast(android.content.Intent(action).setPackage(packageName).apply {
      putExtra(EXTRA_PANEL_URL, web.url)
      putExtra(EXTRA_PANEL_WIDTH, panelWidth)
      putExtra(EXTRA_PANEL_HEIGHT, panelHeight)
      putExtra(EXTRA_PANEL_X, actualX)
      putExtra(EXTRA_PANEL_Y, actualY)
    })
  }

  private fun panelMoveTouchListener(): View.OnTouchListener {
    var startX = 0f
    var startY = 0f
    var originX = 0
    var originY = 0
    return View.OnTouchListener { _, event ->
      if (!focusedPanel) return@OnTouchListener false
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          val metrics = resources.displayMetrics
          startX = event.rawX
          startY = event.rawY
          originX = if (panelPositioned) panelX else ((metrics.widthPixels - panelWidth) / 2).coerceAtLeast(0)
          originY = if (panelPositioned) panelY else ((metrics.heightPixels - panelHeight) / 2).coerceAtLeast(0)
          true
        }
        MotionEvent.ACTION_MOVE -> {
          val metrics = resources.displayMetrics
          panelX = (originX + (event.rawX - startX).toInt()).coerceIn(0, (metrics.widthPixels - panelWidth).coerceAtLeast(0))
          panelY = (originY + (event.rawY - startY).toInt()).coerceIn(0, (metrics.heightPixels - panelHeight).coerceAtLeast(0))
          panelPositioned = true
          val params = window.attributes
          params.gravity = Gravity.TOP or Gravity.LEFT
          params.x = panelX
          params.y = panelY
          window.attributes = params
          true
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> true
        else -> false
      }
    }
  }

  private fun panelResizeTouchListener(anchorRight: Boolean): View.OnTouchListener {
    var startX = 0f
    var startY = 0f
    var startWidth = 0
    var startHeight = 0
    var startXPosition = 0
    var startYPosition = 0
    return View.OnTouchListener { _, event ->
      if (!focusedPanel) return@OnTouchListener false
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          val metrics = resources.displayMetrics
          startX = event.rawX
          startY = event.rawY
          startWidth = panelWidth
          startHeight = panelHeight
          startXPosition = if (panelPositioned) panelX else ((metrics.widthPixels - panelWidth) / 2).coerceAtLeast(0)
          startYPosition = if (panelPositioned) panelY else ((metrics.heightPixels - panelHeight) / 2).coerceAtLeast(0)
          true
        }
        MotionEvent.ACTION_MOVE -> {
          val metrics = resources.displayMetrics
          val fixedRight = startXPosition + startWidth
          val widthRoom = if (anchorRight) metrics.widthPixels - startXPosition else fixedRight
          val maxWidth = minOf((metrics.widthPixels * 0.97f).toInt(), widthRoom).coerceAtLeast(1)
          val requestedWidth = if (anchorRight) {
            startWidth + (event.rawX - startX).toInt()
          } else {
            startWidth - (event.rawX - startX).toInt()
          }
          panelWidth = requestedWidth.coerceIn(minOf(dp(320), maxWidth), maxWidth)
          panelX = if (anchorRight) startXPosition else (fixedRight - panelWidth).coerceIn(0, metrics.widthPixels - panelWidth)
          val maxHeight = minOf((metrics.heightPixels * 0.94f).toInt(), metrics.heightPixels - startYPosition).coerceAtLeast(1)
          panelHeight = (startHeight + (event.rawY - startY).toInt()).coerceIn(minOf(dp(380), maxHeight), maxHeight)
          panelY = startYPosition
          panelPositioned = true
          window.setLayout(panelWidth, panelHeight)
          val params = window.attributes
          params.gravity = Gravity.TOP or Gravity.LEFT
          params.x = panelX
          params.y = panelY
          window.attributes = params
          true
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> true
        else -> false
      }
    }
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (focusedPanel && event.actionMasked == MotionEvent.ACTION_OUTSIDE) {
      if (assistantPanel) minimizePanel()
      return true
    }
    return super.onTouchEvent(event)
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    if (::web.isInitialized) web.saveState(outState)
  }

  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    if (intent.getBooleanExtra(EXTRA_CLEAR_ASSISTANT_DATA, false)) {
      clearAssistantWebsiteDataAndFinish()
      return
    }
    intent.getStringExtra(EXTRA_URL)?.let { go(it) }
  }

  private fun clearAssistantWebsiteDataAndFinish() {
    CookieManager.getInstance().removeAllCookies {
      runOnUiThread {
        WebStorage.getInstance().deleteAllData()
        CookieManager.getInstance().flush()
        Toast.makeText(this, "تم مسح بيانات مواقع المساعدين.", Toast.LENGTH_LONG).show()
        finish()
      }
    }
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
    if (this is AssistantBrowserActivity && scheme != "https") return false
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
    if (::web.isInitialized) {
      web.clearHistory()
      @Suppress("DEPRECATION") web.clearFormData()
      if (this !is AssistantBrowserActivity) {
        CookieManager.getInstance().removeAllCookies(null)
        CookieManager.getInstance().flush()
        WebStorage.getInstance().deleteAllData()
        web.clearCache(true)
      } else {
        CookieManager.getInstance().flush()
      }
      (web.parent as? ViewGroup)?.removeView(web)
      web.destroy()
    }
    super.onDestroy()
  }

  companion object {
    const val EXTRA_URL = "url"
    const val EXTRA_FOCUSED_PANEL = "focused-panel"
    const val EXTRA_ASSISTANT_PANEL = "assistant-panel"
    const val EXTRA_CLEAR_ASSISTANT_DATA = "clear-assistant-site-data"
    const val EXTRA_PANEL_WIDTH = "panel-width"
    const val EXTRA_PANEL_HEIGHT = "panel-height"
    const val EXTRA_PANEL_X = "panel-x"
    const val EXTRA_PANEL_Y = "panel-y"
    const val EXTRA_PANEL_URL = "panel-url"
    const val ACTION_ASSISTANT_MINIMIZED = "com.abuelwafa.studio.ASSISTANT_PANEL_MINIMIZED"
    const val ACTION_ASSISTANT_CLOSED = "com.abuelwafa.studio.ASSISTANT_PANEL_CLOSED"
    const val ACTION_BROWSER_MINIMIZED = "com.abuelwafa.studio.BROWSER_PANEL_MINIMIZED"
    const val ACTION_BROWSER_CLOSED = "com.abuelwafa.studio.BROWSER_PANEL_CLOSED"
    const val HOME_URL = "https://www.google.com/"
    const val SEARCH_URL = "https://www.google.com/search?q="
    const val MAX_DOWNLOAD_BYTES = 100L * 1024 * 1024
    @Volatile private var configuredDataDirectorySuffix: String? = null

    fun sanitize(name: String): String {
      val cleaned = name.replace(Regex("[^A-Za-z0-9._-]"), "_").trimStart('.').take(80)
      return if (cleaned.isEmpty()) "model.glb" else cleaned
    }

    fun blockedHost(host: String?): Boolean {
      val h = host?.lowercase()?.trim('[', ']') ?: return true
      if (h == "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")
        || h.endsWith(".lan") || h.endsWith(".home") || h.endsWith(".home.arpa")
        || !h.contains('.') && !h.contains(':')) return true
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
