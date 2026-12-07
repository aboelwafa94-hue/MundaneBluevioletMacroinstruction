---
name: Mini Whiteboard resizing
description: Position and motion rules when Mini Whiteboard spaces are created or resized within PDF pages.
---

Keep the Mini Whiteboard's top edge fixed when resizing. Increasing its height must move only content below the space downward; never shift the source content above it. Disable browser scroll anchoring for the duration of a resize so the viewport does not compensate by moving the page.

**Why:** the user needs to extend writing space while keeping the question above stationary and the next question below reachable.

**How to apply:** preserve the extension's page-space anchor while changing only its height; verify the page-flow offsets above and below. Use frame-synchronized resizing and brief reduced-motion-aware visual feedback, without animating ink strokes or delaying stylus input.
