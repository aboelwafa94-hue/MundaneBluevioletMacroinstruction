---
name: PDF page preview budget
description: Performance tradeoffs for low-resolution PDF previews and rapid page navigation.
---

Keep PDF navigation responsive without pre-rendering every page or growing the image cache without a bound. The user targets Android tablets with 6–12 GB RAM and uses a 12 GB MatePad 12X; smoothness takes priority. Android cache ceilings are 256 MiB at 8 GB or more, 128 MiB at 6–8 GB, and 64 MiB below 6 GB; shrink the byte-bounded LRU promptly from actual available Android memory. During Android drag and momentum, allow only the visible page's tiny preview and cancel queued neighbor work; do not render or prefetch pages outside the visible range. Once motion settles, begin with one page in the last movement direction, then grow or shrink one page at a time only from comparable frame, render-duration, and current memory measurements. Never use a fixed lookahead for all devices or use short samples as proof of spare capacity.

**Why:** The user said smoothness is the priority and asked to widen memory use rather than keep it too constrained. Their main device has 12 GB RAM. Memory pressure still requires bounded caching and prompt LRU eviction.

**How to apply:** Spend more memory on bounded previews and reusable rasters only when measured frame timing, render cost, and available memory support it; still shrink promptly under pressure and never preload the whole PDF. Keep pointer tracking and momentum independent of non-visible page work. Preserve stylus and touch routing, and compare long, equal-duration samples on the MatePad before claiming an improvement.
