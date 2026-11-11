package com.abuelwafa.studio

import android.content.pm.ApplicationInfo
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.InputDevice
import android.view.MotionEvent
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.util.Locale

class MainActivity : TauriActivity() {
  private var eventSequence = 0L
  private val lastSampleUptimeByStream = mutableMapOf<String, Long>()
  private val loggedCapabilityKeys = mutableSetOf<String>()
  private var lastFingerEvent: EventStamp? = null
  private var lastStylusEvent: EventStamp? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    hideStatusBarUntilSwiped()
    window.decorView.post { hideStatusBarUntilSwiped() }
    if (isDebugBuild()) {
      Log.i(
        PALM_DIAGNOSTICS_TAG,
        "started sdk=${Build.VERSION.SDK_INT} manufacturer=${Build.MANUFACTURER} model=${Build.MODEL}"
      )
    }
  }

  override fun onResume() {
    super.onResume()
    hideStatusBarUntilSwiped()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideStatusBarUntilSwiped()
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    if (isDebugBuild() && isTouchAction(event.actionMasked)) {
      val route = when {
        event.actionMasked != MotionEvent.ACTION_MOVE -> "touch"
        hasToolType(event, MotionEvent.TOOL_TYPE_STYLUS) -> "stylus-move"
        event.pointerCount > 1 -> "multi-touch-move"
        else -> "touch-move"
      }
      logMotionEvent(route, event)
    }
    return super.dispatchTouchEvent(event)
  }

  override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
    if (isDebugBuild() && event.isFromSource(InputDevice.SOURCE_STYLUS)) {
      when (event.actionMasked) {
        MotionEvent.ACTION_HOVER_ENTER,
        MotionEvent.ACTION_HOVER_EXIT -> logMotionEvent("stylus-hover", event)
        MotionEvent.ACTION_HOVER_MOVE -> logMotionEvent("stylus-hover-move", event)
      }
    }
    return super.dispatchGenericMotionEvent(event)
  }

  private fun logMotionEvent(route: String, event: MotionEvent) {
    val sequence = ++eventSequence
    val receivedUptime = SystemClock.uptimeMillis()
    val inputDevice = InputDevice.getDevice(event.deviceId)
    logInputCapabilitiesOnce(sequence, event, inputDevice)

    val eventTypes = (0 until event.pointerCount)
      .map { event.getToolType(it) }
      .toSet()
    val correlation = correlateEvent(sequence, event, receivedUptime, eventTypes)
    if (!shouldLogEvent(route, event, receivedUptime)) return

    val canceledFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ((event.flags and MotionEvent.FLAG_CANCELED) != 0).toString()
    } else {
      "unavailable_api_${Build.VERSION.SDK_INT}"
    }
    val classification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      event.classification
    } else {
      null
    }
    val pointers = (0 until event.pointerCount).joinToString(separator = ";") { index ->
      pointerDetails(event, index, inputDevice)
    }
    val maskedAction = MotionEvent.actionToString(event.actionMasked)

    Log.i(
      PALM_DIAGNOSTICS_TAG,
      "seq=$sequence receivedUptimeMs=$receivedUptime eventTimeMs=${event.eventTime} " +
        "downTimeMs=${event.downTime} sdk=${Build.VERSION.SDK_INT} route=$route " +
        "action=${MotionEvent.actionToString(event.action)} actionMasked=$maskedAction " +
        "actionIndex=${event.actionIndex} source=0x${event.source.toString(16)} " +
        "deviceId=${event.deviceId} pointerCount=${event.pointerCount} " +
        "flags=0x${event.flags.toString(16)} " +
        "canceledFlag=$canceledFlag classification=${classification ?: "unavailable"} " +
        "buttonState=${event.buttonState} metaState=${event.metaState} " +
        "historySize=${event.historySize} $correlation pointers=[$pointers]"
    )
  }

  private fun shouldLogEvent(route: String, event: MotionEvent, now: Long): Boolean {
    return when (event.actionMasked) {
      MotionEvent.ACTION_DOWN,
      MotionEvent.ACTION_POINTER_DOWN,
      MotionEvent.ACTION_POINTER_UP,
      MotionEvent.ACTION_UP,
      MotionEvent.ACTION_CANCEL,
      MotionEvent.ACTION_HOVER_ENTER,
      MotionEvent.ACTION_HOVER_EXIT -> true
      MotionEvent.ACTION_MOVE,
      MotionEvent.ACTION_HOVER_MOVE -> {
        val streamKey = "${event.deviceId}:${event.source}:$route"
        val previous = lastSampleUptimeByStream[streamKey]
        if (previous != null && now - previous < SAMPLE_INTERVAL_MS) {
          false
        } else {
          lastSampleUptimeByStream[streamKey] = now
          true
        }
      }
      else -> false
    }
  }

  private fun correlateEvent(
    sequence: Long,
    event: MotionEvent,
    receivedUptime: Long,
    eventTypes: Set<Int>
  ): String {
    val hasFinger = MotionEvent.TOOL_TYPE_FINGER in eventTypes
    val hasStylus = MotionEvent.TOOL_TYPE_STYLUS in eventTypes ||
      MotionEvent.TOOL_TYPE_ERASER in eventTypes
    val eventTime = event.eventTime

    if (hasFinger && hasStylus) {
      val stamp = EventStamp(sequence, eventTime, receivedUptime)
      lastFingerEvent = stamp
      lastStylusEvent = stamp
      return "nearPeer=mixed-pointers"
    }

    val previousPeer = when {
      hasFinger -> lastStylusEvent
      hasStylus -> lastFingerEvent
      else -> null
    }
    val peerName = when {
      hasFinger -> "stylus"
      hasStylus -> "finger"
      else -> "other"
    }
    val eventDelta = previousPeer?.let { kotlin.math.abs(eventTime - it.eventTimeMs) }
    val receiveDelta = previousPeer?.let {
      kotlin.math.abs(receivedUptime - it.receivedUptimeMs)
    }
    val correlation = if (
      previousPeer != null &&
      eventDelta != null &&
      eventDelta <= CORRELATION_WINDOW_MS
    ) {
      "nearPeer=$peerName#${previousPeer.sequence}" +
        "(eventDeltaMs=$eventDelta,receiveDeltaMs=$receiveDelta)"
    } else {
      "nearPeer=none"
    }

    val currentStamp = EventStamp(sequence, eventTime, receivedUptime)
    if (hasFinger) lastFingerEvent = currentStamp
    if (hasStylus) lastStylusEvent = currentStamp
    return correlation
  }

  private fun logInputCapabilitiesOnce(
    sequence: Long,
    event: MotionEvent,
    inputDevice: InputDevice?
  ) {
    val key = "${event.deviceId}:0x${event.source.toString(16)}"
    if (!loggedCapabilityKeys.add(key)) return

    if (inputDevice == null) {
      Log.i(
        PALM_DIAGNOSTICS_TAG,
        "capabilities seq=$sequence deviceId=${event.deviceId} " +
          "source=0x${event.source.toString(16)} inputDevice=unavailable"
      )
      return
    }

    val ranges = MOTION_AXES.joinToString(separator = ";") { axis ->
      val range = inputDevice.getMotionRange(axis.value, event.source)
      if (range == null) {
        "${axis.name}=unavailable"
      } else {
        "${axis.name}=${format(range.min)}..${format(range.max)}" +
          "(flat=${format(range.flat)},fuzz=${format(range.fuzz)}," +
          "resolution=${format(range.resolution)})"
      }
    }
    Log.i(
      PALM_DIAGNOSTICS_TAG,
      "capabilities seq=$sequence deviceId=${event.deviceId} " +
        "inputSources=0x${inputDevice.sources.toString(16)} " +
        "supportsStylus=${inputDevice.supportsSource(InputDevice.SOURCE_STYLUS)} " +
        "supportsTouchscreen=${inputDevice.supportsSource(InputDevice.SOURCE_TOUCHSCREEN)} " +
        "virtual=${inputDevice.isVirtual} source=0x${event.source.toString(16)} ranges=[$ranges] " +
        "tiltX=unavailable_standard_api tiltY=unavailable_standard_api"
    )
  }

  private fun pointerDetails(event: MotionEvent, index: Int, inputDevice: InputDevice?): String {
    val source = event.source
    fun axis(name: String, axis: Int, readValue: () -> Float): String {
      val range = inputDevice?.getMotionRange(axis, source) ?: return "$name=unavailable"
      val value = runCatching(readValue).getOrNull() ?: return "$name=unavailable"
      return "$name=${format(value)}[${format(range.min)}..${format(range.max)}]"
    }

    return "id=${event.getPointerId(index)}:${toolName(event.getToolType(index))}" +
      ",pressure=${axis("pressure", MotionEvent.AXIS_PRESSURE) { event.getPressure(index) }}" +
      ",size=${axis("size", MotionEvent.AXIS_SIZE) { event.getSize(index) }}" +
      ",touchMajor=${axis("touchMajor", MotionEvent.AXIS_TOUCH_MAJOR) { event.getTouchMajor(index) }}" +
      ",touchMinor=${axis("touchMinor", MotionEvent.AXIS_TOUCH_MINOR) { event.getTouchMinor(index) }}" +
      ",toolMajor=${axis("toolMajor", MotionEvent.AXIS_TOOL_MAJOR) { event.getToolMajor(index) }}" +
      ",toolMinor=${axis("toolMinor", MotionEvent.AXIS_TOOL_MINOR) { event.getToolMinor(index) }}" +
      ",orientation=${axis("orientation", MotionEvent.AXIS_ORIENTATION) { event.getOrientation(index) }}" +
      ",tilt=${axis("tilt", MotionEvent.AXIS_TILT) { event.getAxisValue(MotionEvent.AXIS_TILT, index) }}" +
      ",distance=${axis("distance", MotionEvent.AXIS_DISTANCE) { event.getAxisValue(MotionEvent.AXIS_DISTANCE, index) }}" +
      ",tiltX=unavailable_standard_api,tiltY=unavailable_standard_api"
  }

  private fun isTouchAction(action: Int): Boolean = when (action) {
    MotionEvent.ACTION_DOWN,
    MotionEvent.ACTION_POINTER_DOWN,
    MotionEvent.ACTION_POINTER_UP,
    MotionEvent.ACTION_UP,
    MotionEvent.ACTION_CANCEL,
    MotionEvent.ACTION_MOVE -> true
    else -> false
  }

  private fun hasToolType(event: MotionEvent, type: Int): Boolean =
    (0 until event.pointerCount).any { event.getToolType(it) == type }

  private fun format(value: Float): String =
    String.format(Locale.US, "%.3f", value)

  private fun toolName(type: Int): String = when (type) {
    MotionEvent.TOOL_TYPE_FINGER -> "finger"
    MotionEvent.TOOL_TYPE_STYLUS -> "stylus"
    MotionEvent.TOOL_TYPE_ERASER -> "eraser"
    MotionEvent.TOOL_TYPE_MOUSE -> "mouse"
    else -> "unknown:$type"
  }

  private data class EventStamp(
    val sequence: Long,
    val eventTimeMs: Long,
    val receivedUptimeMs: Long
  )

  private fun isDebugBuild(): Boolean =
    applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0

  private fun hideStatusBarUntilSwiped() {
    WindowInsetsControllerCompat(window, window.decorView).apply {
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      hide(WindowInsetsCompat.Type.statusBars())
    }
  }

  companion object {
    private const val PALM_DIAGNOSTICS_TAG = "AEW_PALM_DIAG"
    private const val SAMPLE_INTERVAL_MS = 100L
    private const val CORRELATION_WINDOW_MS = 1000L
    private val MOTION_AXES = listOf(
      MotionAxis(MotionEvent.AXIS_PRESSURE, "pressure"),
      MotionAxis(MotionEvent.AXIS_SIZE, "size"),
      MotionAxis(MotionEvent.AXIS_TOUCH_MAJOR, "touchMajor"),
      MotionAxis(MotionEvent.AXIS_TOUCH_MINOR, "touchMinor"),
      MotionAxis(MotionEvent.AXIS_TOOL_MAJOR, "toolMajor"),
      MotionAxis(MotionEvent.AXIS_TOOL_MINOR, "toolMinor"),
      MotionAxis(MotionEvent.AXIS_ORIENTATION, "orientation"),
      MotionAxis(MotionEvent.AXIS_TILT, "tilt"),
      MotionAxis(MotionEvent.AXIS_DISTANCE, "distance")
    )
  }

  private data class MotionAxis(val value: Int, val name: String)
}
