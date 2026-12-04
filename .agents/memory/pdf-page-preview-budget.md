---
name: PDF page preview budget
description: Performance tradeoffs for low-resolution PDF previews and rapid page navigation.
---

Keep PDF navigation responsive without pre-rendering every page or growing the image cache without a bound. The user targets Android tablets with 6–12 GB RAM and uses a 12 GB MatePad 12X; prioritize smooth fast and slow navigation over very restrictive memory savings. Reuse a moderately larger, strictly bounded LRU raster cache after motion settles, and allow up to five nearby lightweight previews during fast Android motion while full offscreen rasters wait. Cancel obsolete work when pages leave the render window, and render the sharp page after movement settles. Keep a paper-colored placeholder available while a preview is not ready.

**Why:** The user explicitly prefers smooth page navigation on 6–12 GB Android tablets and says memory is not a concern on the 12 GB MatePad 12X, while still not wanting every page preloaded.

**How to apply:** Keep caching bounded and reuse completed rasters when idle; do not preload the whole PDF or copy full-page bitmaps during an active Android gesture. Preserve stylus and touch routing, and compare fast/slow scrolling plus file open/close on the MatePad.
