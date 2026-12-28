package com.abuelwafa.studio

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfRenderer
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.view.Gravity
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.VelocityTracker
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import android.widget.OverScroller
import android.content.Context
import java.io.File
import java.util.LinkedHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Isolated stage-one viewer. The existing WebView reader remains underneath and unchanged. */
class NativePdfReaderActivity : Activity() {
  private var reader: NativePdfSurfaceView? = null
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

    val surface = NativePdfSurfaceView(this, file, initialPage) { page, count ->
      pageLabel.text = "$page / $count"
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
    surface.setErrorListener { message ->
      runOnUiThread {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
      }
    }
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

/**
 * Native touch/scroll/zoom surface. PdfRenderer and all page rasterization plus Surface drawing run on
 * one dedicated worker; the UI thread only tracks gestures and advances Android's native fling.
 */
private class NativePdfSurfaceView(
  context: Context,
  private val file: File,
  initialPage: Int,
  private val onPageChanged: (page: Int, count: Int) -> Unit,
) : SurfaceView(context), SurfaceHolder.Callback {
  private data class PageSize(val width: Int, val height: Int)

  private val worker: ExecutorService = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "NativePdfRaster").apply { isDaemon = true }
  }
  private val frameQueued = AtomicBoolean(false)
  private val cache = LinkedHashMap<Int, Bitmap>(6, 0.75f, true)
  private val pageSizes = mutableListOf<PageSize>()
  private val prefixPageHeights = mutableListOf<Float>()
  private val fling = OverScroller(context)
  private val pagePaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private var renderer: PdfRenderer? = null
  private var descriptor: ParcelFileDescriptor? = null
  private var bitmapBytes = 0L
  @Volatile private var surfaceReady = false
  @Volatile private var initialized = false
  @Volatile private var released = false
  private var errorListener: ((String) -> Unit)? = null
  @Volatile private var activePage = initialPage
  private val initialPageRequested = initialPage
  private var initialPositionApplied = false
  private var velocityTracker: VelocityTracker? = null
  private var lastTouchX = 0f
  private var lastTouchY = 0f
  private var scaling = false
  @Volatile private var zoom = 1f
  @Volatile private var scrollXpx = 0f
  @Volatile private var scrollYpx = 0f
  @Volatile private var frameWidth = 0
  @Volatile private var frameHeight = 0
  @Volatile private var totalContentHeight = 0f
  @Volatile private var totalContentWidth = 0f

  private val scaleDetector = android.view.ScaleGestureDetector(context, object : android.view.ScaleGestureDetector.SimpleOnScaleGestureListener() {
    override fun onScaleBegin(detector: android.view.ScaleGestureDetector): Boolean {
      scaling = true
      fling.forceFinished(true)
      return true
    }

    override fun onScale(detector: android.view.ScaleGestureDetector): Boolean {
      val previous = zoom
      val next = (previous * detector.scaleFactor).coerceIn(MIN_ZOOM, MAX_ZOOM)
      if (next == previous) return true
      val factor = next / previous
      scrollYpx = ((scrollYpx + detector.focusY) * factor - detector.focusY).coerceAtLeast(0f)
      scrollXpx = ((scrollXpx + detector.focusX - frameWidth / 2f) * factor
        - (detector.focusX - frameWidth / 2f))
      zoom = next
      clampScroll()
      requestFrame()
      return true
    }

    override fun onScaleEnd(detector: android.view.ScaleGestureDetector) {
      postDelayed({ scaling = false; requestFrame() }, SCALE_END_SETTLE_MS)
    }
  })

  init {
    holder.addCallback(this)
    holder.setFormat(android.graphics.PixelFormat.OPAQUE)
    isFocusable = true
    setBackgroundColor(Color.rgb(14, 22, 35))
    worker.execute { openDocument(initialPage) }
  }

  fun setErrorListener(listener: (String) -> Unit) {
    errorListener = listener
  }

