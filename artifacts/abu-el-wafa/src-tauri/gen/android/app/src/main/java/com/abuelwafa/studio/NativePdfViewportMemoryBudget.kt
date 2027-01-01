package com.abuelwafa.studio

internal data class NativePdfViewportMemoryBudget(
  val pageBitmapsBytes: Long,
  val annotationBitmapsBytes: Long,
) {
  val totalBytes: Long
    get() = pageBitmapsBytes + annotationBitmapsBytes
}

internal fun nativePdfViewportMemoryBudget(viewportCount: Int): NativePdfViewportMemoryBudget {
  val count = viewportCount.coerceAtLeast(1)
  val perViewportCap = minOf(
    NativePdfViewportMemoryBudgetDefaults.PER_VIEWPORT_BYTES,
    NativePdfViewportMemoryBudgetDefaults.WORKSPACE_BYTES / count,
  )
  val pageBytes = (perViewportCap * NativePdfViewportMemoryBudgetDefaults.PAGE_BITMAP_SHARE)
    .toLong()
  return NativePdfViewportMemoryBudget(
    pageBitmapsBytes = pageBytes,
    annotationBitmapsBytes = perViewportCap - pageBytes,
  )
}

internal object NativePdfViewportMemoryBudgetDefaults {
  const val PAGE_BITMAP_SHARE = 0.8
  const val MIB = 1024L * 1024L
  const val PER_VIEWPORT_BYTES = 120L * MIB
  const val WORKSPACE_BYTES = 512L * MIB
}
