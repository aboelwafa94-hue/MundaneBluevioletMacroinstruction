---
name: Mini Whiteboard controls and resizing
description: Toolbar placement and motion rules for Mini Whiteboard creation, settings, and resizing.
---

Keep the Mini Whiteboard's top edge fixed when resizing. Increasing its height must move only content below the space downward; never shift the source content above it. Disable browser scroll anchoring for the duration of a resize so the viewport does not compensate by moving the page.

Keep the Mini Whiteboard activation shortcut in the first bottom-left toolbar opening. Put its settings/management control in the second opening and use a Mini-specific icon rather than a generic settings gear.

**Why:** the user needs to extend writing space while keeping the question above stationary, and wants activation easy to reach without mixing it with settings.

**How to apply:** preserve the extension's page-space anchor while changing only its height; verify the page-flow offsets above and below. Keep activation and settings in their requested toolbar openings. Use frame-synchronized resizing and brief reduced-motion-aware visual feedback, without animating ink strokes or delaying stylus input.
