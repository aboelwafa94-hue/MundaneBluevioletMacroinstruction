---
name: PDF page preview budget
description: Performance tradeoffs for low-resolution PDF previews and rapid page navigation.
---

Keep PDF navigation responsive without pre-rendering every page or growing the image cache without a bound. The user targets Android tablets with 6–12 GB RAM and uses a 12 GB MatePad 12X; they prioritize smoothness over keeping memory use low when extra cache or previews improve navigation. They accept a 256 MiB maximum cache ceiling on capable devices; this is a limit, never a fixed reservation. Use a byte-bounded LRU cache that shrinks from actual available Android memory, and allow a wider lightweight preview window during fast Android motion while full offscreen rasters wait. Cancel obsolete work when pages leave the render window, and render the sharp page after movement settles. Keep a paper-colored placeholder available while a preview is not ready.

**Why:** The user explicitly said smoothness is the priority even if the app uses more memory; their main device has 12 GB RAM, and they confirmed 256 MiB is acceptable as the upper bound. The cache must still protect the system under real memory pressure.

**How to apply:** Spend additional memory on bounded previews and reusable rasters when the device reports headroom; still shrink promptly under pressure and never preload the whole PDF. Do not copy full-page bitmaps during an active Android gesture. Preserve stylus and touch routing, and compare fast/slow scrolling plus file open/close on the MatePad.
