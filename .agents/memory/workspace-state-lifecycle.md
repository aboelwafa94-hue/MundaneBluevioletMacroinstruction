---
name: Workspace state lifecycle
description: Split and floating readers must isolate DOM refs and wait for PDF layout before persisting view state.
---

Use separate React refs for the persistent workspace body and conditionally mounted split pane; do not alias them. Mark view state ready only after PDF geometry and restored scroll are applied. Persist a normalized page/within-page scroll anchor as well as the absolute offset: lazy page geometry can make a pixel-only offset reopen on a different page. Do not overwrite saved state from the initial empty layout.

PDF fullscreen keeps every page in a continuous vertical flow and tracks the active page while scrolling. Fill uses a proportional cover scale with two-axis panning; Fit Page and Fit Width preserve page ratios, while Stretch is explicit and separate. Restore the normal workspace view on exit and retain the fullscreen zoom/pan choice when returning in the same session.

Keep the existing whiteboard entry action and page geometry/size stable when adding board presentation controls; change those only when explicitly requested.

Keep PDF and whiteboard page, zoom, fit, scroll axis, and normalized scroll anchor in separate per-document layer states. Whiteboard orientation and Stretch affect presentation geometry only; keep annotations stored in their existing document/layer/page coordinate space and map them at render/export time rather than rewriting strokes.

Keep split-pane zoom linking explicitly optional and separate from scroll synchronization. When zoom linking is off, each document retains its own zoom and reading anchor; when on, the active pane controls the other pane without replacing either document's saved view.

**Why:** Unmounting a conditional child clears a shared ref and disabled floating-window dragging; persisting too early stored a zero scroll position. Absolute offsets can also drift when page sizes are discovered lazily and reconstructed on reopen.

**Why:** The user asked to preserve how the whiteboard opens and its current size while extending its controls.

**Why:** The user wants whiteboard navigation independent from PDF reading state while retaining the original editable annotations and source files.

**Why:** The user explicitly required aspect-ratio-safe PDF fullscreen, movable crop, and a separate opt-in Stretch mode without losing the saved reading view.

**Why:** The user chose optional zoom locking because paired documents may need independent magnification; preserving each file's saved view remains the default.

**How to apply:** When changing split/floating layout or per-document view persistence, test mode changes and reload after scrolling; confirm the same page and within-page position return, and floating-window drag behavior remains intact. For PDF fullscreen, scroll through multiple portrait, landscape, long, and rotated pages; verify the active page indicator, Fill/Fit Page/Fit Width, explicit Stretch, pan, cursor-anchored zoom, recenter, annotations, and page navigation. Keep zoom linking separate from scroll synchronization: when linked, test that the active pane controls the other; when unlinked, confirm each document keeps its own zoom and anchor. With scroll sync enabled, compare normalized progress rather than pixel offsets across PDFs with different zoom or geometry. New page overlays should initialize inside the visible intersection of the page and workspace viewport, not at document center, which can be off-screen at high zoom. For whiteboard settings work, verify the existing entry action and page dimensions are unchanged, and check that changing orientation or display mode does not rewrite stored annotation coordinates.
