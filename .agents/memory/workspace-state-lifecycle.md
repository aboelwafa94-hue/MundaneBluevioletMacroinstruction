---
name: Workspace state lifecycle
description: Split and floating readers must isolate DOM refs and wait for PDF layout before persisting view state.
---

Use separate React refs for the persistent workspace body and conditionally mounted split pane; do not alias them. Mark view state ready only after PDF geometry and restored scroll are applied, and do not overwrite a saved position with values from the initial empty layout.

**Why:** Unmounting a conditional child clears a shared ref and disabled floating-window dragging; persisting too early stored a zero scroll position and lost the previous reading position.

**How to apply:** When changing split/floating layout or per-document view persistence, test mode changes after scrolling and confirm both the saved position and floating-window drag behavior remain intact.
