---
name: Android PDF book mode
description: Platform-specific book-flip state and canvas-clone snapshot handling.
---

Keep Android PDF book mode in a separate preference instead of adding it to the shared page-turn mode union. Activate it only in Android Tauri PDF reading, preserving the existing turn mode as the fallback for Windows, web, and non-PDF documents.

**Why:** The book engine owns a different page layout and input path. Reusing the shared turn mode can leak Android-only behavior into Windows or overwrite the user's existing page mode.

**How to apply:** Gate the mode by Android runtime and PDF document type, keep the existing zoom and turn setting intact when toggled, and limit the engine to the current page plus its immediate neighbors.

The flipbook engine clones leaf DOM nodes, but browser canvas clones do not copy painted pixels. Provide a temporary snapshot image for the current PDF canvas so the curled leaf remains visible; keep only the active page snapshot and revoke its object URL when it is no longer needed.

**Why:** Without an image snapshot, the engine's cloned leaf appears blank during the page curl even though the live canvas remains painted.

**How to apply:** Capture after the existing PDF canvas render completes, show the snapshot only in the engine's temporary clone, and release it on page change or mode exit rather than adding one canvas per PDF page.
