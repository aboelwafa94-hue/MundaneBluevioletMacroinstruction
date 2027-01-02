package com.abuelwafa.studio

import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class NativePdfExternalSessionStoreTest {
  @get:Rule
  val temporaryFolder = TemporaryFolder()

  @Test
  fun compactionAppliesUpsertsAndDeletesToCanonicalPageSnapshot() {
    val directory = temporaryFolder.newFolder()
    val snapshot = File(directory, "annotations.jsonl")
    val journal = File(directory, "operations.jsonl")
    val initial = JSONObject()
      .put("page", 1)
      .put("objects", JSONArray().put(annotation("keep", 10)).put(annotation("remove", 20)))
    snapshot.writeText(initial.toString() + "\n")
    NativePdfExternalSessionStore.appendOperation(
      journal, 1, "operation-1", "upsert", "keep", annotation("keep", 50),
    )
    NativePdfExternalSessionStore.appendOperation(
      journal, 1, "operation-2", "delete", "remove", null,
    )
    NativePdfExternalSessionStore.appendOperation(
      journal, 2, "operation-3", "upsert", "new", annotation("new", 70),
    )

    NativePdfExternalSessionStore.compact(snapshot, journal)

    val pages = snapshot.readLines().filter { it.isNotBlank() }.map(::JSONObject).associateBy { it.getInt("page") }
    assertEquals(2, pages.size)
    val firstPage = pages.getValue(1).getJSONArray("objects")
    assertEquals(1, firstPage.length())
    assertEquals("keep", firstPage.getJSONObject(0).getString("id"))
    assertEquals(50, firstPage.getJSONObject(0).getInt("x"))
    assertEquals("new", pages.getValue(2).getJSONArray("objects").getJSONObject(0).getString("id"))
    assertEquals(0L, journal.length())
  }

  @Test
  fun sharedSessionKeyIsStableForSameUriAndContentButChangesWithContent() {
    val uri = "content://provider/document/42"
    val first = "a".repeat(64)
    val other = "b".repeat(64)

    assertEquals(
      NativePdfExternalSessionStore.sessionId(uri, first),
      NativePdfExternalSessionStore.sessionId(uri, first),
    )
    assertNotEquals(
      NativePdfExternalSessionStore.sessionId(uri, first),
      NativePdfExternalSessionStore.sessionId(uri, other),
    )
  }

  private fun annotation(id: String, x: Int) = JSONObject()
    .put("id", id)
    .put("type", "pen")
    .put("x", x)
    .put("y", 10)
}
