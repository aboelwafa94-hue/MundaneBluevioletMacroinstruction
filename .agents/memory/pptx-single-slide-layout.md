---
name: Single-slide PowerPoint layout
description: Keep non-continuous PowerPoint viewing to one visible slide at a time across aspect ratios.
---

In PPTX single-slide and page-by-page modes, each slide's vertical slot must occupy at least the reader viewport height. Preserve the slide's real aspect ratio and do not stretch it to fill leftover space; the next slide starts beyond the viewport.

**Why:** On Android, a wide slide can fit the reader width while leaving vertical room that exposes part of the following slide, unlike on a shorter Windows viewport.

**How to apply:** Keep continuous scroll unchanged; validate one-slide modes with both fit-width and fit-page at tall and short viewport sizes.
