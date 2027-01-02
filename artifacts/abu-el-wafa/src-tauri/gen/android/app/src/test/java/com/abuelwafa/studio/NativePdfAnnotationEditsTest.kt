package com.abuelwafa.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class NativePdfAnnotationEditsTest {
  @Test
  fun groupedNativeMoveProducesOneChangePerChangedObjectAndPreservesValues() {
    val first = annotation("first", 10.0)
    val second = annotation("second", 20.0)
    val untouched = annotation("untouched", 30.0)
    val after = listOf(
      annotation("first", 15.0),
      annotation("second", 25.0),
      annotation("untouched", 30.0),
    )

    val changes = nativeAnnotationValueChanges(listOf(first, second, untouched), after)

    assertEquals(listOf("first", "second"), changes.map { it.objectId })
    assertEquals(10.0, changes[0].before?.getDouble("x") ?: Double.NaN, 0.0)
    assertEquals(15.0, changes[0].after?.getDouble("x") ?: Double.NaN, 0.0)
    assertEquals(20.0, changes[1].before?.getDouble("x") ?: Double.NaN, 0.0)
    assertEquals(25.0, changes[1].after?.getDouble("x") ?: Double.NaN, 0.0)
  }

  @Test
  fun annotationDiffTracksAddedAndDeletedObjectsForUndo() {
    val changes = nativeAnnotationValueChanges(
      listOf(annotation("removed", 10.0)),
      listOf(annotation("added", 20.0)),
    )

    assertEquals(listOf("removed", "added"), changes.map { it.objectId })
    assertEquals(null, changes[0].after)
    assertEquals(null, changes[1].before)
  }

  private fun annotation(id: String, x: Double) = JSONObject()
    .put("id", id)
    .put("type", "pen")
    .put("x", x)
    .put("y", 40.0)
}
