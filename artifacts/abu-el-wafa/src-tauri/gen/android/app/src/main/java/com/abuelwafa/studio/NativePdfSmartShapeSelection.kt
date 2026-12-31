package com.abuelwafa.studio

internal data class NativePdfSmartShapeInkStyle(
  val tool: String,
  val annotationType: String,
  val color: String,
  val width: Float,
  val brush: String,
  val brushPresetId: String?,
  val opacity: Float,
  val pressureSensitivity: Int,
)

internal fun nativePdfSmartShapeResumeTool(annotationType: String, brush: String): String = when {
  annotationType == "highlight" || brush == "marker" -> "highlight"
  brush == "pencil" || brush == "pencil-2b" -> "pencil"
  else -> "pen"
}
