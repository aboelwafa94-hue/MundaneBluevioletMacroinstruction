---
name: PDF page preview budget
description: Performance tradeoffs for low-resolution PDF previews and rapid page navigation.
---

Keep PDF navigation responsive without pre-rendering every page or growing the image cache without a bound. Prioritize a lightweight preview for the page the user is viewing, and allow velocity-based nearby-page previews during fast motion, capped at three pages ahead on Android, while full offscreen rasters wait. Cancel obsolete work when pages leave the render window, and render the sharp page after movement settles. Keep a paper-colored placeholder available while a preview is not ready.

**Why:** The user wants fast page turns and scrubbing without adding noticeable CPU or memory load to the device; a small, bounded preview can hide per-page loading without rendering full pages during a fling.

**How to apply:** Before adding broad page preloading, prefer scheduling and placeholder improvements within the existing cache budget. Keep full-resolution prefetch paused during rapid motion, allow only lightweight previews in the current render window, preserve stylus input and scroll behavior, and compare performance on both long and short PDFs.
