---
name: PDF page preview budget
description: Performance tradeoffs for low-resolution PDF previews and rapid page navigation.
---

Keep PDF navigation responsive without pre-rendering every page or growing the image cache without a bound. The user targets Android tablets with 6–12 GB RAM and uses a 12 GB MatePad 12X; smoothness takes priority. Android cache ceilings are 256 MiB at 8 GB or more, 128 MiB at 6–8 GB, and 64 MiB below 6 GB; shrink the byte-bounded LRU promptly from actual available Android memory. In the installed Tauri Android app, during drag and momentum, display only cached previews, cancel queued neighbor work, and start no PDF.js render tasks. Once motion settles, begin with one page in the last movement direction, then grow or shrink one page at a time only from comparable frame, render-duration, and current memory measurements. Never use a fixed lookahead for all devices or use short samples as proof of spare capacity. Keep the browser baseline unchanged unless comparison proves it needs the same treatment.

A 2026-12-07 MatePad report (Android 12, Tauri, Chromium 114, PDF.js 6.4.299) had 18 completed render events (two cache hits at 26–27 ms; 16 uncached request-to-display durations from 84 to 1904 ms) and 13 cancellations in a bounded 60-event window. That old `durationMs` included queue wait, `getPage`, and raster work; cancellation causes were not recorded.

**Why:** The user said smoothness is the priority and asked to widen memory use rather than keep it too constrained. Their main device has 12 GB RAM. The report showed cached pages returning far faster than uncached pages, but its truncated event sample cannot establish an exact cancellation rate or causal root cause. Memory pressure still requires bounded caching and prompt LRU eviction.

**How to apply:** Separate queue wait, page lookup, and raster time in future diagnostics. Spend more memory on bounded previews and reusable rasters only when measured frame timing, render cost, and available memory support it; still shrink promptly under pressure and never preload the whole PDF. Keep pointer tracking and momentum independent of PDF.js work. Preserve stylus and touch routing, and compare long, equal-duration samples on the MatePad before claiming an improvement.
