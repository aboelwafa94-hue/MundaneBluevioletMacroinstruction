---
name: Mini Whiteboard controls and resizing
description: Toolbar placement and motion rules for Mini Whiteboard creation, settings, and resizing.
---

Keep the Mini Whiteboard's top edge fixed when resizing. Increasing its height must move only content below the space downward; never shift the source content above it. Disable browser scroll anchoring for the duration of a resize so the viewport does not compensate by moving the page.

Allow an open Mini Whiteboard to shrink below its original 72-unit starting height. Dragging below the usable minimum collapses it to a small, accessible handle at its original anchor; keep its last expanded height and ink unchanged. Drag the handle down to reopen and reveal the same ink. Collapse is never deletion.

Keep the Mini Whiteboard activation shortcut in the first bottom-left toolbar opening. Put its settings/management control in the second opening and use a Mini-specific icon rather than a generic settings gear.

Keep the resize hit area at its existing 20 CSS pixels while showing only a narrow visual grip. User-provided background images must cover the extension as it grows while retaining aspect ratio; prefer cropping over distortion.

**Why:** the user needs to extend writing space while keeping the question above stationary, and wants activation easy to reach without mixing it with settings.

**How to apply:** preserve the extension's page-space anchor while changing only its height; verify the page-flow offsets above and below. Keep activation and settings in their requested toolbar openings. Use frame-synchronized resizing and brief reduced-motion-aware visual feedback, without animating ink strokes or delaying stylus input.
