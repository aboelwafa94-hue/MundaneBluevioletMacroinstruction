---
name: PDF page preview budget
description: Performance tradeoffs for low-resolution PDF previews and rapid page navigation.
---

Keep PDF navigation responsive without pre-rendering every page or growing the image cache without a bound. The user targets Android tablets with 6–12 GB RAM and uses a 12 GB MatePad 12X; smoothness takes priority. Android cache ceilings are 256 MiB at 8 GB or more, 128 MiB at 6–8 GB, and 64 MiB below 6 GB; shrink the byte-bounded LRU promptly from actual available Android memory. Allow low-resolution previews up to seven pages ahead during fast motion while full-resolution rasters wait. Cancel obsolete work when pages leave the render window, and render the sharp page after movement settles. Keep a paper-colored placeholder available while a preview is not ready.

**Why:** The user said smoothness is the priority and asked to widen memory use rather than keep it too constrained. Their main device has 12 GB RAM. Memory pressure still requires bounded caching and prompt LRU eviction.

**How to apply:** Spend more memory on bounded previews and reusable rasters when the device reports headroom; still shrink promptly under pressure and never preload the whole PDF. Pause neighbor/offscreen raster work during active writing so added memory does not turn into extra main-thread contention. Do not copy full-page bitmaps during an active Android gesture. Preserve stylus and touch routing, and compare fast/slow scrolling plus file open/close on the MatePad.
