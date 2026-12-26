---
name: Mini Whiteboard controls and resizing
description: Toolbar placement and motion rules for Mini Whiteboard creation, settings, and resizing.
---

Keep the Mini Whiteboard's top edge fixed when resizing. Increasing its height must move only content below the space downward; never shift the source content above it. Disable browser scroll anchoring for the duration of a resize so the viewport does not compensate by moving the page.

Keep the resize viewport lock through the final height update and its layout commit. Pointer-up can batch the last height change with the resize-end state; releasing the lock in that same event lets the final layout restore an outdated page anchor and move content above the board. Ignore browser-generated scroll events while locked, then refresh the saved page anchor from the final layout before releasing.

Allow an open Mini Whiteboard to shrink below its original 72-unit starting height. Dragging below the usable minimum collapses it to a small, accessible handle at its original anchor; keep its last expanded height and ink unchanged. Drag the handle down to reopen and reveal the same ink. Collapse is never deletion.

Keep the Mini Whiteboard activation shortcut in the first bottom-left toolbar opening. Put its settings/management control in the second opening and use a Mini-specific icon rather than a generic settings gear.

Keep the resize hit area at 44 CSS pixels while showing only a narrow visual grip. Let each Mini Whiteboard background image choose Cover (crop, preserve aspect ratio), Contain (show the whole image), Stretch (fill and distort), or Original size; default to Cover and keep the selected fit in live rendering and PDF export.

**Why:** the user needs to extend writing space while keeping the question above stationary, and wants activation easy to reach without mixing it with settings. The user also asked for control over how uploaded images fit the Mini Whiteboard. Desktop browsers may adjust scroll position on content-height changes, and a pointer-up render can otherwise release the anchor guard before its final layout commit.

**How to apply:** preserve the extension's page-space anchor while changing only its height; verify the page-flow offsets above and below. Keep activation and settings in their requested toolbar openings. Apply the same chosen image-fit mode in the on-screen surface and exported PDF. Use frame-synchronized resizing and brief reduced-motion-aware visual feedback, without animating ink strokes or delaying stylus input.

Keep pen-stroke persistence and Mini Whiteboard resize-handle responsiveness as separate concerns. A resize improvement must not change the pen save schedule, and pen saves must not be treated as the cause of handle latency without evidence.

**Why:** the user clarified that these are two distinct problems.

**How to apply:** trace pointer and layout work for the resize handle separately from annotation commit and save work.

In Write mode, single-finger ink on the Mini Whiteboard stays with its annotation surface, while a second touch may route to workspace pan or pinch navigation. Do not start workspace tap shortcuts from Mini Whiteboard contacts. In Scroll mode, a single finger on blank Mini Whiteboard space may scroll the PDF; on Android Pen Only, finger navigation follows the resolved touch mode even while stylus ink stays active. Selected-object movement, placement, and resize remain local.

**Why:** The user needs to return to earlier PDF content after extending the Mini Whiteboard, while preserving single-finger ink in Pen + Finger mode and keeping resize gestures separate.

**How to apply:** Test single-finger ink without page motion, two-finger pan/pinch inside the Mini Whiteboard, single-finger scroll in resolved Scroll mode, crossing between the extension and PDF, shortcut isolation, selected-mark movement, and resize without changing the viewport.

When a PDF page contains a Mini Whiteboard extension, show its background immediately instead of waiting for the extended PDF raster. Draw the separated PDF page slices directly into the final canvas; do not allocate an intermediate full-page canvas.

**Why:** The user noticed slow page movement and a temporarily black Mini Whiteboard while its extended PDF page was being prepared. The intermediate full-page canvas caused an avoidable extra allocation and copy.

**How to apply:** Keep the board background visible during raster refreshes and draw only the source-page slices needed around extensions into the final page canvas. Preserve cached/raster content until a replacement is ready.
