package com.abuelwafa.studio

import org.json.JSONObject

internal data class NativeAnnotationValueChange(
  val objectId: String,
  val before: JSONObject?,
  val after: JSONObject?,
)

/** Produces one stable, canonical change set for a native annotation gesture. */
internal fun nativeAnnotationValueChanges(
  before: List<JSONObject>,
  after: List<JSONObject>,
): List<NativeAnnotationValueChange> {
  val beforeById = before.associateBy { it.optString("id") }
  val afterById = after.associateBy { it.optString("id") }
  val ids = linkedSetOf<String>().apply {
    before.forEach { add(it.optString("id")) }
    after.forEach { add(it.optString("id")) }
  }
  return ids.mapNotNull { id ->
    val previous = beforeById[id]
    val next = afterById[id]
    if (previous?.toString() == next?.toString()) null
    else NativeAnnotationValueChange(
      objectId = id,
      before = previous?.let { JSONObject(it.toString()) },
      after = next?.let { JSONObject(it.toString()) },
    )
  }
}
