---
name: Offline PowerPoint rendering
description: Constraints for local, low-memory PPTX rendering in Abu El Wafa Studio.
---

Keep the PPTX renderer and its export code dynamically loaded so ordinary PDF use does not pay its startup or memory cost. In Vite development, pre-optimize `pptx-browser` and `pptx-browser/animation` so the first lazy import does not race on-demand dependency optimization. Do not invoke the upstream Google Fonts loader; unsupported slide fonts should use local/browser fallbacks. Keep ZIP decompression bounded to protect low-memory Windows devices. When exporting annotation SVGs, fall back to decoding with an `Image` element if `createImageBitmap` exists but rejects SVG blobs.

Read slide transitions from the slide being left. Also check whether a deck's slide content is flattened into images before expecting individual objects to animate; slide transitions and object-level animation are separate features.

Keep navigation immediate: play imported slide transitions only for one-page steps, cap their visual duration at 600 ms, and cancel in-flight animation work when another navigation arrives. Do not add a cooldown that suppresses later deliberate transitions.

**Why:** Abu El Wafa Studio must work offline after installation and remain usable on older Windows PCs; the upstream renderer contains optional network font-loading behavior, PPTX archives can expand substantially in memory, Chromium/WebView may expose `createImageBitmap` without supporting SVG input, and Vite's first-time lazy dependency optimization can surface as a failed module fetch. PowerPoint stores transitions on the outgoing slide, and rasterized slide content has no independently animated objects.

**How to apply:** When upgrading or replacing the PPTX library, inspect its network/font-loading path, preserve lazy imports and decompression caps, keep its lazy entry points in Vite's `optimizeDeps.include`, test SVG annotation export with the target WebView behavior, inspect both `p:transition` and `p:timing`, and verify rendering/export with external network access blocked. Page-turn animation must never queue or delay a requested page change.
