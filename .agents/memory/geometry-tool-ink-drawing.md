---
name: Geometry-tool ink drawing
description: Ruler and protractor tools must provide an obvious path from positioning the guide to drawing committed ink.
---

Ruler, protractor, and compass guides must do more than appear on screen: users need a clear action that fixes the guide and enables the pen to draw along it. Keep positioning and drawing as distinct modes, but make the lock/draw transition easy to find; a protractor should start with a usable vertex or clearly guide the user to set one.

**Why:** The user repeatedly reported that the visible ruler and protractor could not draw pen strokes along their edges or angles.

**How to apply:** When changing geometry tools, check pointer routing, write mode, guide lock state, saved annotation output, and undo. Verify that a visible guide does not leave the annotation surface in a dead state.
