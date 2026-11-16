---
name: Offline PowerPoint rendering
description: Constraints for local, low-memory PPTX rendering in Abu El Wafa Studio.
---

Keep the PPTX renderer and its export code dynamically loaded so ordinary PDF use does not pay its startup or memory cost. In Vite development, pre-optimize `pptx-browser` and `pptx-browser/animation` so the first lazy import does not race on-demand dependency optimization. Do not invoke the upstream Google Fonts loader; unsupported slide fonts should use local/browser fallbacks. Keep ZIP decompression bounded to protect low-memory Windows devices. When exporting annotation SVGs, fall back to decoding with an `Image` element if `createImageBitmap` exists but rejects SVG blobs.

**Why:** Abu El Wafa Studio must work offline after installation and remain usable on older Windows PCs; the upstream renderer contains optional network font-loading behavior, PPTX archives can expand substantially in memory, Chromium/WebView may expose `createImageBitmap` without supporting SVG input, and Vite's first-time lazy dependency optimization can surface as a failed module fetch.

**How to apply:** When upgrading or replacing the PPTX library, inspect its network/font-loading path, preserve lazy imports and decompression caps, keep its lazy entry points in Vite's `optimizeDeps.include`, test SVG annotation export with the target WebView behavior, and verify rendering/export with external network access blocked.
