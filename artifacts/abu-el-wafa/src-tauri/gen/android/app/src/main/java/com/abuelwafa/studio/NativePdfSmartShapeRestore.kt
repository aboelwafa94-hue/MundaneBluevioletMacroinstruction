package com.abuelwafa.studio

import org.json.JSONObject

internal data class NativePdfSmartShapeRestore(
  val pageIndex: Int,
  val objectId: String,
  val originalJson: String,
  val recognizedJson: String,
  val expiresAtUptimeMillis: Long,
)

internal fun canRestoreNativePdfSmartShape(
  candidate: NativePdfSmartShapeRestore?,
  currentObjectId: String?,
  currentAnnotationJson: String?,
  nowUptimeMillis: Long,
): Boolean {
  if (candidate == null || currentObjectId == null || currentAnnotationJson == null ||
    nowUptimeMillis >= candidate.expiresAtUptimeMillis
  ) return false
  return currentObjectId == candidate.objectId && currentAnnotationJson == candidate.recognizedJson
}
