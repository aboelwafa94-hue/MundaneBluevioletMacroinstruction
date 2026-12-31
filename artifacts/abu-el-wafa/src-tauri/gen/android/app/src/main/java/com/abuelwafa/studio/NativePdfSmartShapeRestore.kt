package com.abuelwafa.studio

import org.json.JSONObject

internal data class NativePdfSmartShapeRestore(
  val pageIndex: Int,
  val objectId: String,
  val original: JSONObject,
  val recognized: JSONObject,
  val expiresAtUptimeMillis: Long,
)

internal fun canRestoreNativePdfSmartShape(
  candidate: NativePdfSmartShapeRestore?,
  currentAnnotation: JSONObject?,
  nowUptimeMillis: Long,
): Boolean {
  if (candidate == null || currentAnnotation == null ||
    nowUptimeMillis >= candidate.expiresAtUptimeMillis
  ) return false
  return currentAnnotation.optString("id") == candidate.objectId &&
    currentAnnotation.toString() == candidate.recognized.toString()
}
