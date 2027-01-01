package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NativePdfViewportMemoryBudgetTest {
  @Test
  fun oneViewportKeepsTheExistingPageAndAnnotationCacheLimits() {
    val budget = nativePdfViewportMemoryBudget(1)

    assertEquals(96L * NativePdfViewportMemoryBudgetDefaults.MIB, budget.pageBitmapsBytes)
    assertEquals(24L * NativePdfViewportMemoryBudgetDefaults.MIB, budget.annotationBitmapsBytes)
  }

  @Test
  fun multipleViewportsShareTheWorkspaceCeilingWithoutChangingSinglePaneDefaults() {
    for (count in 1..16) {
      val budget = nativePdfViewportMemoryBudget(count)
      assertTrue(budget.pageBitmapsBytes > 0L)
      assertTrue(budget.annotationBitmapsBytes > 0L)
      assertTrue(budget.totalBytes <= NativePdfViewportMemoryBudgetDefaults.WORKSPACE_BYTES / count)
      assertTrue(budget.totalBytes <= NativePdfViewportMemoryBudgetDefaults.PER_VIEWPORT_BYTES)
    }
  }

  @Test
  fun invalidViewportCountsStillProduceAValidSingleViewportBudget() {
    assertEquals(nativePdfViewportMemoryBudget(1), nativePdfViewportMemoryBudget(0))
    assertEquals(nativePdfViewportMemoryBudget(1), nativePdfViewportMemoryBudget(-4))
  }
}
