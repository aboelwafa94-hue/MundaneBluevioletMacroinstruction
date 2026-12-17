package com.abuelwafa.studio

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Base64
import android.content.pm.ApplicationInfo
import android.os.Handler
import android.os.Looper
import android.os.Build
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.RandomAccessFile

/**
 * The only bridge between the app screen and the Scientific Browser. It is attached to the app's own
 * WebView (local pages only) and is never attached to the browser's WebView.
 * It can: open approved websites, clear the isolated assistant-site profile, and list/read/discard staged files.
 */
class SciBrowserBridge(private val context: Context, private val webView: WebView) {
  @JavascriptInterface
  fun open(url: String?, focusedPanel: Boolean, width: Int, height: Int, x: Int, y: Int) {
    if (!trusted()) return
    val target = url?.takeIf { it.isNotBlank() }
    if (target != null) {
      val uri = Uri.parse(target)
      val scheme = uri.scheme?.lowercase()
      if ((scheme != "http" && scheme != "https") || SciBrowserActivity.blockedHost(uri.host)) return
    }
    val intent = Intent(context, SciBrowserActivity::class.java)
    intent.putExtra(SciBrowserActivity.EXTRA_FOCUSED_PANEL, focusedPanel)
    putPanelBounds(intent, width, height, x, y)
    if (target != null) {
      intent.putExtra(SciBrowserActivity.EXTRA_URL, target)
    }
    context.startActivity(intent)
  }

  @JavascriptInterface
  fun openAssistant(url: String?, focusedPanel: Boolean, width: Int, height: Int, x: Int, y: Int): Boolean {
    if (!trusted()) return false
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
      Toast.makeText(context, "حفظ جلسات المواقع يحتاج Android 9 أو أحدث.", Toast.LENGTH_LONG).show()
      return false
    }
    val target = url?.takeIf { it.isNotBlank() } ?: return false
    val uri = Uri.parse(target)
    if (uri.scheme?.lowercase() != "https" || uri.userInfo != null || uri.host?.contains(':') != false
      || uri.host?.contains('.') != true || SciBrowserActivity.blockedHost(uri.host)) return false
    val intent = Intent(context, AssistantBrowserActivity::class.java).apply {
      putExtra(SciBrowserActivity.EXTRA_URL, target)
      putExtra(SciBrowserActivity.EXTRA_FOCUSED_PANEL, focusedPanel)
      putExtra(SciBrowserActivity.EXTRA_ASSISTANT_PANEL, true)
      putPanelBounds(this, width, height, x, y)
    }
    return try {
      context.startActivity(intent)
      true
    } catch (_: Exception) {
      false
    }
  }

  private fun putPanelBounds(intent: Intent, width: Int, height: Int, x: Int, y: Int) {
    if (width > 0) intent.putExtra(SciBrowserActivity.EXTRA_PANEL_WIDTH, width)
    if (height > 0) intent.putExtra(SciBrowserActivity.EXTRA_PANEL_HEIGHT, height)
    if (x >= 0) intent.putExtra(SciBrowserActivity.EXTRA_PANEL_X, x)
    if (y >= 0) intent.putExtra(SciBrowserActivity.EXTRA_PANEL_Y, y)
  }

  @JavascriptInterface
  fun assistantWebsiteStorageSupported(): Boolean = trusted() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

  @JavascriptInterface
  fun clearAssistantWebsiteData(): Boolean {
    if (!trusted()) return false
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false
    val intent = Intent(context, AssistantBrowserActivity::class.java).apply {
      putExtra(SciBrowserActivity.EXTRA_CLEAR_ASSISTANT_DATA, true)
    }
    return try {
      context.startActivity(intent)
      true
    } catch (_: Exception) {
      false
    }
  }

  @JavascriptInterface
  fun listStaged(): String {
    if (!trusted()) return "[]"
    val array = JSONArray()
    stagingDir(context).listFiles()?.filter { it.isFile && !it.name.endsWith(".part") }?.sortedBy { it.lastModified() }?.forEach {
      array.put(JSONObject().put("fileName", it.name).put("size", it.length()))
    }
    return array.toString()
  }

  /** Base64 of at most 1 MB starting at offset, so a large model never crosses the bridge in one call. */
  @JavascriptInterface
  fun readStagedChunk(fileName: String, offset: Double, length: Int): String {
    if (!trusted()) return ""
    val file = resolve(fileName) ?: return ""
    val count = length.coerceIn(0, 1024 * 1024)
    val start = offset.toLong()
    if (start < 0 || start >= file.length()) return ""
    val bytes = ByteArray(minOf(count.toLong(), file.length() - start).toInt())
    RandomAccessFile(file, "r").use { it.seek(start); it.readFully(bytes) }
    return Base64.encodeToString(bytes, Base64.NO_WRAP)
  }

  @JavascriptInterface
  fun discardStaged(fileName: String) {
    if (!trusted()) return
    resolve(fileName)?.delete()
  }

  /**
   * addJavascriptInterface is visible to every frame, so each call checks that the page currently shown in the app
   * WebView is the app's own origin. If the app WebView ever showed a remote page, browser and staging operations do nothing.
   */
  private fun trusted(): Boolean {
    var host: String? = null
    var scheme: String? = null
    val latch = CountDownLatch(1)
    Handler(Looper.getMainLooper()).post {
      val uri = webView.url?.let { android.net.Uri.parse(it) }
      host = uri?.host
      scheme = uri?.scheme
      latch.countDown()
    }
    if (!latch.await(1, TimeUnit.SECONDS)) return false
    if (host == "tauri.localhost" && (scheme == "http" || scheme == "https")) return true
    val debuggable = context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
    return debuggable && host == "localhost"
  }

  private fun resolve(fileName: String): File? {
    if (fileName != SciBrowserActivity.sanitize(fileName)) return null
    val dir = stagingDir(context)
    val file = File(dir, fileName)
    return if (file.isFile && file.canonicalFile.parentFile == dir.canonicalFile) file else null
  }

  companion object {
    fun stagingDir(context: Context): File = File(context.filesDir, "browser-downloads")
  }
}
