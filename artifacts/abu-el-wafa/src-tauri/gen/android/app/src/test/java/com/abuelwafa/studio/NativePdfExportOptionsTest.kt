package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Test

class NativePdfExportOptionsTest {
  @Test
  fun parsesArabicAndLatinCommaSeparatedRangesWithoutDuplicates() {
    assertEquals(
      listOf(1, 2, 3, 5, 8, 9),
      NativePdfExportOptions.parsePageRange("1-3، 5, 8-9, 2", 10),
    )
  }

  @Test(expected = IllegalArgumentException::class)
  fun rejectsPagesOutsideTheDocument() {
    NativePdfExportOptions.parsePageRange("2-11", 10)
  }

  @Test(expected = IllegalArgumentException::class)
  fun rejectsReversedRanges() {
    NativePdfExportOptions.parsePageRange("5-2", 10)
  }

  @Test
  fun mergesPendingNativeUpsertsAndDeletesOnlyForTheExportedPageAndLayer() {
    val snapshot = listOf(
      annotation("keep", "pen"),
      annotation("replace", "pen"),
      annotation("delete", "pen"),
    )
    val journal = JSONArray()
      .put(journalEntry("doc-a", "page", 1, "upsert", "replace", annotation("replace", "text")))
      .put(journalEntry("doc-a", "page", 1, "delete", "delete", null))
      .put(journalEntry("doc-a", "page", 2, "upsert", "wrong-page", annotation("wrong-page", "pen")))
      .put(journalEntry("doc-b", "page", 1, "upsert", "wrong-doc", annotation("wrong-doc", "pen")))
      .put(journalEntry("doc-a", "board", 1, "upsert", "wrong-layer", annotation("wrong-layer", "pen")))

    val merged = NativePdfExportJournal.mergePageAnnotations(
      snapshot,
      journal.toString(),
      "doc-a",
      "page",
      1,
    )

    assertEquals(listOf("keep", "replace"), merged.map { it.getString("id") })
    assertEquals("text", merged.last().getString("type"))
    assertEquals(3, snapshot.size)
  }

  private fun annotation(id: String, type: String) = JSONObject()
    .put("id", id)
    .put("type", type)

  private fun journalEntry(
    docId: String,
    layer: String,
    page: Int,
    operation: String,
    objectId: String,
    annotation: JSONObject?,
  ) = JSONObject()
    .put("id", "operation-$objectId")
    .put("docId", docId)
    .put("layer", layer)
    .put("page", page)
    .put("operation", operation)
    .put("objectId", objectId)
    .apply { if (annotation != null) put("object", annotation) }
}
