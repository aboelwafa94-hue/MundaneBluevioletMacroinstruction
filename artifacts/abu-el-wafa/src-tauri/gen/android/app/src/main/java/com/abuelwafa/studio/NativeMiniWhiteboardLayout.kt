package com.abuelwafa.studio

import android.graphics.RectF
import kotlin.math.max
import kotlin.math.min

internal data class NativeMiniWhiteboardSpec(
  val id: String,
  val page: Int,
  val anchorY: Float,
  val anchorRatio: Float?,
  val height: Float,
  val collapsed: Boolean,
  val order: Int,
)

internal data class NativeMiniWhiteboardPlacement(
  val spec: NativeMiniWhiteboardSpec,
  val anchorY: Float,
  val displayTop: Float,
  val displayHeight: Float,
)

internal data class NativeMiniWhiteboardSegment(
  val sourceTop: Float,
  val sourceBottom: Float,
  val displayTop: Float,
)

internal data class NativeMiniWhiteboardFlow(
  val segments: List<NativeMiniWhiteboardSegment>,
  val extensions: List<NativeMiniWhiteboardPlacement>,
  val height: Float,
)

internal data class NativeMiniWhiteboardScreenBounds(
  val id: String,
  val page: Int,
  val rect: RectF,
  val rotation: Float,
  val pageWidth: Int,
  val pageHeight: Int,
)

internal object NativeMiniWhiteboardLayout {
  const val COLLAPSED_HEIGHT = 20f

  fun flow(pageHeight: Float, extensions: List<NativeMiniWhiteboardSpec>): NativeMiniWhiteboardFlow {
    val safeHeight = pageHeight.takeIf { it.isFinite() && it > 0f } ?: 1f
    val ordered = extensions
      .map { spec ->
        spec to (spec.anchorRatio?.takeIf(Float::isFinite)?.coerceIn(0f, 1f)?.times(safeHeight)
          ?: spec.anchorY.takeIf(Float::isFinite)?.coerceIn(0f, safeHeight) ?: 0f)
      }
      .sortedWith(compareBy<Pair<NativeMiniWhiteboardSpec, Float>> { it.second }.thenBy { it.first.order })
    val segments = mutableListOf<NativeMiniWhiteboardSegment>()
    val placed = mutableListOf<NativeMiniWhiteboardPlacement>()
    var sourceCursor = 0f
    var displayCursor = 0f
    ordered.forEach { (spec, anchorY) ->
      if (anchorY > sourceCursor) {
        segments.add(NativeMiniWhiteboardSegment(sourceCursor, anchorY, displayCursor))
        displayCursor += anchorY - sourceCursor
        sourceCursor = anchorY
      }
      val displayHeight = if (spec.collapsed) COLLAPSED_HEIGHT else spec.height.coerceIn(24f, 4096f)
      placed.add(NativeMiniWhiteboardPlacement(spec, anchorY, displayCursor, displayHeight))
      displayCursor += displayHeight
    }
    if (sourceCursor < safeHeight) {
      segments.add(NativeMiniWhiteboardSegment(sourceCursor, safeHeight, displayCursor))
      displayCursor += safeHeight - sourceCursor
    }
    return NativeMiniWhiteboardFlow(segments, placed, max(1f, displayCursor))
  }

  fun sourceYAtDisplayY(displayY: Float, flow: NativeMiniWhiteboardFlow): Float {
    val y = displayY.takeIf(Float::isFinite)?.coerceIn(0f, flow.height) ?: 0f
    flow.segments.firstOrNull { segment ->
      y >= segment.displayTop && y <= segment.displayTop + segment.sourceBottom - segment.sourceTop
    }?.let { segment ->
      return segment.sourceTop + y - segment.displayTop
    }
    flow.extensions.firstOrNull { y >= it.displayTop && y <= it.displayTop + it.displayHeight }?.let {
      return it.anchorY
    }
    val nearest = flow.extensions.minByOrNull {
      min(kotlin.math.abs(y - it.displayTop), kotlin.math.abs(y - it.displayTop - it.displayHeight))
    }
    return nearest?.anchorY ?: min(y, flow.segments.lastOrNull()?.sourceBottom ?: y)
  }
}
