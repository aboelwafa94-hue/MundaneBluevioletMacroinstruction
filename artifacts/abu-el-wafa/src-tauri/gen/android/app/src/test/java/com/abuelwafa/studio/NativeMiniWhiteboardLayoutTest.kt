package com.abuelwafa.studio

import org.junit.Assert.assertEquals
import org.junit.Test

class NativeMiniWhiteboardLayoutTest {
  @Test
  fun preservesSourceSegmentsAndPlacesMultipleBoardsAtNormalizedAnchors() {
    val flow = NativeMiniWhiteboardLayout.flow(
      1000f,
      listOf(
        NativeMiniWhiteboardSpec("late", 1, 850f, 0.67f, 180f, false, 0),
        NativeMiniWhiteboardSpec("early", 1, 300f, 0.25f, 120f, false, 1),
      ),
    )

    assertEquals(1300f, flow.height, 0.001f)
    assertEquals(250f, flow.extensions[0].anchorY, 0.001f)
    assertEquals(250f, flow.extensions[0].displayTop, 0.001f)
    assertEquals(790f, flow.extensions[1].displayTop, 0.001f)
    assertEquals(670f, flow.extensions[1].anchorY, 0.001f)
    assertEquals(670f, flow.segments.last().sourceTop, 0.001f)
  }

  @Test
  fun collapsedBoardUsesTheExistingTwentyPointStrip() {
    val flow = NativeMiniWhiteboardLayout.flow(
      400f,
      listOf(NativeMiniWhiteboardSpec("collapsed", 1, 200f, null, 360f, true, 0)),
    )

    assertEquals(420f, flow.height, 0.001f)
    assertEquals(20f, flow.extensions.single().displayHeight, 0.001f)
    assertEquals(200f, NativeMiniWhiteboardLayout.sourceYAtDisplayY(205f, flow), 0.001f)
    assertEquals(205f, NativeMiniWhiteboardLayout.sourceYAtDisplayY(225f, flow), 0.001f)
  }
}
