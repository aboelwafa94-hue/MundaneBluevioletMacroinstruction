---
name: Selection-to-pen transition
description: How blank-space contact resumes freehand drawing after selecting or creating a shape.
---

When selection is active, the first contact on blank space outside the actual selected annotation should clear the selection, switch to pen, and start the stroke from that same contact. Keep tapping or dragging an annotation available for selecting and moving it; do not treat empty corners inside a single shape's bounding box as part of the shape. Preserve deliberate lasso selection through an explicit modifier.

**Why:** The user said switching tools on a separate tap forces repeated touches and prevents immediate writing where intended.

**How to apply:** Start the pen gesture during the same pointer-down event that changes the tool, and check both pen and touch input paths. Keep annotation-hit and resize-handle behavior unchanged.
