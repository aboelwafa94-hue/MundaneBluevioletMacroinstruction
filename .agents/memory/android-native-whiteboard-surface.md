---
name: Android native whiteboard surface
description: Keep Android board pages native while preserving the shared annotation store.
---

Generate the Android whiteboard paper as a temporary local PDF and render it with the existing native PDF viewport. Store board annotations with the existing `board` layer and the shared-board owner ID, separate from the PDF pane ID. Keep annotation data in the existing canonical format rather than baking strokes into the generated PDF.

**Why:** Split or compare panes can display one shared board even though each pane has its own PDF document ID. Writing annotations under the pane ID would fragment shared state and break existing viewer interoperability.

**How to apply:** When attaching a native board viewport, pass both its visible pane ID and its annotation owner/layer. Refresh the generated PDF when board page order, dimensions, or paper appearance changes. Verify shared-board updates propagate across panes and remain readable by Web and Windows.
