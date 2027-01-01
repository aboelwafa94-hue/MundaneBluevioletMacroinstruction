package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NativePdfSourcePageReferencesTest {
  @Test
  fun validReferencesConvertToZeroBasedPageIndices() {
    assertEquals(
      mapOf(0 to 3, 4 to 0),
      NativePdfSourcePageReferences.parse("""{"1":4,"5":1}""", boardPageCount = 6, sourcePageCount = 8),
    )
  }

  @Test
  fun outOfRangeAndMalformedReferencesAreIgnored() {
    assertEquals(
      mapOf(1 to 2),
      NativePdfSourcePageReferences.parse("""{"0":1,"2":3,"9":4,"3":0,"4":"5"}""", boardPageCount = 4, sourcePageCount = 4),
    )
    assertTrue(NativePdfSourcePageReferences.parse("not json", 4, 4).isEmpty())
    assertTrue(NativePdfSourcePageReferences.parse("""{"1":1}""", 0, 4).isEmpty())
  }

  @Test
  fun referenceCountAndSerializedSizeAreBounded() {
    val oversizedCount = (1..NativePdfSourcePageReferences.MAX_REFERENCES + 1)
      .joinToString(prefix = "{", postfix = "}") { "\"$it\":1" }
    assertTrue(
      NativePdfSourcePageReferences.parse(oversizedCount, NativePdfSourcePageReferences.MAX_REFERENCES + 2, 1).isEmpty(),
    )
    assertTrue(
      NativePdfSourcePageReferences.parse(" ".repeat(NativePdfSourcePageReferences.MAX_JSON_CHARS + 1), 4, 4).isEmpty(),
    )
  }
}
