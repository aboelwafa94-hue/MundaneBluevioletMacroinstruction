package com.abuelwafa.studio

import kotlin.math.abs

internal data class NativePdfBookTurnOffsets(
  val outgoingX: Float,
  val incomingX: Float,
)

internal fun nativePdfBookPageTop(pageHeight: Float, frameHeight: Float, scaleY: Float): Float? {
  if (!pageHeight.isFinite() || pageHeight <= 0f || !frameHeight.isFinite()
    || frameHeight < 0f || !scaleY.isFinite() || scaleY <= 0f
  ) return null
  return (frameHeight - pageHeight * scaleY) / 2f
}

internal fun resolveNativePdfBookPageDelta(
  deltaX: Float,
  deltaY: Float,
  elapsedMs: Long,
  swipeDistancePx: Float,
  readingDirection: String = "rtl",
): Int? {
  if (!deltaX.isFinite() || !deltaY.isFinite() || !swipeDistancePx.isFinite()
    || swipeDistancePx <= 0f || elapsedMs < 0L || elapsedMs >= 250L
    || abs(deltaX) <= swipeDistancePx || abs(deltaY) >= swipeDistancePx * 2f
    || readingDirection !in setOf("ltr", "rtl")
  ) return null

  return when {
    deltaX > 0f -> if (readingDirection == "rtl") 1 else -1
    else -> if (readingDirection == "rtl") -1 else 1
  }
}

internal fun nativePdfBookTurnOffsets(
  progress: Float,
  width: Float,
  pageDelta: Int,
): NativePdfBookTurnOffsets? {
  if (!progress.isFinite() || progress !in 0f..1f || !width.isFinite() || width <= 0f
    || pageDelta !in setOf(-1, 1)
  ) return null
  val distance = width * progress
  return if (pageDelta > 0) {
    NativePdfBookTurnOffsets(-distance, width - distance)
  } else {
    NativePdfBookTurnOffsets(distance, -width + distance)
  }
}
