package com.abuelwafa.studio

import android.content.pm.ApplicationInfo
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.InputDevice
import android.view.MotionEvent
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var lastMultiPointerMoveLogMs = 0L

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    if (isDebugBuild()) {
      Log.i(
        PALM_DIAGNOSTICS_TAG,
        "started sdk=${Build.VERSION.SDK_INT} manufacturer=${Build.MANUFACTURER} model=${Build.MODEL}"
      )
    }
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    logTouchEvent(event)
    return super.dispatchTouchEvent(event)
  }

  override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
    if (
      isDebugBuild() &&
      event.isFromSource(InputDevice.SOURCE_STYLUS) &&
      (event.actionMasked == MotionEvent.ACTION_HOVER_ENTER ||
        event.actionMasked == MotionEvent.ACTION_HOVER_EXIT)
    ) {
      logMotionEvent("stylus-hover", event)
    }
    return super.dispatchGenericMotionEvent(event)
  }

  private fun logTouchEvent(event: MotionEvent) {
    if (!isDebugBuild()) return

    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN,
      MotionEvent.ACTION_POINTER_DOWN,
      MotionEvent.ACTION_POINTER_UP,
      MotionEvent.ACTION_UP,
      MotionEvent.ACTION_CANCEL -> logMotionEvent("touch", event)
      MotionEvent.ACTION_MOVE -> {
        if (event.pointerCount < 2) return
        val now = SystemClock.uptimeMillis()
        if (now - lastMultiPointerMoveLogMs < MULTI_POINTER_MOVE_LOG_INTERVAL_MS) return
        lastMultiPointerMoveLogMs = now
        logMotionEvent("multi-touch-move", event)
      }
    }
  }

  private fun logMotionEvent(route: String, event: MotionEvent) {
    val apiSupportsCanceledFlag = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
    val canceled = apiSupportsCanceledFlag &&
      (event.flags and MotionEvent.FLAG_CANCELED) != 0
    val classification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      event.classification
    } else {
      -1
    }
    val pointers = (0 until event.pointerCount).joinToString(separator = ",") { index ->
      "id=${event.getPointerId(index)}:${toolName(event.getToolType(index))}"
    }

    Log.i(
      PALM_DIAGNOSTICS_TAG,
      "sdk=${Build.VERSION.SDK_INT} route=$route action=${MotionEvent.actionToString(event.action)} " +
        "actionIndex=${event.actionIndex} source=0x${event.source.toString(16)} " +
        "flags=0x${event.flags.toString(16)} canceled=$canceled classification=$classification " +
        "pointers=[$pointers]"
    )
  }

  private fun toolName(type: Int): String = when (type) {
    MotionEvent.TOOL_TYPE_FINGER -> "finger"
    MotionEvent.TOOL_TYPE_STYLUS -> "stylus"
    MotionEvent.TOOL_TYPE_ERASER -> "eraser"
    MotionEvent.TOOL_TYPE_MOUSE -> "mouse"
    else -> "unknown:$type"
  }

  private fun isDebugBuild(): Boolean =
    applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0

  companion object {
    private const val PALM_DIAGNOSTICS_TAG = "AEW_PALM_DIAG"
    private const val MULTI_POINTER_MOVE_LOG_INTERVAL_MS = 250L
  }
}
