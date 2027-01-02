package com.abuelwafa.studio

import org.json.JSONArray
import org.json.JSONObject

/** Merges durable native edits into the export snapshot without acknowledging or mutating storage. */
internal object NativePdfExportJournal {
  fun mergePageAnnotations(
    snapshot: List<JSONObject>,
    pendingJson: String,
    docId: String,
    layer: String,
    pageNumber: Int,
  ): List<JSONObject> {
    require(docId.isNotBlank() && pageNumber > 0) { "Export annotation target is invalid." }
    require(layer == "page" || layer == "board") { "Export annotation layer is invalid." }

    val objects = linkedMapOf<String, JSONObject>()
    snapshot.forEach { annotation ->
      val id = annotation.optString("id")
      require(id.isNotBlank()) { "An annotation has no stable ID." }
      objects[id] = JSONObject(annotation.toString())
    }

    val entries = JSONArray(pendingJson)
    for (index in 0 until entries.length()) {
      val entry = entries.optJSONObject(index) ?: error("Native annotation journal entry is invalid.")
      if (entry.optString("docId") != docId
        || entry.optInt("page", -1) != pageNumber
        || entry.optString("layer", "page") != layer
      ) continue

      val operation = entry.optString("operation", "upsert")
      val objectId = entry.optString("objectId").ifBlank {
        entry.optJSONObject("object")?.optString("id").orEmpty()
      }
      require(objectId.isNotBlank()) { "Native annotation journal object ID is missing." }
      when (operation) {
        "delete" -> objects.remove(objectId)
        "upsert" -> {
          val annotation = entry.optJSONObject("object")
            ?: error("Native annotation journal update has no annotation.")
          require(annotation.optString("id") == objectId) {
            "Native annotation journal update ID does not match its object."
          }
          objects[objectId] = JSONObject(annotation.toString())
        }
        else -> error("Native annotation journal operation is not supported.")
      }
    }
    return objects.values.toList()
  }
}
