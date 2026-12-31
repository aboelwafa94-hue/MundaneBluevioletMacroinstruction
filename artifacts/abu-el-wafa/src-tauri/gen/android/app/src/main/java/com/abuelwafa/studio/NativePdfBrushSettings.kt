package com.abuelwafa.studio

internal data class NativePdfBrushRenderProfile(
  val widthScale: Float = 1f,
  val opacityScale: Float = 1f,
  val outerWidthScale: Float = 0f,
  val outerOpacity: Float = 0f,
  val centerWidthScale: Float = 0f,
  val centerOpacity: Float = 0f,
  val dashOnScale: Float = 0f,
  val dashOffScale: Float = 0f,
  val trackCount: Int = 0,
  val trackOffsetScale: Float = 0f,
  val trackWidthScale: Float = 0f,
  val trackOpacity: Float = 0f,
  val nibAngleDegrees: Float? = null,
)

/** Map stable Brush Studio preset IDs to deterministic native stroke behavior. */
internal fun nativePdfBrushRenderProfile(presetId: String?, baseBrush: String): NativePdfBrushRenderProfile {
  return when (presetId) {
    "solid-line", "ink-pen" -> NativePdfBrushRenderProfile()
    "drawing-pen" ->
      NativePdfBrushRenderProfile(widthScale = 1.04f, opacityScale = 0.96f, nibAngleDegrees = 34f)
    "writing-pen", "classic-fountain", "arabic-naskh" ->
      NativePdfBrushRenderProfile(widthScale = 1.04f, opacityScale = 0.96f, nibAngleDegrees = 42f)
    "fineliner", "extra-fine-tip", "arabic-retouch" ->
      NativePdfBrushRenderProfile(widthScale = 0.58f, opacityScale = 0.98f)
    "ballpoint-pen" ->
      NativePdfBrushRenderProfile(widthScale = 0.78f, opacityScale = 0.92f, centerWidthScale = 0.12f, centerOpacity = 0.34f)
    "rollerball-pen" ->
      NativePdfBrushRenderProfile(widthScale = 0.82f, opacityScale = 0.86f, outerWidthScale = 1.14f, outerOpacity = 0.22f)
    "gel-pen" ->
      NativePdfBrushRenderProfile(widthScale = 0.96f, opacityScale = 0.98f, centerWidthScale = 0.32f, centerOpacity = 0.32f)
    "brush-pen" ->
      NativePdfBrushRenderProfile(widthScale = 1.08f, opacityScale = 0.86f, trackCount = 2, trackOffsetScale = 0.17f, trackWidthScale = 0.07f, trackOpacity = 0.3f, nibAngleDegrees = 38f)
    "art-marker", "art-marker-rotation" ->
      NativePdfBrushRenderProfile(widthScale = 1.04f, opacityScale = 0.94f, nibAngleDegrees = if (presetId == "art-marker-rotation") 22f else 20f)
    "gradient-line" ->
      NativePdfBrushRenderProfile(widthScale = 0.62f, opacityScale = 0.92f, outerWidthScale = 1.65f, outerOpacity = 0.32f)
    "hb-pencil" ->
      NativePdfBrushRenderProfile(widthScale = 0.72f, opacityScale = 0.56f, dashOnScale = 0.7f, dashOffScale = 0.35f)
    "2b-pencil" ->
      NativePdfBrushRenderProfile(widthScale = 0.92f, opacityScale = 0.76f, centerWidthScale = 0.14f, centerOpacity = 0.28f)
    "6b-pencil" ->
      NativePdfBrushRenderProfile(widthScale = 1.22f, opacityScale = 0.86f, trackCount = 2, trackOffsetScale = 0.2f, trackWidthScale = 0.13f, trackOpacity = 0.28f)
    "art-pencil" ->
      NativePdfBrushRenderProfile(widthScale = 1.02f, opacityScale = 0.68f, trackCount = 2, trackOffsetScale = 0.18f, trackWidthScale = 0.09f, trackOpacity = 0.32f)
    "charcoal-stick" ->
      NativePdfBrushRenderProfile(widthScale = 1.48f, opacityScale = 0.5f, dashOnScale = 0.42f, dashOffScale = 0.32f, trackCount = 2, trackOffsetScale = 0.22f, trackWidthScale = 0.24f, trackOpacity = 0.3f)
    "crayon-stick" ->
      NativePdfBrushRenderProfile(widthScale = 1.25f, opacityScale = 0.58f, dashOnScale = 0.56f, dashOffScale = 0.38f, trackCount = 2, trackOffsetScale = 0.28f, trackWidthScale = 0.14f, trackOpacity = 0.36f)
    "textured-brush" ->
      NativePdfBrushRenderProfile(widthScale = 1.18f, opacityScale = 0.64f, dashOnScale = 0.48f, dashOffScale = 0.34f, trackCount = 2, trackOffsetScale = 0.36f, trackWidthScale = 0.11f, trackOpacity = 0.31f)
    "grain-brush" ->
      NativePdfBrushRenderProfile(widthScale = 0.9f, opacityScale = 0.72f, dashOnScale = 0.26f, dashOffScale = 0.48f)
    "hatching" ->
      NativePdfBrushRenderProfile(widthScale = 0.68f, opacityScale = 0.8f, dashOnScale = 0.32f, dashOffScale = 0.3f)
    "round-brush", "round-paint-brush", "arabic-free" ->
      NativePdfBrushRenderProfile(widthScale = 1f, opacityScale = 0.88f, trackCount = 2, trackOffsetScale = 0.28f, trackWidthScale = 0.07f, trackOpacity = 0.24f)
    "pressure-hard-edge" -> NativePdfBrushRenderProfile(widthScale = 1f, opacityScale = 0.98f)
    "pressure-soft-edge" ->
      NativePdfBrushRenderProfile(widthScale = 0.75f, opacityScale = 0.72f, outerWidthScale = 1.55f, outerOpacity = 0.18f)
    "square-gradient" ->
      NativePdfBrushRenderProfile(widthScale = 0.78f, opacityScale = 0.84f, outerWidthScale = 1.5f, outerOpacity = 0.36f)
    "flat-paint-brush" ->
      NativePdfBrushRenderProfile(widthScale = 1.5f, opacityScale = 0.84f)
    "chalk" ->
      NativePdfBrushRenderProfile(widthScale = 0.9f, opacityScale = 0.55f, dashOnScale = 0.55f, dashOffScale = 0.35f, trackCount = 2, trackOffsetScale = 0.32f, trackWidthScale = 0.16f, trackOpacity = 0.55f)
    "shallow-mark" ->
      NativePdfBrushRenderProfile(widthScale = 0.8f, opacityScale = 0.22f, outerWidthScale = 1.3f, outerOpacity = 0.18f)
    "dry-streak" ->
      NativePdfBrushRenderProfile(widthScale = 1f, opacityScale = 0.5f, dashOnScale = 0.7f, dashOffScale = 0.42f, trackCount = 2, trackOffsetScale = 0.36f, trackWidthScale = 0.12f, trackOpacity = 0.42f)
    "worn-out-brush" ->
      NativePdfBrushRenderProfile(widthScale = 0.9f, opacityScale = 0.6f, dashOnScale = 0.56f, dashOffScale = 0.44f, trackCount = 2, trackOffsetScale = 0.36f, trackWidthScale = 0.12f, trackOpacity = 0.42f)
    "water-mark-outline" ->
      NativePdfBrushRenderProfile(widthScale = 0.72f, opacityScale = 0.62f, outerWidthScale = 1.35f, outerOpacity = 0.17f, dashOnScale = 0.7f, dashOffScale = 0.28f)
    "watercolor-paint", "arabic-smudge" ->
      NativePdfBrushRenderProfile(widthScale = 0.8f, opacityScale = 0.42f, outerWidthScale = 1.3f, outerOpacity = 0.24f, trackCount = 2, trackOffsetScale = 0.18f, trackWidthScale = 0.12f, trackOpacity = 0.22f)
    "saturated" ->
      NativePdfBrushRenderProfile(widthScale = 0.9f, opacityScale = 0.78f, outerWidthScale = 0.8f, outerOpacity = 0.5f, trackCount = 2, trackOffsetScale = 0.18f, trackWidthScale = 0.12f, trackOpacity = 0.35f)
    "blend-1" ->
      NativePdfBrushRenderProfile(widthScale = 0.9f, opacityScale = 0.25f, outerWidthScale = 1.3f, outerOpacity = 0.24f)
    "blend-2" ->
      NativePdfBrushRenderProfile(widthScale = 0.9f, opacityScale = 0.36f, outerWidthScale = 1.3f, outerOpacity = 0.24f)
    "blend-3" ->
      NativePdfBrushRenderProfile(widthScale = 1.05f, opacityScale = 0.42f, outerWidthScale = 1.5f, outerOpacity = 0.22f, dashOnScale = 0.5f, dashOffScale = 0.45f)
    "fluffy" ->
      NativePdfBrushRenderProfile(widthScale = 1.9f, opacityScale = 0.12f, outerWidthScale = 1.35f, outerOpacity = 0.18f, trackCount = 2, trackOffsetScale = 0.5f, trackWidthScale = 0.16f, trackOpacity = 0.22f)
    "synthetic-brush" ->
      NativePdfBrushRenderProfile(widthScale = 0.9f, opacityScale = 0.52f, trackCount = 2, trackOffsetScale = 0.21f, trackWidthScale = 0.055f, trackOpacity = 0.62f)
    "hair-1" ->
      NativePdfBrushRenderProfile(widthScale = 0.55f, opacityScale = 0.7f, trackCount = 2, trackOffsetScale = 0.18f, trackWidthScale = 0.1f, trackOpacity = 0.7f)
    "hair-2" ->
      NativePdfBrushRenderProfile(widthScale = 0.55f, opacityScale = 0.7f, trackCount = 3, trackOffsetScale = 0.34f, trackWidthScale = 0.075f, trackOpacity = 0.7f)
    "hair-strands" ->
      NativePdfBrushRenderProfile(widthScale = 0.55f, opacityScale = 0.7f, trackCount = 5, trackOffsetScale = 0.42f, trackWidthScale = 0.055f, trackOpacity = 0.7f)
    "arabic-ruqah" ->
      NativePdfBrushRenderProfile(widthScale = 0.92f, opacityScale = 0.96f, nibAngleDegrees = 32f)
    "arabic-diwani" ->
      NativePdfBrushRenderProfile(widthScale = 0.82f, opacityScale = 0.9f, nibAngleDegrees = 48f)
    "arabic-thuluth" ->
      NativePdfBrushRenderProfile(widthScale = 1.2f, opacityScale = 0.96f, nibAngleDegrees = 35f)
    "arabic-nastaliq" ->
      NativePdfBrushRenderProfile(widthScale = 1.08f, opacityScale = 0.92f, nibAngleDegrees = 28f)
    "arabic-ends" ->
      NativePdfBrushRenderProfile(widthScale = 0.78f, opacityScale = 0.94f, nibAngleDegrees = 38f)
    "arabic-powder" ->
      NativePdfBrushRenderProfile(widthScale = 0.9f, opacityScale = 0.62f, dashOnScale = 0.42f, dashOffScale = 0.32f, trackCount = 2, trackOffsetScale = 0.3f, trackWidthScale = 0.12f, trackOpacity = 0.38f)
    else -> NativePdfBrushRenderProfile(
      widthScale = if (baseBrush == "pencil") 0.92f else 1f,
      opacityScale = 1f,
    )
  }
}

internal fun nativePdfFilterStrokePoint(
  previousX: Float,
  previousY: Float,
  nextX: Float,
  nextY: Float,
  smoothing: Int,
  stabilizer: String,
  speedPreset: String,
  lowLatency: Boolean,
  handwritingEnhancement: Boolean = false,
): Pair<Float, Float> {
  if (!previousX.isFinite() || !previousY.isFinite() || !nextX.isFinite() || !nextY.isFinite()) {
    return nextX to nextY
  }
  val speed = when (speedPreset) {
    "balanced" -> 0.06f
    "precise" -> 0.12f
    else -> 0f
  }
  val stabilization = when (stabilizer) {
    "medium" -> 0.07f
    "high" -> 0.16f
    else -> 0f
  }
  val smoothingFactor = smoothing.coerceIn(0, 100) / 100f * 0.62f
  val enhancement = if (handwritingEnhancement) 0.08f else 0f
  val latencyTradeoff = if (lowLatency) 0f else 0.08f
  val alpha = (1f - minOf(0.8f, speed + stabilization + smoothingFactor + enhancement + latencyTradeoff)).coerceAtLeast(0.2f)
  return (previousX + (nextX - previousX) * alpha) to (previousY + (nextY - previousY) * alpha)
}