  private fun openDocument(requestedPage: Int) {
    try {
      descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
      renderer = PdfRenderer(descriptor!!)
      val pdf = renderer!!
      for (index in 0 until pdf.pageCount) {
        val page = pdf.openPage(index)
        pageSizes.add(PageSize(page.width, page.height))
        page.close()
        prefixPageHeights.add((prefixPageHeights.lastOrNull() ?: 0f) + pageSizes.last().height)
      }
      initialized = true
      activePage = requestedPage.coerceIn(1, pdf.pageCount)
      post {
        applyInitialPagePosition()
        onPageChanged(activePage, pdf.pageCount)
        requestFrame()
      }
    } catch (_: Exception) {
      post { errorListener?.invoke("تعذر قراءة PDF في العارض الأصلي. قد يكون محميًا أو غير مدعوم.") }
    }
  }

  override fun surfaceCreated(holder: SurfaceHolder) {
    surfaceReady = true
    requestFrame()
  }

  override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
    frameWidth = width
    frameHeight = height
    applyInitialPagePosition()
    requestFrame()
  }

  override fun surfaceDestroyed(holder: SurfaceHolder) {
    surfaceReady = false
  }

  fun zoomBy(factor: Float) {
    val next = (zoom * factor).coerceIn(MIN_ZOOM, MAX_ZOOM)
    if (next == zoom) return
    val centerY = frameHeight / 2f
    val centerX = frameWidth / 2f
    val ratio = next / zoom
    scrollYpx = ((scrollYpx + centerY) * ratio - centerY).coerceAtLeast(0f)
    scrollXpx = scrollXpx * ratio
    zoom = next
    clampScroll()
    requestFrame()
  }

  override fun onTouchEvent(event: MotionEvent): Boolean {
    scaleDetector.onTouchEvent(event)
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        fling.forceFinished(true)
        velocityTracker?.recycle()
        velocityTracker = VelocityTracker.obtain()
        velocityTracker?.addMovement(event)
        lastTouchX = event.x
        lastTouchY = event.y
        scaling = false
        return true
      }
      MotionEvent.ACTION_POINTER_DOWN -> {
        velocityTracker?.addMovement(event)
        return true
      }
      MotionEvent.ACTION_MOVE -> {
        velocityTracker?.addMovement(event)
        if (event.pointerCount == 1 && !scaleDetector.isInProgress && !scaling) {
          scrollXpx += lastTouchX - event.x
          scrollYpx += lastTouchY - event.y
          clampScroll()
          requestFrame()
        }
        lastTouchX = event.x
        lastTouchY = event.y
        return true
      }
      MotionEvent.ACTION_POINTER_UP -> {
        velocityTracker?.addMovement(event)
        lastTouchX = event.getX(if (event.actionIndex == 0) 1 else 0)
        lastTouchY = event.getY(if (event.actionIndex == 0) 1 else 0)
        return true
      }
      MotionEvent.ACTION_UP -> {
        velocityTracker?.addMovement(event)
        if (!scaleDetector.isInProgress && !scaling) {
          velocityTracker?.computeCurrentVelocity(1000, MAX_FLING_VELOCITY)
          val velocityY = -(velocityTracker?.yVelocity ?: 0f).roundToInt()
          if (kotlin.math.abs(velocityY) > MIN_FLING_VELOCITY) {
            fling.fling(
              0, scrollYpx.roundToInt(), 0, velocityY,
              0, 0, 0, maxScrollY().roundToInt(),
            )
            postOnAnimation(flingFrame)
          }
        }
        velocityTracker?.recycle()
        velocityTracker = null
        requestFrame()
        return true
      }
      MotionEvent.ACTION_CANCEL -> {
        velocityTracker?.recycle()
        velocityTracker = null
        requestFrame()
        return true
      }
    }
    return true
  }

  private val flingFrame = object : Runnable {
    override fun run() {
      if (!fling.computeScrollOffset()) return
      scrollYpx = fling.currY.toFloat()
      clampScroll()
      requestFrame()
      postOnAnimation(this)
    }
  }

  private fun requestFrame() {
    if (released || !surfaceReady || !initialized || !frameQueued.compareAndSet(false, true)) return
    runCatching {
      worker.execute {
        try {
          do {
            renderAndDrawFrame()
          } while (frameQueued.getAndSet(false))
        } finally {
          frameQueued.set(false)
          if (!released && surfaceReady && initialized) {
            // A touch may land as the worker clears the queued bit.
            if (frameQueued.get()) requestFrame()
          }
        }
      }
    }.onFailure { frameQueued.set(false) }
  }

  private fun renderAndDrawFrame() {
    if (!surfaceReady || !initialized || frameWidth <= 0 || frameHeight <= 0) return
    val pdf = renderer ?: return
    val scale = baseScale() * zoom
    val visibleTop = scrollYpx
    val visibleBottom = visibleTop + frameHeight
    val firstVisible = pageAt(visibleTop).coerceAtLeast(0)
    val wanted = LinkedHashSet<Int>()
    var pageIndex = firstVisible
    while (pageIndex < pageSizes.size && pageTop(pageIndex) < visibleBottom) {
      wanted.add(pageIndex)
      pageIndex++
    }
    if (firstVisible > 0) wanted.add(firstVisible - 1)
    if (pageIndex < pageSizes.size) wanted.add(pageIndex)

    wanted.forEach { index -> ensureRendered(pdf, index, scale) }
    drawSurface(wanted, scale, visibleTop, visibleBottom)

    val center = visibleTop + frameHeight / 2f
    val current = pageAt(center).coerceIn(0, pageSizes.lastIndex) + 1
    if (current != activePage) {
      activePage = current
      post { onPageChanged(current, pageSizes.size) }
    }
  }

  private fun ensureRendered(pdf: PdfRenderer, index: Int, requestedScale: Float) {
    val old = cache[index]
    val oldScale = renderedScale[index]
    if (old != null && oldScale != null && oldScale >= requestedScale * 0.85f) return
    val size = pageSizes[index]
    val safeScale = bitmapScale(size, requestedScale)
    val width = max(1, (size.width * safeScale).roundToInt())
    val height = max(1, (size.height * safeScale).roundToInt())
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    bitmap.eraseColor(Color.WHITE)
    val page = pdf.openPage(index)
    try {
      page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
    } finally {
      page.close()
    }
    cache.put(index, bitmap)?.let { previous ->
      bitmapBytes -= previous.allocationByteCount
      previous.recycle()
    }
    renderedScale[index] = safeScale
    bitmapBytes += bitmap.allocationByteCount
    trimCache(index)
  }

  private val renderedScale = mutableMapOf<Int, Float>()

  private fun drawSurface(wanted: Set<Int>, scale: Float, visibleTop: Float, visibleBottom: Float) {
    val canvas = try { holder.lockCanvas() } catch (_: Exception) { null } ?: return
    try {
      canvas.drawColor(Color.rgb(14, 22, 35))
      wanted.forEach { index ->
        val size = pageSizes[index]
        val left = (frameWidth - size.width * scale) / 2f - scrollXpx
        val top = pageTop(index)
        val bottom = top + size.height * scale
        if (bottom < visibleTop || top > visibleBottom) return@forEach
        val destination = RectF(left, top - scrollYpx, left + size.width * scale, bottom - scrollYpx)
        canvas.drawRect(destination, whitePagePaint)
        cache[index]?.let { bitmap -> canvas.drawBitmap(bitmap, null, destination, pagePaint) }
      }
    } catch (_: Exception) {
      // A surface can be removed while a frame is being submitted.
    } finally {
      runCatching { holder.unlockCanvasAndPost(canvas) }
    }
  }

  private fun trimCache(keep: Int) {
    val maxBytes = MAX_BITMAP_CACHE_BYTES
    val iterator = cache.entries.iterator()
    while ((cache.size > MAX_CACHED_PAGES || bitmapBytes > maxBytes) && iterator.hasNext()) {
      val entry = iterator.next()
      if (entry.key == keep) continue
      iterator.remove()
      renderedScale.remove(entry.key)
      bitmapBytes -= entry.value.allocationByteCount
      entry.value.recycle()
    }
  }

  private fun bitmapScale(size: PageSize, requestedScale: Float): Float {
    val maxSideScale = MAX_BITMAP_SIDE / max(size.width, size.height).toFloat()
    val maxAreaScale = kotlin.math.sqrt(MAX_BITMAP_PIXELS / (size.width.toDouble() * size.height)).toFloat()
    return min(requestedScale, min(maxSideScale, maxAreaScale)).coerceAtLeast(0.05f)
  }

  private fun baseScale(): Float {
    val widest = pageSizes.maxOfOrNull { it.width }?.toFloat() ?: 1f
    return ((frameWidth - dp(24)).coerceAtLeast(1) / widest).coerceAtLeast(0.01f)
  }

  private fun pageTop(index: Int): Float {
    if (index <= 0) return 0f
    return (prefixPageHeights.getOrNull(index - 1) ?: 0f) * baseScale() * zoom + dp(PAGE_GAP_DP) * index
  }

  private fun pageAt(contentY: Float): Int {
    var low = 0
    var high = pageSizes.lastIndex.coerceAtLeast(0)
    while (low < high) {
      val middle = (low + high + 1) / 2
      if (pageTop(middle) <= contentY) low = middle else high = middle - 1
    }
    return low
  }

  private fun applyInitialPagePosition() {
    if (initialPositionApplied || !initialized || frameWidth <= 0 || frameHeight <= 0) return
    scrollYpx = pageTop(initialPageRequested.coerceIn(1, pageSizes.size) - 1).coerceAtLeast(0f)
    initialPositionApplied = true
  }

  private fun maxScrollY(): Float = (totalHeight() - frameHeight).coerceAtLeast(0f)

  private fun totalHeight(): Float {
    val points = prefixPageHeights.lastOrNull() ?: 0f
    val gaps = (pageSizes.size - 1).coerceAtLeast(0)
    totalContentHeight = points * baseScale() * zoom + dp(PAGE_GAP_DP) * gaps
    totalContentWidth = (pageSizes.maxOfOrNull { it.width } ?: 0) * baseScale() * zoom
    return totalContentHeight
  }

  private fun maxHorizontalOffset(): Float = ((totalContentWidth - frameWidth).coerceAtLeast(0f) / 2f)

  private fun clampScroll() {
    totalHeight()
    scrollYpx = scrollYpx.coerceIn(0f, maxScrollY())
    val horizontalLimit = maxHorizontalOffset()
    scrollXpx = scrollXpx.coerceIn(-horizontalLimit, horizontalLimit)
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

  fun release() {
    if (released) return
    released = true
    surfaceReady = false
    fling.forceFinished(true)
    velocityTracker?.recycle()
    velocityTracker = null
    worker.execute {
      cache.values.forEach { it.recycle() }
      cache.clear()
      renderedScale.clear()
      renderer?.close()
      renderer = null
      descriptor?.close()
      descriptor = null
    }
    worker.shutdown()
  }

  private val whitePagePaint = Paint().apply { color = Color.WHITE }

  private fun ceil(value: Float): Int = kotlin.math.ceil(value).toInt()

  companion object {
    private const val MIN_ZOOM = 0.6f
    private const val MAX_ZOOM = 5f
    private const val PAGE_GAP_DP = 10
    private const val MAX_CACHED_PAGES = 4
    private const val MAX_BITMAP_CACHE_BYTES = 96L * 1024L * 1024L
    private const val MAX_BITMAP_PIXELS = 12_000_000
    private const val MAX_BITMAP_SIDE = 8192
    private const val MIN_FLING_VELOCITY = 90
    private const val MAX_FLING_VELOCITY = 16_000f
    private const val SCALE_END_SETTLE_MS = 80L
  }
}
