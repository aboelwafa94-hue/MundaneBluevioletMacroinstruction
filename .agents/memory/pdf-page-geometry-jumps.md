---
name: Mixed-size PDF page jumps
description: Why uncached PDF dimensions must be resolved before positioning a direct page jump.
---

Before calculating a direct scroll position for page N, resolve any uncached page dimensions through N. Placeholder sizes can shift later pages as lazy rendering discovers their true dimensions, leaving the reader on the wrong page.

**Why:** Testing a mixed portrait/landscape PDF showed a jump to page 3 drifting to page 5 while fallback dimensions were replaced.

**How to apply:** Preserve lazy loading on document open, but measure missing page geometry as part of a direct jump and reposition after the size batch is applied. Keep end-of-document page selection anchored to the final page even when it is shorter than the viewport.
