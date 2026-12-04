---
name: PDF page preview budget
description: Performance tradeoffs for low-resolution PDF previews and rapid page navigation.
---

Keep PDF navigation responsive without pre-rendering every page or growing the image cache without a bound. Prioritize a lightweight preview for the page the user is viewing, cancel obsolete work when pages leave the render window, and render the sharp page after movement settles. Keep a paper-colored placeholder available while a preview is not ready.

**Why:** The user wants fast page turns and scrubbing without adding noticeable CPU or memory load to the device.

**How to apply:** Before adding any page preloading, prefer scheduling and placeholder improvements within the existing cache budget. Preserve stylus input and scroll behavior, and compare performance on both long and short PDFs.
